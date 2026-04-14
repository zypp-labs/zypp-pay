import { CompactTransaction } from './transaction';

export enum QRPayloadType {
  RECEIVE = 'r',
  TRANSACTION = 't',
}

/**
 * Compact User representation for Universal QR.
 */
export interface CompactUser {
  p: string; // pubkey
  z: string; // zyppId (e.g., joshua.zypp)
  n: number; // networkId (e.g., 1 for Devnet, 2 for Mainnet)
  v: number; // version (e.g., 1)
}

/**
 * QR Payload for receiving funds.
 */
export interface ReceivePayload {
  t: QRPayloadType.RECEIVE;
  u: CompactUser;
  a?: number; // optional requested amount
  m?: Record<string, any>; // optional metadata
}

/**
 * QR Payload for sending funds (Signed Transaction).
 */
export interface TransactionPayload {
  t: QRPayloadType.TRANSACTION;
  h: string; // hash of intent (txId)
  tx: CompactTransaction;
  v: number; // payload version
}

/**
 * Universal URI Schema for Zypp Pay.
 * Format: zypp.pay/[type]/[base64_compact_data]
 */
export const ZYPP_URI_PREFIX = 'zypp.pay/';
