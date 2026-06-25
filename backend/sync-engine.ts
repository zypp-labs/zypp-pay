import NetInfo from "@react-native-community/netinfo";
import { getDB } from "../db/local/schema";
import {
  SyncStatus,
  SyncEntityType,
  TransactionStatus,
  RelayerJobStatusResponse,
} from "../types";
import {
  syncUserToRemote,
  executeOnChainUSDCInit,
  refreshUserProfile,
} from "./user";
import { prepareForRelay, unlockFundsOnFailure } from "./transaction";
import * as SecureStore from "expo-secure-store";
import * as Crypto from "expo-crypto";
import { Keypair } from "@solana/web3.js";
import nacl from "tweetnacl";
import { Buffer } from "buffer";
import {
  buildIntentMetadata,
  signableMessageForIntentId,
} from "./intent-security";
import * as Notifications from "expo-notifications";
import {
  performanceTracker,
  PerformanceCheckpoint,
} from "../utils/performance";
import {
  uploadMetricsToSupabase,
  compareAgainstBaseline,
  OverallTransactionMetrics,
} from "../utils/metrics-sync";

// Configure how notifications behave when the app is in the foreground
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

const RELAYER_URL = process.env.EXPO_PUBLIC_RELAYER_URL;
if (!RELAYER_URL) {
  throw new Error("EXPO_PUBLIC_RELAYER_URL is required");
}
const RELAYER_API_KEY = process.env.EXPO_PUBLIC_RELAYER_API_KEY;
const USER_SECRET_KEY = "zypp_user_secret_key";
const POLLING_INTERVAL_MS = Number(
  process.env.EXPO_PUBLIC_RELAYER_POLL_INTERVAL_MS,
);
if (!Number.isFinite(POLLING_INTERVAL_MS) || POLLING_INTERVAL_MS <= 0) {
  throw new Error(
    "EXPO_PUBLIC_RELAYER_POLL_INTERVAL_MS must be a positive number",
  );
}

class SyncEngine {
  private isProcessing = false;
  private isPolling = false;
  private isOnline = false;
  private pollingTimer: any = null;

  constructor() {
    // Listen for network changes
    NetInfo.addEventListener((state) => {
      const wasOnline = this.isOnline;
      this.isOnline = !!state.isConnected && !!state.isInternetReachable;
      console.log(
        `[SyncEngine] Network state changed: ${this.isOnline ? "ONLINE" : "OFFLINE"}`,
      );

      if (this.isOnline && !wasOnline) {
        console.log(
          "[SyncEngine] Network back online, triggering queue process",
        );
        this.processQueue().catch(console.error);
        this.startPolling();
      } else if (!this.isOnline) {
        this.stopPolling();
      }
    });
  }

  /**
   * Main entry point to start the sync engine
   */
  public async start() {
    console.log("[SyncEngine] Starting Sync Engine");
    const state = await NetInfo.fetch();
    this.isOnline = !!state.isConnected && !!state.isInternetReachable;
    console.log(
      `[SyncEngine] Initial network state: ${this.isOnline ? "ONLINE" : "OFFLINE"}`,
    );
    if (this.isOnline) {
      await this.warmupRelayer();
      await this.processQueue();
      this.startPolling();
    }
  }

  /** Ping relayer on boot to reduce first-submit latency (see baseline-v2). */
  private async warmupRelayer() {
    try {
      await fetch(`${RELAYER_URL}/health`, { method: "GET" });
      console.log("[SyncEngine] Relayer warmup complete");
    } catch {
      console.warn("[SyncEngine] Relayer warmup failed (non-fatal)");
    }
  }

  /**
   * Start periodic polling for relayed transactions
   */
  private startPolling() {
    if (this.pollingTimer) return;
    console.log("[SyncEngine] Starting transaction status polling");
    void this.pollRelayerStatus();
    this.pollingTimer = setInterval(
      () => this.pollRelayerStatus(),
      POLLING_INTERVAL_MS,
    );
  }

