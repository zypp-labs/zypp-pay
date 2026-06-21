import { Keypair, Connection, PublicKey, LAMPORTS_PER_SOL, Transaction } from '@solana/web3.js';
import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import * as LocalAuthentication from 'expo-local-authentication';
import { supabase } from '../utils/supabase';
import { getDB } from '../db/local/schema';
import { User, SyncStatus, SyncEntityType, UserLocalState } from '../types';
import nacl from 'tweetnacl';
import { Buffer } from 'buffer';
import { buildIntentMetadata, signableMessageForIntentId } from './intent-security';

import { getAccount, getAssociatedTokenAddress, createAssociatedTokenAccountIdempotentInstruction, createApproveInstruction } from '@solana/spl-token';

import NetInfo from '@react-native-community/netinfo';
const USER_SECRET_KEY = 'zypp_user_secret_key';
const USER_PIN_KEY = 'zypp_user_pin';
const USER_LOCAL_STATE_KEY = 'zypp_user_local_state';


/**
 * sendAndConfirmTransaction replacement that polls getSignatureStatuses
 * instead of using signatureSubscribe (not supported on Alchemy devnet).
 */
async function sendAndConfirmViaPoll(
    connection: Connection,
    transaction: Transaction,
    signers: import('@solana/web3.js').Signer[],
    timeoutMs = 60_000,
): Promise<string> {
    const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed');
    transaction.recentBlockhash = blockhash;
    transaction.lastValidBlockHeight = lastValidBlockHeight;
    transaction.feePayer = signers[0].publicKey;
    transaction.sign(...signers);

    const raw = transaction.serialize();
    const signature = await connection.sendRawTransaction(raw, { skipPreflight: false });

    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        const statuses = await connection.getSignatureStatuses([signature]);
        const status = statuses.value[0];
        if (status) {
            if (status.err) throw new Error(`Transaction failed: ${JSON.stringify(status.err)}`);
            if (status.confirmationStatus === 'confirmed' || status.confirmationStatus === 'finalized') {
                return signature;
            }
        }
        await new Promise(r => setTimeout(r, 1500));
    }
    throw new Error(`Transaction ${signature} not confirmed within ${timeoutMs}ms`);
}

const RELAYER_URL = process.env.EXPO_PUBLIC_RELAYER_URL;
if (!RELAYER_URL) {
    throw new Error('EXPO_PUBLIC_RELAYER_URL is required');
}
const RELAYER_API_KEY = process.env.EXPO_PUBLIC_RELAYER_API_KEY;
const SOLANA_RPC_URL = process.env.EXPO_PUBLIC_SOLANA_RPC_URL;
if (!SOLANA_RPC_URL) {
    throw new Error('EXPO_PUBLIC_SOLANA_RPC_URL is required');
}

const USDC_MINT_ADDRESS = process.env.EXPO_PUBLIC_USDC_MINT_ADDRESS!;

const DEFAULT_LOCAL_STATE: UserLocalState = {
    isAuth: false,
    biometricsEnabled: false,
    onboardingComplete: false,
    networkId: 1, // Devnet
};

if (!USDC_MINT_ADDRESS) {
    console.log("No USDC_MINT_ADDRESS")
}

/**
 * Executes the on-chain delegation of USDC authority to the relayer.
 * This is a one-time setup step to enable gasless payments.
 */
export const delegateUSDCAuthority = async (pin?: string, amount: number = 1000): Promise<string> => {
    console.log('[UserBackend] Starting USDC authority delegation');
    const secretKey = await getAuthorizedSecretKey('Authorize to delegate payment authority', pin);
    const userKeypair = Keypair.fromSecretKey(secretKey);

    const connection = new Connection(SOLANA_RPC_URL, 'confirmed');
    const usdcMint = new PublicKey(USDC_MINT_ADDRESS);
    const hotWallet = new PublicKey(process.env.EXPO_PUBLIC_HOT_WALLET!);
    const userAta = await getAssociatedTokenAddress(usdcMint, userKeypair.publicKey);

    // Delegate 'amount' USDC (adjusting for 6 decimals)
    const delegateAmount = amount * 1_000_000;

    const instruction = createApproveInstruction(
        userAta,
        hotWallet,
        userKeypair.publicKey,
        delegateAmount
    );

    const transaction = new Transaction().add(instruction);
    const signature = await sendAndConfirmViaPoll(connection, transaction, [userKeypair]);

    console.log(`[UserBackend] USDC delegation complete! Signature: ${signature}`);
    return signature;
};

