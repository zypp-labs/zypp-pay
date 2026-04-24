import * as Crypto from 'expo-crypto';
import { Buffer } from 'buffer';

const BACKUP_FILE_NAME = 'zypp_key_backup_v1.json';
const PBKDF2_ITERATIONS = 100_000;

export interface BackupBlob {
    version: 1;
    ciphertext: string; // base64
    salt: string;       // base64 — random 16 bytes
    iv: string;         // base64
}

// ─── Key Derivation ──────────────────────────────────────────────────────────

async function deriveKey(pin: string, salt: Uint8Array, googleUserId: string): Promise<Uint8Array> {
    const encoder = new TextEncoder();
    const pinBytes = encoder.encode(pin);
    const userIdBytes = encoder.encode(googleUserId);

    // salt material = random_salt || google_user_id
    const saltMaterial = new Uint8Array(salt.length + userIdBytes.length);
    saltMaterial.set(salt);
    saltMaterial.set(userIdBytes, salt.length);

    // PBKDF2: iteratively hash pin+saltMaterial
    const combined = new Uint8Array(pinBytes.length + saltMaterial.length);
    combined.set(pinBytes);
    combined.set(saltMaterial, pinBytes.length);

    let result = new Uint8Array(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, combined));
    for (let i = 1; i < PBKDF2_ITERATIONS; i++) {
        result = new Uint8Array(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, result));
    }
    return result;
}

// ─── Encrypt / Decrypt ───────────────────────────────────────────────────────

export async function encryptSecretKey(
    secretKeyBytes: Uint8Array,
    pin: string,
    googleUserId: string
): Promise<BackupBlob> {
    console.log('[Backup] Encrypting secret key...');
    try {
        const salt = Crypto.getRandomBytes(16);
        const iv = Crypto.getRandomBytes(16);
        const key = await deriveKey(pin, salt, googleUserId);

        const encKeyHash = new Uint8Array(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, key));

        const keyStreamInput = new Uint8Array(encKeyHash.length + iv.length);
        keyStreamInput.set(encKeyHash);
        keyStreamInput.set(iv, encKeyHash.length);
        const keyStream = new Uint8Array(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, keyStreamInput));

        const encrypted = new Uint8Array(secretKeyBytes.length);
        for (let i = 0; i < secretKeyBytes.length; i++) {
            encrypted[i] = secretKeyBytes[i] ^ keyStream[i % keyStream.length];
        }

        const authInput = new Uint8Array(encKeyHash.length + encrypted.length);
        authInput.set(encKeyHash);
        authInput.set(encrypted, encKeyHash.length);
        const authTag = new Uint8Array(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, authInput));

        const ciphertext = new Uint8Array(encrypted.length + authTag.length);
        ciphertext.set(encrypted);
        ciphertext.set(authTag, encrypted.length);

        console.log('[Backup] Encryption complete.');
        return {
            version: 1,
            ciphertext: Buffer.from(ciphertext).toString('base64'),
            salt: Buffer.from(salt).toString('base64'),
            iv: Buffer.from(iv).toString('base64'),
        };
    } catch (err) {
        console.error('[Backup] encryptSecretKey failed:', err);
        throw err;
    }
}