  /**
   * Stop periodic polling
   */
  private stopPolling() {
    if (this.pollingTimer) {
      clearInterval(this.pollingTimer);
      this.pollingTimer = null;
      console.log("[SyncEngine] Stopped transaction status polling");
    }
  }

  /**
   * Helper to send local push notifications
   */
  private async sendNotification(title: string, body: string) {
    try {
      const { status } = await Notifications.getPermissionsAsync();
      if (status !== "granted") return;

      await Notifications.scheduleNotificationAsync({
        content: {
          title,
          body,
          sound: true,
        },
        trigger: null, // Send immediately
      });
    } catch (error) {
      console.warn("[SyncEngine] Failed to send notification:", error);
    }
  }

  /**
   * Poll relayer for the status of all RELAYED transactions
   */
  public async pollRelayerStatus() {
    if (this.isPolling || !this.isOnline) return;
    this.isPolling = true;

    try {
      const db = await getDB();
      const relayedTxs = await db.getAllAsync<any>(
        `SELECT id, relayer_job_id, amount, direction, receiver, sender FROM transactions WHERE status = ? AND relayer_job_id IS NOT NULL`,
        [TransactionStatus.RELAYED],
      );

      if (relayedTxs.length === 0) {
        this.isPolling = false;
        return;
      }

      console.log(
        `[SyncEngine] Polling status for ${relayedTxs.length} relayed transactions`,
      );

      for (const tx of relayedTxs) {
        performanceTracker.recordCheckpoint(
          tx.id,
          PerformanceCheckpoint.POLLING_START,
          `Polling relayer (jobId: ${tx.relayer_job_id})`,
        );

        try {
          performanceTracker.recordCheckpoint(
            tx.id,
            PerformanceCheckpoint.POLLING_REQUEST_SENT,
            "Request sent to relayer",
          );

          const headers: Record<string, string> = {};
          if (RELAYER_API_KEY) headers["x-relayer-api-key"] = RELAYER_API_KEY;

          const response = await fetch(
            `${RELAYER_URL}/v1/transactions/${tx.relayer_job_id}`,
            { headers },
          );

          performanceTracker.recordCheckpoint(
            tx.id,
            PerformanceCheckpoint.POLLING_RESPONSE_RECEIVED,
            `Status: ${response.status}`,
          );

          if (!response.ok) {
            if (response.status === 404) {
              console.warn(
                `[SyncEngine] Job ${tx.relayer_job_id} not found on relayer, marking as FAILED`,
              );
              performanceTracker.recordCheckpoint(
                tx.id,
                PerformanceCheckpoint.POLLING_FAILED,
                "Job not found (404)",
              );
              await db.runAsync(
                `UPDATE transactions SET status = ? WHERE id = ?`,
                [TransactionStatus.FAILED, tx.id],
              );

              // Upload failure metrics to Supabase
              const metrics = performanceTracker.getTransactionMetrics(tx.id);
              if (metrics.length > 0) {
                const totalLatency = performanceTracker.getLatency(
                  tx.id,
                  PerformanceCheckpoint.PAYMENT_INITIATED,
                  PerformanceCheckpoint.POLLING_FAILED,
                );

                const failureMetrics: OverallTransactionMetrics = {
                  transactionId: tx.id,
                  signingMs: null,
                  relayMs: null,
                  pollingMs: null,
                  totalMs: totalLatency || 0,
                  status: "FAILED",
                  retryCount: 0,
                  timestamp: Date.now(),
                };

                uploadMetricsToSupabase(failureMetrics).catch(console.error);
              }

              await unlockFundsOnFailure(tx.id);
            }
            continue;
          }

          const job = (await response.json()) as RelayerJobStatusResponse;

          if (job.status === "confirmed") {
            console.log(`[SyncEngine] Transaction ${tx.id} CONFIRMED on-chain`);
            performanceTracker.recordCheckpoint(
              tx.id,
              PerformanceCheckpoint.POLLING_CONFIRMED,
              `On-chain confirmed (tx: ${job.txSignature})`,
            );
            await db.runAsync(
              `UPDATE transactions SET status = ?, tx_hash = ? WHERE id = ?`,
              [TransactionStatus.CONFIRMED, job.txSignature || null, tx.id],
            );

            // Record and upload overall metrics to Supabase
            const metrics = performanceTracker.getTransactionMetrics(tx.id);
            if (metrics.length > 0) {
              const signingLatency = performanceTracker.getLatency(
                tx.id,
                PerformanceCheckpoint.SIGN_START,
                PerformanceCheckpoint.SIGN_COMPLETE,
              );
              const relayLatency = performanceTracker.getLatency(
                tx.id,
                PerformanceCheckpoint.RELAY_SUBMISSION_START,
                PerformanceCheckpoint.RELAY_SUBMISSION_COMPLETE,
              );
              const pollingLatency = performanceTracker.getLatency(
                tx.id,
                PerformanceCheckpoint.POLLING_START,
                PerformanceCheckpoint.POLLING_CONFIRMED,
              );
              const totalLatency = performanceTracker.getLatency(
                tx.id,
                PerformanceCheckpoint.PAYMENT_INITIATED,
                PerformanceCheckpoint.PAYMENT_CONFIRMED,
              );

              const overallMetrics: OverallTransactionMetrics = {
                transactionId: tx.id,
                signingMs: signingLatency,
                relayMs: relayLatency,
                pollingMs: pollingLatency,
                totalMs: totalLatency || 0,
                status: "CONFIRMED",
                retryCount: 0,
                timestamp: Date.now(),
              };

              // Upload metrics async (don't block confirmation)
              uploadMetricsToSupabase(overallMetrics).catch(console.error);

              // Compare against baseline and log improvement
              compareAgainstBaseline(overallMetrics)
                .then((comparison) => {
                  if (comparison) {
                    console.log(
                      `[Metrics] ${comparison.status}: ${comparison.improvement}`,
                    );
                  }
                })
                .catch(console.error);
            }

            // Refresh user profile to reflect updated balance
            await refreshUserProfile();

            // Trigger Notification
            const otherParty =
              tx.direction === "sent" ? tx.receiver : tx.sender;
            const action =
              tx.direction === "sent" ? "sent to" : "received from";
            await this.sendNotification(
              "Confirmed",
              `${tx.amount} USDC ${action} ${otherParty}`,
            );
          } else if (job.status === "sent" || job.status === "queued") {
            // Still in-flight on relayer; keep local status as RELAYED.
            performanceTracker.recordCheckpoint(
              tx.id,
              PerformanceCheckpoint.POLLING_RESPONSE_RECEIVED,
              `Still in-flight (status: ${job.status})`,
            );
            continue;
          } else if (job.status === "failed") {
            console.error(
              `[SyncEngine] Transaction ${tx.id} FAILED on-chain: ${job.lastError}`,
            );
            performanceTracker.recordCheckpoint(
              tx.id,
              PerformanceCheckpoint.POLLING_FAILED,
              `On-chain failed: ${job.lastError}`,
            );
            await db.runAsync(
              `UPDATE transactions SET status = ? WHERE id = ?`,
              [TransactionStatus.FAILED, tx.id],
            );
            // Unlock funds if it was an outgoing transaction
            await unlockFundsOnFailure(tx.id);

            // Trigger Notification
            const otherParty =
              tx.direction === "sent" ? tx.receiver : tx.sender;
            await this.sendNotification(
              "Failed",
              `Transfer of ${tx.amount} USDC with ${otherParty} failed.`,
            );
          }
        } catch (err) {
          console.warn(
            `[SyncEngine] Failed to poll status for job ${tx.relayer_job_id}:`,
            err,
          );
          performanceTracker.recordCheckpoint(
            tx.id,
            PerformanceCheckpoint.POLLING_FAILED,
            `Error: ${err instanceof Error ? err.message : "Unknown"}`,
          );
        }
      }
    } catch (error) {
      console.error("[SyncEngine] Error during status polling:", error);
    } finally {
      this.isPolling = false;
    }
  }