/**
 * Perform the actual on-chain transaction to create the USDC ATA
 */
export const executeOnChainUSDCInit = async (keypair: Keypair): Promise<string> => {
    const connection = new Connection(SOLANA_RPC_URL, 'confirmed');
    const usdcMint = new PublicKey(USDC_MINT_ADDRESS);

    // Diagnostic: log all relevant addresses
    console.log('[USDC Init] wallet pubkey:', keypair.publicKey.toBase58());
    console.log('[USDC Init] USDC mint:', usdcMint.toBase58());

    // Check the wallet's on-chain state
    const walletInfo = await connection.getAccountInfo(keypair.publicKey);
    console.log('[USDC Init] wallet on-chain owner:', walletInfo?.owner.toBase58() ?? 'NOT_FOUND (no lamports)');
    console.log('[USDC Init] wallet lamports:', walletInfo?.lamports ?? 0);

    // Check the mint account
    const mintInfo = await connection.getAccountInfo(usdcMint);
    if (!mintInfo) throw new Error('USDC mint not found on chain — check EXPO_PUBLIC_USDC_MINT_ADDRESS');
    console.log('[USDC Init] mint owner (token program):', mintInfo.owner.toBase58());

    const { TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID } = await import('@solana/spl-token');

    // Use the token program that actually owns the mint
    const tokenProgramId =
        mintInfo.owner.equals(TOKEN_2022_PROGRAM_ID) ? TOKEN_2022_PROGRAM_ID : TOKEN_PROGRAM_ID;

    console.log('[USDC Init] using token program:', tokenProgramId.toBase58());

    const associatedTokenAddress = await getAssociatedTokenAddress(
        usdcMint,
        keypair.publicKey,
        false,
        tokenProgramId,
    );
    console.log('[USDC Init] computed ATA:', associatedTokenAddress.toBase58());

    // Check if the ATA already exists (could happen if a previous attempt partially succeeded
    // but the local DB wasn't updated — deterministic address means same ATA every time)
    try {
        const existingAccount = await getAccount(connection, associatedTokenAddress, 'confirmed', tokenProgramId);
        console.log('[USDC Init] ATA already exists on-chain, skipping creation. Owner:', existingAccount.owner.toBase58());
        return 'already_initialized';
    } catch {
        // Account doesn't exist — proceed with creation
    }

    // Use idempotent instruction: succeeds even if account already exists, avoids re-creation errors
    const instruction = createAssociatedTokenAccountIdempotentInstruction(
        keypair.publicKey,
        associatedTokenAddress,
        keypair.publicKey,
        usdcMint,
        tokenProgramId,
    );

    const transaction = new Transaction().add(instruction);
    return await sendAndConfirmViaPoll(connection, transaction, [keypair]);
};

/**
 * Securely retrieves the user's secret key, enforcing biometrics or PIN authentication.
 * This ensures the key is only decrypted into memory when explicitly authorized.
 */
export const getAuthorizedSecretKey = async (
    promptMessage: string = 'Authorize to access your wallet',
    pin?: string
): Promise<Uint8Array> => {
    const localState = await getLocalState();
    let authenticated = false;

    // 1. Try Biometrics if enabled
    if (localState.biometricsEnabled) {
        const hasHardware = await LocalAuthentication.hasHardwareAsync();
        const isEnrolled = await LocalAuthentication.isEnrolledAsync();

        if (hasHardware && isEnrolled) {
            const result = await LocalAuthentication.authenticateAsync({
                promptMessage,
                fallbackLabel: 'Use PIN',
                disableDeviceFallback: true,
            });

            if (result.success) {
                authenticated = true;
            }
        }
    }

    // 2. If biometrics not enabled or failed, check PIN
    if (!authenticated) {
        if (pin) {
            authenticated = await verifyUserPin(pin);
            if (!authenticated) {
                throw new Error('Invalid PIN');
            }
        } else {
            // No biometrics and no PIN provided
            throw new Error('Authentication required: Please provide your PIN or use biometrics');
        }
    }

    const secretKeyString = await SecureStore.getItemAsync(USER_SECRET_KEY);
    if (!secretKeyString) throw new Error('No secret key found in secure storage');

    // Mark as authenticated in local state upon successful authorization
    await updateLocalState({ isAuth: true });

    return new Uint8Array(JSON.parse(secretKeyString));
};

