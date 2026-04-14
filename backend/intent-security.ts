import * as Crypto from 'expo-crypto';
import { Buffer } from 'buffer';
import { Transaction } from '../types/transaction';

const INTENT_DOMAIN = process.env.EXPO_PUBLIC_INTENT_DOMAIN;
if (!INTENT_DOMAIN) {
  throw new Error('EXPO_PUBLIC_INTENT_DOMAIN is required');
}

export type ZyppIntentMetadata = {
  v: 1;
  app: 'zypp-pay';
  network: 'mainnet-beta' | 'devnet';
  chain: 'solana';
  hw: string;
};

export const getIntentNetwork = (): 'mainnet-beta' | 'devnet' =>
  process.env.EXPO_PUBLIC_SOLANA_CLUSTER === 'mainnet-beta' ? 'mainnet-beta' : 'devnet';

export const buildIntentMetadata = (hotWallet: string): ZyppIntentMetadata => ({
  v: 1,
  app: 'zypp-pay',
  network: getIntentNetwork(),
  chain: 'solana',
  hw: hotWallet,
});

export const getTransferCanonicalPayload = (tx: Partial<Transaction>) =>
  JSON.stringify({
    s: tx.sender,
    r: tx.receiver,
    a: tx.amount,
    f: tx.fee,
    t: tx.total,
    n: tx.nonce,
    ts: tx.timestamp,
  });

export const signableMessageForIntentId = async (intentId: string): Promise<Uint8Array> => {
  const hashHex = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    `${INTENT_DOMAIN}:${intentId}`
  );
  return new Uint8Array(Buffer.from(hashHex, 'hex'));
};
