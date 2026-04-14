export enum TransactionStatus {
  CREATED = 'CREATED',
  LOCKED = 'LOCKED',
  SHARED = 'SHARED',
  PENDING_RECEIVED = 'PENDING_RECEIVED',
  RELAYED = 'RELAYED',
  CONFIRMED = 'CONFIRMED',
  FAILED = 'FAILED',
}

export interface Transaction {
  id: string; // Hash of the transaction (Intent ID)
  sender: string; // Sender's public key
  receiver: string; // Receiver's public key
  amount: number; // Amount to receiver
  fee: number; // Fee to relayer/hot wallet
  total: number; // Total amount (amount + fee)
  nonce: string; // For replay protection (timestamp-random)
  timestamp: number; // Unix timestamp
  signature: string; // Ed25519 signature
  status: TransactionStatus;
  direction?: 'sent' | 'received'; // UI helper
  txHash?: string; // Solana signature after relay
  metadata?: Record<string, any>;
  relayerJobId?: string; // BullMQ job ID from relayer
}

/**
 * Compact representation of a transaction for QR codes.
 * Uses short keys to minimize QR density for better scanability.
 */
export interface CompactTransaction {
  s: string; // sender pubkey
  r: string; // receiver pubkey
  a: number; // amount
  f: number; // fee
  t: number; // total
  n: string; // nonce
  ts: number; // timestamp
  sig: string; // signature
  m?: Record<string, any>; // metadata
}
