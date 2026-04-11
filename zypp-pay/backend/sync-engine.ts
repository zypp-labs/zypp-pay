import NetInfo from '@react-native-community/netinfo';
import { getDB } from '../db/local/schema';
import { SyncStatus, SyncEntityType, SyncQueueItem, User } from '../types';
import { syncUserToRemote, getUserProfile, executeOnChainUSDCInit, refreshUserProfile } from './user';
import { prepareForRelay } from './transaction';
import * as SecureStore from 'expo-secure-store';
import { Keypair } from '@solana/web3.js';

const RELAYER_URL = process.env.EXPO_PUBLIC_RELAYER_URL || 'https://relayer.zypp.pay';
const USER_SECRET_KEY = 'zypp_user_secret_key';

class SyncEngine {
  private isProcessing = false;
  private isOnline = false;

  constructor() {
    // Listen for network changes
    NetInfo.addEventListener((state) => {
      const wasOnline = this.isOnline;
      this.isOnline = !!state.isConnected && !!state.isInternetReachable;
      console.log(`[SyncEngine] Network state changed: ${this.isOnline ? 'ONLINE' : 'OFFLINE'}`);

      if (this.isOnline && !wasOnline) {
        console.log('[SyncEngine] Network back online, triggering queue process');
        this.processQueue().catch(console.error);
      }
    });
  }

  /**
   * Main entry point to start the sync engine
   */
  public async start() {
    console.log('[SyncEngine] Starting Sync Engine');
    const state = await NetInfo.fetch();
    this.isOnline = !!state.isConnected && !!state.isInternetReachable;
    console.log(`[SyncEngine] Initial network state: ${this.isOnline ? 'ONLINE' : 'OFFLINE'}`);
    if (this.isOnline) {
      await this.processQueue();
    }
  }

  /**
   * Process all pending items in the sync queue
   */
  public async processQueue() {
    if (this.isProcessing) {
      console.log('[SyncEngine] Queue process already in progress, skipping');
      return;
    }
    if (!this.isOnline) {
      console.log('[SyncEngine] App is offline, skipping queue process');
      return;
    }

    this.isProcessing = true;
    console.log('[SyncEngine] Beginning queue processing');
    const db = await getDB();

    try {
      // Get all pending or failed items from the queue
      const items = await db.getAllAsync<any>(
        `SELECT * FROM sync_queue WHERE status IN (?, ?) ORDER BY last_attempt ASC LIMIT 10`,
        [SyncStatus.PENDING, SyncStatus.FAILED]
      );

      console.log(`[SyncEngine] Found ${items.length} items to sync`);

      for (const item of items) {
        await this.processItem(item);
      }
    } catch (error) {
      console.error('[SyncEngine] Error during queue processing:', error);
    } finally {
      this.isProcessing = false;
      console.log('[SyncEngine] Queue processing finished');
    }
  }

  /**
   * Process a single queue item
   */
  private async processItem(item: any) {
    console.log(`[SyncEngine] Processing item ${item.id} of type ${item.type}`);
    const db = await getDB();
    const now = Date.now();

    try {
      // Update item status to IN_PROGRESS
      await db.runAsync(
        `UPDATE sync_queue SET status = ?, last_attempt = ? WHERE id = ? AND type = ?`,
        [SyncStatus.IN_PROGRESS, now, item.id, item.type]
      );

      if (item.type === SyncEntityType.USER_PROFILE) {
        await this.handleUserProfileSync(item);
      } else if (item.type === SyncEntityType.TRANSACTION) {
        await this.handleTransactionSync(item);
      } else if (item.type === SyncEntityType.USDC_INITIALIZATION) {
        await this.handleUSDCInitializationSync(item);
      }

      console.log(`[SyncEngine] Item ${item.id} synced successfully`);
    } catch (error) {
      const retryCount = (item.retry_count || 0) + 1;
      console.error(`[SyncEngine] Failed to sync item ${item.id} (Retry #${retryCount}):`, error);
      await db.runAsync(
        `UPDATE sync_queue SET status = ?, retry_count = ?, error = ?, last_attempt = ? WHERE id = ? AND type = ?`,
        [SyncStatus.FAILED, retryCount, (error as Error).message, now, item.id, item.type]
      );
    }
  }

  /**
   * Handle USER_PROFILE synchronization
   */
  private async handleUserProfileSync(item: any) {
    console.log(`[SyncEngine] Syncing user profile for ${item.id}`);
    const data = JSON.parse(item.data);
    await syncUserToRemote(data);
    const db = await getDB();
    await db.runAsync(
      `UPDATE sync_queue SET status = ? WHERE id = ? AND type = ?`,
      [SyncStatus.SUCCESS, item.id, item.type]
    );
  }

  /**
   * Handle USDC_INITIALIZATION synchronization
   */
  private async handleUSDCInitializationSync(item: any) {
    console.log(`[SyncEngine] Handling USDC Initialization for ${item.id}`);
    const secretKeyString = await SecureStore.getItemAsync(USER_SECRET_KEY);
    if (!secretKeyString) throw new Error('No secret key found in SecureStore');

    const secretKey = new Uint8Array(JSON.parse(secretKeyString));
    const keypair = Keypair.fromSecretKey(secretKey);

    try {
      const signature = await executeOnChainUSDCInit(keypair);
      console.log(`[SyncEngine] USDC Account initialized on-chain: ${signature}`);

      // Update local profile with new balance/status
      await refreshUserProfile();

      const db = await getDB();
      await db.runAsync(
        `UPDATE sync_queue SET status = ? WHERE id = ? AND type = ?`,
        [SyncStatus.SUCCESS, item.id, item.type]
      );
    } catch (error) {
      console.error(`[SyncEngine] USDC Initialization failed for ${item.id}:`, error);
      throw error;
    }
  }

  /**
   * Handle TRANSACTION synchronization
   */
  private async handleTransactionSync(item: any) {
    console.log(`[SyncEngine] Relaying transaction ${item.id} to Zypp Relayer`);
    const data = JSON.parse(item.data);

    // Prepare payload for relayer
    const base64Payload = await prepareForRelay(data);

    try {
      const response = await fetch(`${RELAYER_URL}/api/relay`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          payload: base64Payload
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Relayer error: ${errorText}`);
      }

      const result = await response.json() as { jobId: string, signature?: string };
      console.log(`[SyncEngine] Relayer accepted transaction: ${result.jobId}`);

      const db = await getDB();
      // Update transaction status locally
      await db.runAsync(
        `UPDATE transactions SET status = ?, tx_hash = ? WHERE id = ?`,
        [SyncStatus.RELAYED, result.signature || null, item.id]
      );

      // Mark queue item as success
      await db.runAsync(
        `UPDATE sync_queue SET status = ? WHERE id = ? AND type = ?`,
        [SyncStatus.SUCCESS, item.id, item.type]
      );
    } catch (error) {
      console.error(`[SyncEngine] Relay failed for ${item.id}:`, error);
      throw error;
    }
  }
}

export const syncEngine = new SyncEngine();