export const initializeUSDCAccount = async (pin?: string): Promise<{ status: 'confirmed' | 'queued', signature?: string }> => {
    console.log('[UserBackend] Initializing USDC account');
    const user = await getUserProfile();
    if (!user) throw new Error('No user found');

    // Check network status
    const network = await NetInfo.fetch();
    const isOnline = !!network.isConnected && !!network.isInternetReachable;

    if (!isOnline) {
        console.log('[UserBackend] Offline: Queueing USDC initialization');
        const db = await getDB();
        await db.runAsync(
            `INSERT OR REPLACE INTO sync_queue (id, type, status, retry_count, data) VALUES (?, ?, ?, ?, ?)`,
            [user.id, SyncEntityType.USDC_INITIALIZATION, SyncStatus.PENDING, 0, JSON.stringify({ userId: user.id })]
        );
        return { status: 'queued' };
    }

    try {
        // Enforce authorization before accessing the key
        const secretKey = await getAuthorizedSecretKey('Authorize to initialize your USDC account', pin);
        const keypair = Keypair.fromSecretKey(secretKey);

        // If user has SOL, they can pay for it themselves (Faster)
        if (user.confirmedBalance > 0.003) {
            console.log('[UserBackend] User has SOL, performing direct on-chain initialization');
            const signature = await executeOnChainUSDCInit(keypair);
            if (signature === 'already_initialized') {
                console.log('[UserBackend] ATA already existed on-chain, syncing local state');
            } else {
                console.log(`[UserBackend] USDC account created on-chain! Signature: ${signature}`);
            }
            await refreshUserProfile();
            return { status: 'confirmed', signature };
        } else {
            // GASLESS: User has no SOL, use the relayer
            console.log('[UserBackend] User has no SOL, using gasless relayer for initialization');

            const hotWallet = process.env.EXPO_PUBLIC_HOT_WALLET;
            if (!hotWallet) throw new Error('EXPO_PUBLIC_HOT_WALLET is required for secure relay intents');
            const nonce = await Crypto.digestStringAsync(
                Crypto.CryptoDigestAlgorithm.SHA256,
                `init-nonce:${user.id}:${Date.now()}`
            );

            // Create a simple intent for initialization
            const intent = {
                type: 'USDC_INITIALIZATION',
                sender: user.id,
                nonce,
                timestamp: Date.now(),
                metadata: buildIntentMetadata(hotWallet),
            };
            const idMaterial = JSON.stringify({
                type: intent.type,
                sender: intent.sender,
                nonce: intent.nonce,
                ts: intent.timestamp,
            });
            const id = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, idMaterial);

            // Sign the intent
            const message = await signableMessageForIntentId(id);
            const signatureBytes = nacl.sign.detached(message, keypair.secretKey);
            const signature = Buffer.from(signatureBytes).toString('base64');

            const intentBundle = {
                intent: { ...intent, id, signature }
            };

            const headers: Record<string, string> = { 'Content-Type': 'application/json' };
            if (RELAYER_API_KEY) headers['x-relayer-api-key'] = RELAYER_API_KEY;

            const response = await fetch(`${RELAYER_URL}/v1/intents`, {
                method: 'POST',
                headers,
                body: JSON.stringify({ payload: Buffer.from(JSON.stringify(intentBundle)).toString('base64') }),
            });

            if (!response.ok) {
                const errorData: any = await response.json();
                throw new Error(errorData.message || 'Relayer failed to queue initialization');
            }

            const data: any = await response.json();
            const jobId = data.jobId;
            console.log(`[UserBackend] Gasless initialization queued with relayer. Job ID: ${jobId}`);

            // We return 'confirmed' here because from the user's perspective, the intent is accepted
            // The SyncEngine will poll for final on-chain confirmation
            return { status: 'confirmed' };
        }
    } catch (error) {
        console.error('[UserBackend] Error initializing USDC account:', error);
        throw error;
    }
};

