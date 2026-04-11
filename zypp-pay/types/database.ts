import { Transaction } from './transaction';
import { User } from './user';
import { SyncQueueItem } from './sync';

/**
 * Schema representing the structure of both local and remote data.
 */
export interface DatabaseSchema {
  users: Record<string, User>; // Key: public key
  transactions: Record<string, Transaction>; // Key: transaction hash
  syncQueue: Record<string, SyncQueueItem>; // Key: transaction hash
}

export enum ItemSyncStatus {
  LOCAL_ONLY = 'LOCAL_ONLY',
  REMOTE_ONLY = 'REMOTE_ONLY',
  SYNCED = 'SYNCED',
  CONFLICT = 'CONFLICT',
}
