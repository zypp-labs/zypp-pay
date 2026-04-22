import * as Google from 'expo-auth-session/providers/google';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import { encryptSecretKey, decryptSecretKey, uploadBackupToDrive, fetchBackupFromDrive } from '@/backend/backup';

WebBrowser.maybeCompleteAuthSession();

const SCOPES = ['openid', 'email', 'https://www.googleapis.com/auth/drive.appdata'];

export function useGoogleBackup() {
    const [request, , promptAsync] = Google.useAuthRequest({
        iosClientId: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_IOS!,
        androidClientId: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_ANDROID!,
        scopes: SCOPES,
    });

    const getAccessTokenAndUserId = async () => {
        const result = await promptAsync();
        if (result.type !== 'success') throw new Error('Google sign-in cancelled or failed');

        const access_token = result.authentication?.accessToken ?? result.params.access_token;
        if (!access_token) throw new Error('No access token received from Google');

        const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
            headers: { Authorization: `Bearer ${access_token}` },
        });
        const userInfo = await userInfoRes.json() as { sub: string };

        return { access_token, googleUserId: userInfo.sub as string };
    };

    /** Encrypt and upload the wallet key to Google Drive */
    const backup = async (pin: string) => {
        const { access_token, googleUserId } = await getAccessTokenAndUserId();

        const secretKeyStr = await SecureStore.getItemAsync('zypp_user_secret_key');
        if (!secretKeyStr) throw new Error('No key found');
        const secretKeyBytes = new Uint8Array(JSON.parse(secretKeyStr));

        const blob = await encryptSecretKey(secretKeyBytes, pin, googleUserId);
        await uploadBackupToDrive(blob, access_token);
    };

    /** Fetch and decrypt the wallet key from Google Drive */
    const restore = async (pin: string, expectedPublicKeyBase58?: string): Promise<Uint8Array> => {
        const { access_token, googleUserId } = await getAccessTokenAndUserId();

        const blob = await fetchBackupFromDrive(access_token);
        if (!blob) throw new Error('No backup found on Google Drive');

        return decryptSecretKey(blob, pin, googleUserId, expectedPublicKeyBase58);
    };

    return { ready: !!request, backup, restore };
}