export const refreshUserProfile = async (): Promise<User | null> => {
    console.log('[UserBackend] Refreshing user profile and balances (SOL & USDC)');
    const user = await getUserProfile();
    if (!user) return null;

    try {
        const connection = new Connection(SOLANA_RPC_URL, 'confirmed');
        const publicKey = new PublicKey(user.id);

        // 1. Fetch on-chain SOL balance
        const balanceInLamports = await connection.getBalance(publicKey);
        const balanceInSol = balanceInLamports / LAMPORTS_PER_SOL;

        // 2. Fetch on-chain USDC balance and initialization state
        let usdcBalance = 0;
        let usdcInitialized = false;
        let usdcDelegatedAmount = 0;
        try {
            const usdcMint = new PublicKey(USDC_MINT_ADDRESS);
            const associatedTokenAddress = await getAssociatedTokenAddress(usdcMint, publicKey);
            const tokenAccount = await getAccount(connection, associatedTokenAddress);
            usdcBalance = Number(tokenAccount.amount) / 1_000_000; // USDC has 6 decimals
            usdcInitialized = true;

            // Check delegation
            if (tokenAccount.delegate && tokenAccount.delegate.toBase58() === process.env.EXPO_PUBLIC_HOT_WALLET) {
                usdcDelegatedAmount = Number(tokenAccount.delegatedAmount) / 1_000_000;
            }

            console.log(`[UserBackend] USDC account found and initialized for ${user.username}. Delegated: ${usdcDelegatedAmount} USDC`);
        } catch (e: any) {
            // Check if error is specifically "Account not found"
            if (e.name === 'TokenAccountNotFoundError') {
                console.log(`[UserBackend] USDC account not found for ${user.username}, needs initialization`);
                usdcInitialized = false;
            } else {
                console.warn(`[UserBackend] Unexpected error checking USDC account:`, e.message);
                // If it's a network error, we might want to keep the current local state
                usdcInitialized = user.usdcInitialized;
            }
        }

        console.log(`[UserBackend] On-chain balances for ${user.username}: ${balanceInSol} SOL, ${usdcBalance} USDC (Initialized: ${usdcInitialized})`);

        // 3. Update local database with new balances
        const db = await getDB();
        const lastUpdated = Date.now();

        await db.runAsync(
            `UPDATE users SET confirmed_balance = ?, usdc_balance = ?, usdc_initialized = ?, usdc_delegated_amount = ?, last_updated = ? WHERE id = ?`,
            [balanceInSol, usdcBalance, usdcInitialized ? 1 : 0, usdcDelegatedAmount, lastUpdated, user.id]
        );

        const updatedUser = {
            ...user,
            confirmedBalance: balanceInSol,
            usdcBalance: usdcBalance,
            usdcInitialized: usdcInitialized,
            usdcDelegatedAmount: usdcDelegatedAmount,
            lastUpdated
        };

        // 4. Trigger remote sync to Supabase
        console.log(`[UserBackend] Triggering remote sync for refreshed balances: ${user.username}`);
        syncUserToRemote(updatedUser).catch(err => console.error(`[UserBackend] Refresh sync failed:`, err));

        // 5. Return updated user object
        return updatedUser;
    } catch (error) {
        console.error('[UserBackend] Error refreshing balances from chain:', error);
        return user;
    }
};

