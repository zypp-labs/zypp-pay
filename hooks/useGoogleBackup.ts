import * as AuthSession from 'expo-auth-session';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import * as Crypto from 'expo-crypto';
import { encryptSecretKey, decryptSecretKey, uploadBackupToDrive, fetchBackupFromDrive } from '@/backend/backup';

WebBrowser.maybeCompleteAuthSession();

const SCOPES = ['openid', 'email', 'https://www.googleapis.com/auth/drive.appdata'];
const CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_IOS!;

const discovery = {
    authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenEndpoint: 'https://oauth2.googleapis.com/token',
};

export function useGoogleBackup() {
    const redirectUri = AuthSession.makeRedirectUri({ scheme: 'com.zypplabs.pay' });

    const [request, , promptAsync] = AuthSession.useAuthRequest(
        {
            clientId: CLIENT_ID,
            redirectUri,
            scopes: SCOPES,
            responseType: AuthSession.ResponseType.Code,
            usePKCE: true,
        },
        discovery
    );

    const getAccessTokenAndUserId = async () => {
        console.log('[GoogleBackup] Prompting Google sign-in...');
        const result = await promptAsync();
        console.log('[GoogleBackup] Auth result type:', result.type);
        if (result.type !== 'success') throw new Error('Google sign-in cancelled or failed');

        console.log('[GoogleBackup] Exchanging auth code for access token...');
        const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                code: result.params.code,
                client_id: CLIENT_ID,
                redirect_uri: redirectUri,
                grant_type: 'authorization_code',
                code_verifier: request!.codeVerifier ?? '',
            }).toString(),
        });

        if (!tokenRes.ok) {
            const text = await tokenRes.text();
            console.error('[GoogleBackup] Token exchange failed:', tokenRes.status, text);
            throw new Error(`Token exchange failed: ${tokenRes.status}`);
        }

        const { access_token } = await tokenRes.json();
        console.log('[GoogleBackup] Token exchange successful.');

        console.log('[GoogleBackup] Fetching user info...');
        const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
            headers: { Authorization: `Bearer ${access_token}` },
        });
        if (!userInfoRes.ok) {
            const text = await userInfoRes.text();
            console.error('[GoogleBackup] userinfo fetch failed:', userInfoRes.status, text);
            throw new Error(`Failed to fetch Google user info: ${userInfoRes.status}`);
        }
        const userInfo = await userInfoRes.json() as { sub: string };
        console.log('[GoogleBackup] Got user ID (sub):', userInfo.sub);

        return { access_token, googleUserId: userInfo.sub };
    };

    const backup = async (pin: string) => {
        console.log('[GoogleBackup] Starting backup flow...');
        try {
            const { access_token, googleUserId } = await getAccessTokenAndUserId();

            const secretKeyStr = await SecureStore.getItemAsync('zypp_user_secret_key');
            if (!secretKeyStr) {
                console.error('[GoogleBackup] No secret key found in SecureStore.');
                throw new Error('No key found');
            }

            const secretKeyBytes = new Uint8Array(JSON.parse(secretKeyStr));
            const blob = await encryptSecretKey(secretKeyBytes, pin, googleUserId);
            await uploadBackupToDrive(blob, access_token);
            console.log('[GoogleBackup] Backup complete.');
        } catch (err) {
            console.error('[GoogleBackup] Backup failed:', err);
            throw err;
        }
    };

    const restore = async (pin: string, expectedPublicKeyBase58?: string): Promise<Uint8Array> => {
        console.log('[GoogleBackup] Starting restore flow...');
        try {
            const { access_token, googleUserId } = await getAccessTokenAndUserId();

            const blob = await fetchBackupFromDrive(access_token);
            if (!blob) {
                console.error('[GoogleBackup] No backup found on Google Drive.');
                throw new Error('No backup found on Google Drive');
            }

            const secretKey = await decryptSecretKey(blob, pin, googleUserId, expectedPublicKeyBase58);
            console.log('[GoogleBackup] Restore complete.');
            return secretKey;
        } catch (err) {
            console.error('[GoogleBackup] Restore failed:', err);
            throw err;
        }
    };

    return { ready: !!request, backup, restore };
}
