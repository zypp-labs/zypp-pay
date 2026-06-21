/**
 * Performance Instrumentation Utility
 * Tracks latency for key payment operations:
 * - Signing (local crypto operations)
 * - Relay Handoff (submission to relayer)
 * - Polling (status confirmation from relayer)
 */

import { getDB } from "../db/local/schema";

export enum PerformanceCheckpoint {
  // Signing phase
  SIGN_START = "sign_start",
  SIGN_NONCE_GENERATED = "sign_nonce_generated",
  SIGN_HASH_COMPUTED = "sign_hash_computed",
  SIGN_SIGNATURE_CREATED = "sign_signature_created",
  SIGN_COMPLETE = "sign_complete",

  // Relay Handoff phase
  RELAY_SUBMISSION_START = "relay_submission_start",
  RELAY_QUEUE_ITEM_CREATED = "relay_queue_item_created",
  RELAY_API_REQUEST_SENT = "relay_api_request_sent",
  RELAY_RESPONSE_RECEIVED = "relay_response_received",
  RELAY_SUBMISSION_COMPLETE = "relay_submission_complete",

  // Polling phase
  POLLING_START = "polling_start",
  POLLING_REQUEST_SENT = "polling_request_sent",
  POLLING_RESPONSE_RECEIVED = "polling_response_received",
  POLLING_CONFIRMED = "polling_confirmed",
  POLLING_FAILED = "polling_failed",

  // End-to-end
  PAYMENT_INITIATED = "payment_initiated",
  PAYMENT_CONFIRMED = "payment_confirmed",
}

export interface PerformanceMetric {
  transactionId: string;
  checkpointName: PerformanceCheckpoint;
  timestamp: number;
  elapsedMs: number; // Time since transaction started
  notes?: string;
  retryCount?: number;
}

class PerformanceTracker {
  private transactionTimers: Map<string, number> = new Map();
  private checkpointHistory: Map<string, PerformanceMetric[]> = new Map();

  /**
   * Start tracking a transaction
   */
  public startTransaction(transactionId: string) {
    this.transactionTimers.set(transactionId, Date.now());
    this.checkpointHistory.set(transactionId, []);
    console.log(`[Performance] Transaction ${transactionId} tracking started`);
  }

  /**
   * Record a checkpoint for a transaction
   */
  public recordCheckpoint(
    transactionId: string,
    checkpoint: PerformanceCheckpoint,
    notes?: string,
    retryCount?: number,
  ) {
    const startTime = this.transactionTimers.get(transactionId);
    if (!startTime) {
      console.warn(
        `[Performance] No start time found for transaction ${transactionId}`,
      );
      return;
    }

    const now = Date.now();
    const elapsedMs = now - startTime;

    const metric: PerformanceMetric = {
      transactionId,
      checkpointName: checkpoint,
      timestamp: now,
      elapsedMs,
      notes,
      retryCount,
    };

    const history = this.checkpointHistory.get(transactionId) || [];
    history.push(metric);
    this.checkpointHistory.set(transactionId, history);

    console.log(
      `[Performance] ${checkpoint} @ ${elapsedMs}ms${notes ? ` (${notes})` : ""}${
        retryCount ? ` [retry ${retryCount}]` : ""
      }`,
    );

    // Persist to database for later analysis
    this.persistMetric(metric).catch(console.error);
  }

  /**
   * Get latency between two checkpoints
   */
  public getLatency(
    transactionId: string,
    fromCheckpoint: PerformanceCheckpoint,
    toCheckpoint: PerformanceCheckpoint,
  ): number | null {
    const history = this.checkpointHistory.get(transactionId);
    if (!history) return null;

    const fromMetric = history.find((m) => m.checkpointName === fromCheckpoint);
    const toMetric = history.find((m) => m.checkpointName === toCheckpoint);

    if (!fromMetric || !toMetric) return null;

    return toMetric.elapsedMs - fromMetric.elapsedMs;
  }

  /**
   * Get all checkpoints for a transaction
   */
  public getTransactionMetrics(transactionId: string): PerformanceMetric[] {
    return this.checkpointHistory.get(transactionId) || [];
  }