export const createAccount = async (username: string, pin: string): Promise<User> => {
    console.log(`[UserBackend] Creating account for username: ${username}`);
    const keypair = Keypair.generate();
    const secretKey = JSON.stringify(Array.from(keypair.secretKey));
    const zyppId = `${username.toLowerCase()}.zypp`;

    console.log(`[UserBackend] Saving secret key and PIN hash for ${username}`);
    await SecureStore.setItemAsync(USER_SECRET_KEY, secretKey);
    const pinHash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, pin);
    await SecureStore.setItemAsync(USER_PIN_KEY, pinHash);

    const userData: User = {
        id: keypair.publicKey.toBase58(), // Use public key as ID
        username: username.toLowerCase(),
        zyppId,
        profilePicture: undefined,
        confirmedBalance: 0,
        usdcBalance: 0,
        usdcInitialized: false,
        usdcDelegatedAmount: 0,
        lockedFunds: 0,
        lockedUsdc: 0,
        pendingIncoming: 0,
        pendingUsdc: 0,
        syncStatus: SyncStatus.PENDING,
        lastNonce: 0,
        lastUpdated: Date.now(),
    };

    console.log(`[UserBackend] Initializing local database profile for ${username}`);
    const db = await getDB();
    await db.runAsync(
        `INSERT INTO users (id, username, zypp_id, profile_picture, confirmed_balance, usdc_balance, usdc_initialized, usdc_delegated_amount, locked_funds, locked_usdc, pending_incoming, pending_usdc, sync_status, last_nonce, last_updated) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [userData.id, userData.username, userData.zyppId, userData.profilePicture || null, userData.confirmedBalance, userData.usdcBalance, userData.usdcInitialized ? 1 : 0, userData.usdcDelegatedAmount, userData.lockedFunds, userData.lockedUsdc, userData.pendingIncoming, userData.pendingUsdc, userData.syncStatus, userData.lastNonce, userData.lastUpdated]
    );

    console.log(`[UserBackend] Adding ${username} to sync queue`);
    await db.runAsync(
        `INSERT INTO sync_queue (id, type, status, retry_count, data) VALUES (?, ?, ?, ?, ?)`,
        [userData.id, SyncEntityType.USER_PROFILE, SyncStatus.PENDING, 0, JSON.stringify(userData)]
    );

    await updateLocalState({ onboardingComplete: true, isAuth: true });

    console.log(`[UserBackend] Triggering initial remote sync for ${username}`);
    syncUserToRemote(userData).catch(err => console.error(`[UserBackend] Initial sync failed:`, err));
    return userData;
};

export const recoverAccount = async (secretKeyBytes: Uint8Array, pin: string): Promise<User> => {
    const { Keypair } = await import('@solana/web3.js');
    const keypair = Keypair.fromSecretKey(secretKeyBytes);
    const publicKey = keypair.publicKey.toBase58();

    // Look up existing profile from Supabase
    const { data, error } = await supabase.from('users').select('*').eq('id', publicKey).single();
    if (error || !data) throw new Error('No account found for this wallet');

    // Restore secret key and PIN to secure storage
    await SecureStore.setItemAsync(USER_SECRET_KEY, JSON.stringify(Array.from(secretKeyBytes)));
    const pinHash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, pin);
    await SecureStore.setItemAsync(USER_PIN_KEY, pinHash);

    const userData: User = {
        id: data.id,
        username: data.username,
        zyppId: data.zypp_id,
        profilePicture: data.profile_picture,
        confirmedBalance: data.confirmed_balance ?? 0,
        usdcBalance: data.usdc_balance ?? 0,
        usdcInitialized: false,
        usdcDelegatedAmount: 0,
        lockedFunds: 0,
        lockedUsdc: 0,
        pendingIncoming: 0,
        pendingUsdc: 0,
        syncStatus: SyncStatus.SUCCESS,
        lastNonce: data.last_nonce ?? 0,
        lastUpdated: Date.now(),
    };

    // Rebuild local DB row
    const db = await getDB();
    await db.runAsync(`DELETE FROM users`);
    await db.runAsync(
        `INSERT INTO users (id, username, zypp_id, profile_picture, confirmed_balance, usdc_balance, usdc_initialized, usdc_delegated_amount, locked_funds, locked_usdc, pending_incoming, pending_usdc, sync_status, last_nonce, last_updated)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [userData.id, userData.username, userData.zyppId, userData.profilePicture || null, userData.confirmedBalance, userData.usdcBalance, 0, 0, 0, 0, 0, 0, userData.syncStatus, userData.lastNonce, userData.lastUpdated]
    );

    await updateLocalState({ onboardingComplete: true, isAuth: true });
    return userData;
};