  /**
   * Process all pending items in the sync queue
   */
  public async processQueue() {
    if (this.isProcessing) {
      console.log("[SyncEngine] Queue process already in progress, skipping");
      return;
    }
    if (!this.isOnline) {
      console.log("[SyncEngine] App is offline, skipping queue process");
      return;
    }

    this.isProcessing = true;
    console.log("[SyncEngine] Beginning queue processing");
    const db = await getDB();

    try {
      // Recover any SHARED transactions that never got queued (sender side)
      const unqueuedShared = await db.getAllAsync<any>(
        `SELECT t.* FROM transactions t
         LEFT JOIN sync_queue sq ON sq.id = t.id AND sq.type = 'TRANSACTION'
         WHERE t.status = ? AND sq.id IS NULL`,
        [TransactionStatus.SHARED],
      );
      for (const tx of unqueuedShared) {
        console.log(
          `[SyncEngine] Re-queuing unsynced SHARED transaction ${tx.id}`,
        );
        await db.runAsync(
          `INSERT OR REPLACE INTO sync_queue (id, type, status, retry_count, priority, data) VALUES (?, ?, ?, ?, ?, ?)`,
          [
            tx.id,
            SyncEntityType.TRANSACTION,
            SyncStatus.PENDING,
            0,
            1,
            JSON.stringify(tx),
          ],
        );
      }
      // Recover any PENDING_RECEIVED transactions that never got queued (receiver side)
      const unqueuedPendingReceived = await db.getAllAsync<any>(
        `SELECT t.* FROM transactions t
         LEFT JOIN sync_queue sq ON sq.id = t.id AND sq.type = 'TRANSACTION'
         WHERE t.status = ? AND sq.id IS NULL`,
        [TransactionStatus.PENDING_RECEIVED],
      );
      for (const tx of unqueuedPendingReceived) {
        console.log(
          `[SyncEngine] Re-queuing unsynced PENDING_RECEIVED transaction ${tx.id}`,
        );
        await db.runAsync(
          `INSERT OR REPLACE INTO sync_queue (id, type, status, retry_count, priority, data) VALUES (?, ?, ?, ?, ?, ?)`,
          [
            tx.id,
            SyncEntityType.TRANSACTION,
            SyncStatus.PENDING,
            0,
            1,
            JSON.stringify(tx),
          ],
        );
      }
      // Get all pending or failed items from the queue
      const items = await db.getAllAsync<any>(
        `SELECT * FROM sync_queue WHERE status IN (?, ?) ORDER BY last_attempt ASC LIMIT 10`,
        [SyncStatus.PENDING, SyncStatus.FAILED],
      );

      console.log(`[SyncEngine] Found ${items.length} items to sync`);

      const txItems = items.filter(
        (item: any) => item.type === SyncEntityType.TRANSACTION,
      );
      const otherItems = items.filter(
        (item: any) => item.type !== SyncEntityType.TRANSACTION,
      );

      for (const item of otherItems) {
        await this.processItem(item);
      }

      if (txItems.length > 0) {
        await this.processTransactionBatch(txItems);
      }
    } catch (error) {
      console.error("[SyncEngine] Error during queue processing:", error);
    } finally {
      this.isProcessing = false;
      console.log("[SyncEngine] Queue processing finished");
    }
  }