  /**
   * Clear tracking for a transaction
   */
  public clearTransaction(transactionId: string) {
    this.transactionTimers.delete(transactionId);
    this.checkpointHistory.delete(transactionId);
  }

  /**
   * Persist metric to local database
   */
  private async persistMetric(metric: PerformanceMetric) {
    try {
      const db = await getDB();
      // Create table if it doesn't exist
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS performance_metrics (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          transactionId TEXT NOT NULL,
          checkpointName TEXT NOT NULL,
          timestamp INTEGER NOT NULL,
          elapsedMs INTEGER NOT NULL,
          notes TEXT,
          retryCount INTEGER,
          createdAt INTEGER DEFAULT (strftime('%s', 'now'))
        )
      `);

      // Insert the metric
      await db.runAsync(
        `INSERT INTO performance_metrics (transactionId, checkpointName, timestamp, elapsedMs, notes, retryCount)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          metric.transactionId,
          metric.checkpointName,
          metric.timestamp,
          metric.elapsedMs,
          metric.notes || null,
          metric.retryCount || null,
        ],
      );
    } catch (error) {
      console.error("[Performance] Failed to persist metric:", error);
    }
  }

  /**
   * Get performance summary for a transaction
   * Returns: { signing_ms, relay_ms, polling_ms, total_ms }
   */
  public async getTransactionSummary(transactionId: string) {
    const metrics = this.getTransactionMetrics(transactionId);
    if (metrics.length === 0) return null;

    const signing = this.getLatency(
      transactionId,
      PerformanceCheckpoint.SIGN_START,
      PerformanceCheckpoint.SIGN_COMPLETE,
    );

    const relay = this.getLatency(
      transactionId,
      PerformanceCheckpoint.RELAY_SUBMISSION_START,
      PerformanceCheckpoint.RELAY_SUBMISSION_COMPLETE,
    );

    const polling = this.getLatency(
      transactionId,
      PerformanceCheckpoint.POLLING_START,
      PerformanceCheckpoint.POLLING_CONFIRMED,
    );

    const total = metrics[metrics.length - 1].elapsedMs - metrics[0].elapsedMs;

    return {
      signing_ms: signing,
      relay_ms: relay,
      polling_ms: polling,
      total_ms: total,
      retryCount: metrics.filter((m) => m.retryCount).length,
    };
  }

  /**
   * Query performance metrics from database
   * Returns aggregated stats (p50, p95, p99) for a checkpoint
   */
  public async queryCheckpointStats(checkpoint: PerformanceCheckpoint) {
    try {
      const db = await getDB();
      const result = await db.getAllAsync(
        `
        SELECT 
          COUNT(*) as count,
          AVG(elapsedMs) as mean_ms,
          MIN(elapsedMs) as min_ms,
          MAX(elapsedMs) as max_ms
        FROM performance_metrics
        WHERE checkpointName = ?
      `,
        [checkpoint],
      );

      if (result.length === 0) return null;

      const stats = result[0];

      // Simple percentile calculation (in production, use proper percentile query)
      const percentiles = await db.getAllAsync(
        `
        SELECT elapsedMs FROM performance_metrics
        WHERE checkpointName = ?
        ORDER BY elapsedMs ASC
      `,
        [checkpoint],
      );

      const p50 =
        (percentiles[Math.floor(percentiles.length * 0.5)] as any)?.elapsedMs ||
        0;
      const p95 =
        (percentiles[Math.floor(percentiles.length * 0.95)] as any)
          ?.elapsedMs || 0;
      const p99 =
        (percentiles[Math.floor(percentiles.length * 0.99)] as any)
          ?.elapsedMs || 0;

      return {
        checkpoint,
        count: (stats as any).count,
        mean_ms: Math.round((stats as any).mean_ms),
        min_ms: (stats as any).min_ms,
        max_ms: (stats as any).max_ms,
        p50_ms: p50,
        p95_ms: p95,
        p99_ms: p99,
      };
    } catch (error) {
      console.error("[Performance] Failed to query stats:", error);
      return null;
    }
  }
}

// Singleton instance
export const performanceTracker = new PerformanceTracker();