export const isUsernameAvailable = async (username: string): Promise<boolean> => {
    console.log(`[UserBackend] Checking availability for username: ${username}`);
    const { data, error } = await supabase
        .from('users')
        .select('username')
        .eq('username', username.toLowerCase())
        .single();

    if (error && error.code !== 'PGRST116') {
        console.error(`[UserBackend] Error checking username availability:`, error);
        throw error;
    }
    const available = !data;
    console.log(`[UserBackend] Username ${username} availability: ${available}`);
    return available;
};

export const getUserProfile = async (): Promise<User | null> => {
    const db = await getDB();
    const user = await db.getFirstAsync<any>('SELECT * FROM users LIMIT 1');
    if (!user) return null;

    return {
        id: user.id, // Now the public key
        username: user.username,
        zyppId: user.zypp_id,
        profilePicture: user.profile_picture,
        lastNonce: user.last_nonce,
        confirmedBalance: user.confirmed_balance,
        usdcBalance: user.usdc_balance || 0,
        usdcInitialized: !!user.usdc_initialized,
        usdcDelegatedAmount: user.usdc_delegated_amount || 0,
        lockedFunds: user.locked_funds || 0,
        lockedUsdc: user.locked_usdc || 0,
        pendingIncoming: user.pending_incoming || 0,
        pendingUsdc: user.pending_usdc || 0,
        syncStatus: user.sync_status as SyncStatus,
        lastUpdated: user.last_updated,
    };
};

export const updateUserProfile = async (updates: Partial<User>): Promise<void> => {
    console.log(`[UserBackend] Updating user profile for ID: ${updates.id}`);
    const currentUser = await getUserProfile();
    if (!currentUser) throw new Error('No user found');

    const updatedUser = { ...currentUser, ...updates, lastUpdated: Date.now(), syncStatus: SyncStatus.DIRTY };
    const db = await getDB();

    await db.runAsync(
        `UPDATE users SET 
            username = ?, 
            zypp_id = ?, 
            profile_picture = ?, 
            sync_status = ?, 
            last_updated = ?,
            confirmed_balance = ?,
            usdc_balance = ?,
            usdc_initialized = ?,
            usdc_delegated_amount = ?,
            locked_funds = ?,
            locked_usdc = ?,
            pending_incoming = ?,
            pending_usdc = ?
         WHERE id = ?`,
        [
            updatedUser.username,
            updatedUser.zyppId,
            updatedUser.profilePicture || null,
            updatedUser.syncStatus,
            updatedUser.lastUpdated,
            updatedUser.confirmedBalance,
            updatedUser.usdcBalance,
            updatedUser.usdcInitialized ? 1 : 0,
            updatedUser.usdcDelegatedAmount,
            updatedUser.lockedFunds,
            updatedUser.lockedUsdc,
            updatedUser.pendingIncoming,
            updatedUser.pendingUsdc,
            updatedUser.id
        ]
    );

    await db.runAsync(
        `INSERT OR REPLACE INTO sync_queue (id, type, status, retry_count, data) VALUES (?, ?, ?, ?, ?)`,
        [updatedUser.id, SyncEntityType.USER_PROFILE, SyncStatus.PENDING, 0, JSON.stringify(updatedUser)]
    );

    syncUserToRemote(updatedUser).catch(err => console.error(`[UserBackend] Sync failed for updated user:`, err));
};

export const verifyUserPin = async (inputPin: string): Promise<boolean> => {
    const storedHash = await SecureStore.getItemAsync(USER_PIN_KEY);
    if (!storedHash) return false;
    const inputHash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, inputPin);
    return inputHash === storedHash;
};

export const isBiometricSupported = async (): Promise<boolean> => {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    const isEnrolled = await LocalAuthentication.isEnrolledAsync();
    return hasHardware && isEnrolled;
};

export const authenticateWithBiometrics = async (): Promise<boolean> => {
    const supported = await isBiometricSupported();
    if (!supported) return false;

    const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Authenticate with Biometrics',
        fallbackLabel: 'Use PIN',
        cancelLabel: 'Cancel',
    });

    if (result.success) {
        await updateLocalState({ isAuth: true });
    }

    return result.success;
};

export const toggleBiometrics = async (enabled: boolean): Promise<void> => {
    await updateLocalState({ biometricsEnabled: enabled });
};