  private async processTransactionBatch(items: any[]) {
    const db = await getDB();
    const now = Date.now();
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (RELAYER_API_KEY) headers["x-relayer-api-key"] = RELAYER_API_KEY;

    for (const item of items) {
      performanceTracker.recordCheckpoint(
        item.id,
        PerformanceCheckpoint.RELAY_SUBMISSION_START,
        "Queued for relay submission",
      );
      await db.runAsync(
        `UPDATE sync_queue SET status = ?, last_attempt = ? WHERE id = ? AND type = ?`,
        [SyncStatus.IN_PROGRESS, now, item.id, item.type],
      );
    }

    const payloads: string[] = [];
    for (const item of items) {
      const data = JSON.parse(item.data);
      const base64Payload = await prepareForRelay(data);
      payloads.push(base64Payload);
      performanceTracker.recordCheckpoint(
        item.id,
        PerformanceCheckpoint.RELAY_QUEUE_ITEM_CREATED,
        "Payload prepared",
      );
    }

    try {
      // Record API request start
      for (const item of items) {
        performanceTracker.recordCheckpoint(
          item.id,
          PerformanceCheckpoint.RELAY_API_REQUEST_SENT,
          "API request sent",
        );
      }

      const response = await fetch(`${RELAYER_URL}/v1/intents/batch`, {
        method: "POST",
        headers,
        body: JSON.stringify({ payloads }),
      });

      // Record API response received
      for (const item of items) {
        performanceTracker.recordCheckpoint(
          item.id,
          PerformanceCheckpoint.RELAY_RESPONSE_RECEIVED,
          `Response: ${response.status}`,
        );
      }

      if (!response.ok) {
        throw new Error(`Batch relay failed: ${await response.text()}`);
      }

      const result = (await response.json()) as {
        results: Array<{
          statusCode: number;
          jobId?: string;
          message?: string;
        }>;
      };

      for (let i = 0; i < result.results.length; i++) {
        const relayResult = result.results[i];
        const item = items[i];
        if (!item) continue;

        if (relayResult.statusCode === 202 && relayResult.jobId) {
          performanceTracker.recordCheckpoint(
            item.id,
            PerformanceCheckpoint.RELAY_SUBMISSION_COMPLETE,
            `Job accepted (jobId: ${relayResult.jobId})`,
          );
          await db.runAsync(
            `UPDATE transactions SET status = ?, relayer_job_id = ? WHERE id = ?`,
            [TransactionStatus.RELAYED, relayResult.jobId, item.id],
          );
          await db.runAsync(
            `UPDATE sync_queue SET status = ? WHERE id = ? AND type = ?`,
            [SyncStatus.SUCCESS, item.id, item.type],
          );
        } else {
          performanceTracker.recordCheckpoint(
            item.id,
            PerformanceCheckpoint.RELAY_SUBMISSION_COMPLETE,
            `Rejected: ${relayResult.message || relayResult.statusCode}`,
          );
          const retryCount = (item.retry_count || 0) + 1;
          await db.runAsync(
            `UPDATE sync_queue SET status = ?, retry_count = ?, error = ?, last_attempt = ? WHERE id = ? AND type = ?`,
            [
              SyncStatus.FAILED,
              retryCount,
              relayResult.message || "Relayer rejected transaction in batch",
              Date.now(),
              item.id,
              item.type,
            ],
          );
        }
      }
      this.startPolling();
    } catch (error) {
      for (const item of items) {
        const retryCount = (item.retry_count || 0) + 1;
        await db.runAsync(
          `UPDATE sync_queue SET status = ?, retry_count = ?, error = ?, last_attempt = ? WHERE id = ? AND type = ?`,
          [
            SyncStatus.FAILED,
            retryCount,
            (error as Error).message,
            Date.now(),
            item.id,
            item.type,
          ],
        );
      }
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
        [SyncStatus.IN_PROGRESS, now, item.id, item.type],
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
      console.error(
        `[SyncEngine] Failed to sync item ${item.id} (Retry #${retryCount}):`,
        error,
      );
      await db.runAsync(
        `UPDATE sync_queue SET status = ?, retry_count = ?, error = ?, last_attempt = ? WHERE id = ? AND type = ?`,
        [
          SyncStatus.FAILED,
          retryCount,
          (error as Error).message,
          now,
          item.id,
          item.type,
        ],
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
      [SyncStatus.SUCCESS, item.id, item.type],
    );
  }

  /**
   * Handle USDC_INITIALIZATION synchronization
   */
  private async handleUSDCInitializationSync(item: any) {
    console.log(`[SyncEngine] Handling USDC Initialization for ${item.id}`);
    const user = await refreshUserProfile();
    if (!user) throw new Error("User profile not found");

    const secretKeyString = await SecureStore.getItemAsync(USER_SECRET_KEY);
    if (!secretKeyString) throw new Error("No secret key found in SecureStore");

    const secretKey = new Uint8Array(JSON.parse(secretKeyString));
    const keypair = Keypair.fromSecretKey(secretKey);

    try {
      // If user has SOL, they can pay for it themselves (Faster)
      if (user.confirmedBalance > 0.003) {
        console.log(
          "[SyncEngine] User has SOL, performing direct on-chain initialization",
        );
        const signature = await executeOnChainUSDCInit(keypair);
        console.log(
          `[SyncEngine] USDC Account initialized on-chain: ${signature}`,
        );
      } else {
        // GASLESS: Use the relayer
        console.log(
          "[SyncEngine] User has no SOL, using gasless relayer for initialization",
        );

        const hotWallet = process.env.EXPO_PUBLIC_HOT_WALLET;
        if (!hotWallet)
          throw new Error(
            "EXPO_PUBLIC_HOT_WALLET is required for secure relay intents",
          );
        const nonce = await Crypto.digestStringAsync(
          Crypto.CryptoDigestAlgorithm.SHA256,
          `init-nonce:${user.id}:${Date.now()}`,
        );
        const intent = {
          type: "USDC_INITIALIZATION",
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
        const id = await Crypto.digestStringAsync(
          Crypto.CryptoDigestAlgorithm.SHA256,
          idMaterial,
        );

        const message = await signableMessageForIntentId(id);
        const signatureBytes = nacl.sign.detached(message, keypair.secretKey);
        const signature = Buffer.from(signatureBytes).toString("base64");

        const intentBundle = {
          intent: { ...intent, id, signature },
        };
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
        };
        if (RELAYER_API_KEY) headers["x-relayer-api-key"] = RELAYER_API_KEY;

        const response = await fetch(`${RELAYER_URL}/v1/intents`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            payload: Buffer.from(JSON.stringify(intentBundle)).toString(
              "base64",
            ),
          }),
        });

        if (!response.ok) {
          throw new Error("Relayer failed to queue initialization during sync");
        }

        console.log(
          "[SyncEngine] Gasless initialization intent sent to relayer",
        );
      }

