export enum SyncEntityType {
  TRANSACTION = 'TRANSACTION',
  USER_PROFILE = 'USER_PROFILE',
  USDC_INITIALIZATION = 'USDC_INITIALIZATION',
}

export enum SyncStatus {
  PENDING = 'PENDING',
  IN_PROGRESS = 'IN_PROGRESS',
  SUCCESS = 'SUCCESS',
  FAILED = 'FAILED',
  DIRTY = 'DIRTY',
  RELAYED = 'RELAYED', // Relayer accepted (202), waiting for on-chain confirmation
  CONFLICT = 'CONFLICT', // Conflict detected (e.g., username taken)
}

export interface SyncQueueItem {
  id: string; // Entity ID (tx hash or pubkey)
  type: SyncEntityType;
  retryCount: number;
  lastAttempt?: number;
  status: SyncStatus;
  error?: string;
  relayerJobId?: string; // ID returned by Zypp Relayer
  data?: any;
}

export interface NetworkState {
  isOnline: boolean;
  type?: 'wifi' | 'cellular' | 'none';
  lastChecked: number;
  networkId: number;
}

/**
 * Matching the Relayer's Fastify API schema
 */
export interface RelayerSuccessResponse {
  jobId: string;
  status: 'queued' | 'sent' | 'confirmed' | 'failed';
}

export interface RelayerConflictResponse {
  error: 'Conflict';
  code: 'DUPLICATE_INTENT';
  message: string;
  jobId: string;
  status: string;
}

export interface RelayerJobStatusResponse {
  jobId: string;
  status: 'queued' | 'sent' | 'confirmed' | 'failed';
  retryCount: number;
  lastError?: string | null;
  txSignature?: string;
  createdAt: string;
  updatedAt: string;
}