export const syncUserToRemote = async (user: User): Promise<void> => {
    console.log(`[UserBackend] Syncing user ${user.username} to remote`);
    const { error } = await supabase.from('users').upsert({
        id: user.id, // This is now the public key
        username: user.username,
        zypp_id: user.zyppId,
        profile_picture: user.profilePicture || null, // Ensure profilePicture is sent
        confirmed_balance: user.confirmedBalance,
        usdc_balance: user.usdcBalance,
        last_nonce: user.lastNonce,
    });

    if (error) {
        console.error(`[UserBackend] Remote sync error for ${user.username}:`, error);
        // Handle unique constraint violation (username taken)
        if (error.code === '23505') {
            console.warn(`[UserBackend] Username conflict detected for ${user.username}`);
            const db = await getDB();
            await db.runAsync(
                `UPDATE users SET sync_status = ? WHERE id = ?`,
                [SyncStatus.CONFLICT, user.id]
            );
        }
        throw error;
    }

    console.log(`[UserBackend] Successfully synced ${user.username} to remote, cleaning up local queue`);
    const db = await getDB();
    await db.runAsync(
        `UPDATE users SET sync_status = ? WHERE id = ?`,
        [SyncStatus.SUCCESS, user.id]
    );

    await db.runAsync(
        `DELETE FROM sync_queue WHERE id = ? AND type = ?`,
        [user.id, SyncEntityType.USER_PROFILE]
    );
};

export const uploadProfilePicture = async (fileUri: string): Promise<string> => {
    const user = await getUserProfile();
    if (!user) throw new Error('User not found');

    const fileName = `${user.id}-${Date.now()}.jpg`;
    const response = await fetch(fileUri);
    const blob = await response.blob();

    const { data, error } = await supabase.storage.from('avatars').upload(fileName, blob, { contentType: 'image/jpeg' });
    if (error) throw error;

    const { data: { publicUrl } } = supabase.storage.from('avatars').getPublicUrl(data.path);
    await updateUserProfile({ profilePicture: publicUrl });
    return publicUrl;
};

export const resolveUsernameConflict = async (newUsername: string): Promise<void> => {
    const zyppId = `${newUsername.toLowerCase()}.zypp`;
    await updateUserProfile({ username: newUsername.toLowerCase(), zyppId });
};

export const getLocalState = async (): Promise<UserLocalState> => {
    const state = await SecureStore.getItemAsync(USER_LOCAL_STATE_KEY);
    return state ? JSON.parse(state) : DEFAULT_LOCAL_STATE;
};

export const updateLocalState = async (updates: Partial<UserLocalState>): Promise<UserLocalState> => {
    const currentState = await getLocalState();
    const newState = { ...currentState, ...updates };
    await SecureStore.setItemAsync(USER_LOCAL_STATE_KEY, JSON.stringify(newState));
    return newState;
};

export const logout = async (): Promise<void> => {
    console.log('[UserBackend] Logging out, clearing all local data and cache');
    const db = await getDB();

    // 1. Clear local database tables (Cache)
    await db.runAsync('DELETE FROM users');
    await db.runAsync('DELETE FROM transactions');
    await db.runAsync('DELETE FROM sync_queue');

    // 2. Clear SecureStore (Auth, Keys, PIN, Local State)
    await SecureStore.deleteItemAsync(USER_SECRET_KEY);
    await SecureStore.deleteItemAsync(USER_PIN_KEY);
    await SecureStore.deleteItemAsync(USER_LOCAL_STATE_KEY);
};

export const deleteAccount = async (): Promise<void> => {
    const db = await getDB();
    const user = await getUserProfile();

    if (user) {
        // 1. Delete from Supabase (optional, depends on policy)
        // For now, we'll just focus on local cleanup
        await supabase.from('users').delete().eq('id', user.id);
    }

    // 2. Clear local database tables
    await db.runAsync('DELETE FROM users');
    await db.runAsync('DELETE FROM transactions');
    await db.runAsync('DELETE FROM sync_queue');

    // 3. Clear SecureStore
    await SecureStore.deleteItemAsync(USER_SECRET_KEY);
    await SecureStore.deleteItemAsync(USER_PIN_KEY);
    await SecureStore.deleteItemAsync(USER_LOCAL_STATE_KEY);
};