      // Update local profile with new balance/status
      await refreshUserProfile();

      const db = await getDB();
      await db.runAsync(
        `UPDATE sync_queue SET status = ? WHERE id = ? AND type = ?`,
        [SyncStatus.SUCCESS, item.id, item.type],
      );
    } catch (error) {
      console.error(
        `[SyncEngine] USDC Initialization failed for ${item.id}:`,
        error,
      );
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
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (RELAYER_API_KEY) headers["x-relayer-api-key"] = RELAYER_API_KEY;
      const response = await fetch(`${RELAYER_URL}/v1/intents`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          payload: base64Payload,
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Relayer error: ${errorText}`);
      }

      const result = (await response.json()) as {
        jobId: string;
        signature?: string;
      };
      console.log(`[SyncEngine] Relayer accepted transaction: ${result.jobId}`);

      const db = await getDB();
      // Update transaction status locally
      await db.runAsync(
        `UPDATE transactions SET status = ?, relayer_job_id = ?, tx_hash = ? WHERE id = ?`,
        [
          TransactionStatus.RELAYED,
          result.jobId,
          result.signature || null,
          item.id,
        ],
      );

      // Mark queue item as success
      await db.runAsync(
        `UPDATE sync_queue SET status = ? WHERE id = ? AND type = ?`,
        [SyncStatus.SUCCESS, item.id, item.type],
      );

      // Start polling if not already
      this.startPolling();
    } catch (error) {
      console.error(`[SyncEngine] Relay failed for ${item.id}:`, error);
      throw error;
    }
  }
}

export const syncEngine = new SyncEngine();