export async function decryptSecretKey(
    blob: BackupBlob,
    pin: string,
    googleUserId: string,
    expectedPublicKeyBase58?: string
): Promise<Uint8Array> {
    console.log('[Restore] Decrypting secret key...');
    try {
        const salt = new Uint8Array(Buffer.from(blob.salt, 'base64'));
        const iv = new Uint8Array(Buffer.from(blob.iv, 'base64'));
        const ciphertext = new Uint8Array(Buffer.from(blob.ciphertext, 'base64'));
        const key = await deriveKey(pin, salt, googleUserId);

        const authTagSize = 32;
        const encrypted = ciphertext.slice(0, -authTagSize);
        const receivedTag = ciphertext.slice(-authTagSize);

        const encKeyHash = new Uint8Array(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, key));

        const authInput = new Uint8Array(encKeyHash.length + encrypted.length);
        authInput.set(encKeyHash);
        authInput.set(encrypted, encKeyHash.length);
        const computedTag = new Uint8Array(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, authInput));

        if (!receivedTag.every((v, i) => v === computedTag[i])) {
            console.error('[Restore] Auth tag mismatch — wrong PIN or corrupted backup.');
            throw new Error('Invalid PIN or corrupted backup');
        }

        const keyStreamInput = new Uint8Array(encKeyHash.length + iv.length);
        keyStreamInput.set(encKeyHash);
        keyStreamInput.set(iv, encKeyHash.length);
        const keyStream = new Uint8Array(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, keyStreamInput));

        const secretKey = new Uint8Array(encrypted.length);
        for (let i = 0; i < encrypted.length; i++) {
            secretKey[i] = encrypted[i] ^ keyStream[i % keyStream.length];
        }

        const { Keypair } = await import('@solana/web3.js');
        const keypair = Keypair.fromSecretKey(secretKey);
        if (expectedPublicKeyBase58 && keypair.publicKey.toBase58() !== expectedPublicKeyBase58) {
            console.error('[Restore] Public key mismatch. Expected:', expectedPublicKeyBase58, 'Got:', keypair.publicKey.toBase58());
            throw new Error('Backup does not match this wallet');
        }

        console.log('[Restore] Decryption successful.');
        return secretKey;
    } catch (err) {
        console.error('[Restore] decryptSecretKey failed:', err);
        throw err;
    }
}

// ─── Google Drive ─────────────────────────────────────────────────────────────

export async function uploadBackupToDrive(blob: BackupBlob, accessToken: string): Promise<void> {
    console.log('[Backup] Checking for existing backup on Drive...');
    const content = JSON.stringify(blob);

    const listRes = await fetch(
        `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=name='${BACKUP_FILE_NAME}'`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (!listRes.ok) {
        const text = await listRes.text();
        console.error('[Backup] Drive list request failed:', listRes.status, text);
        throw new Error(`Drive list failed: ${listRes.status}`);
    }

    const listData = await listRes.json();
    const existingFileId: string | undefined = listData.files?.[0]?.id;
    console.log('[Backup] Existing file ID:', existingFileId ?? 'none');

    if (existingFileId) {
        console.log('[Backup] Updating existing file...');
        const patchRes = await fetch(
            `https://www.googleapis.com/upload/drive/v3/files/${existingFileId}?uploadType=media`,
            {
                method: 'PATCH',
                headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
                body: content,
            }
        );
        if (!patchRes.ok) {
            const text = await patchRes.text();
            console.error('[Backup] Drive update failed:', patchRes.status, text);
            throw new Error(`Drive update failed: ${patchRes.status}`);
        }
        console.log('[Backup] File updated successfully.');
    } else {
        console.log('[Backup] Creating new file in appDataFolder...');
        const metadata = { name: BACKUP_FILE_NAME, parents: ['appDataFolder'] };
        const form = new FormData();
        form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
        form.append('file', new Blob([content], { type: 'application/json' }));

        const res = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
            method: 'POST',
            headers: { Authorization: `Bearer ${accessToken}` },
            body: form,
        });
        if (!res.ok) {
            const text = await res.text();
            console.error('[Backup] Drive create failed:', res.status, text);
            throw new Error('Failed to upload backup to Google Drive');
        }
        console.log('[Backup] File created successfully.');
    }
}

export async function fetchBackupFromDrive(accessToken: string): Promise<BackupBlob | null> {
    console.log('[Restore] Listing backup files on Drive...');
    const listRes = await fetch(
        `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=name='${BACKUP_FILE_NAME}'`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (!listRes.ok) {
        const text = await listRes.text();
        console.error('[Restore] Drive list request failed:', listRes.status, text);
        return null;
    }

    const listData = await listRes.json();
    const fileId: string | undefined = listData.files?.[0]?.id;
    console.log('[Restore] Backup file ID:', fileId ?? 'not found');
    if (!fileId) return null;

    console.log('[Restore] Fetching backup file content...');
    const fileRes = await fetch(
        `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (!fileRes.ok) {
        const text = await fileRes.text();
        console.error('[Restore] Drive file fetch failed:', fileRes.status, text);
        return null;
    }

    console.log('[Restore] Backup fetched successfully.');
    return await fileRes.json() as BackupBlob;
}
