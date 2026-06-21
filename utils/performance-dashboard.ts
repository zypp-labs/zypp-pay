/**
 * Performance Dashboard Utility
 * Queries and displays performance metrics for analysis
 * Can be run as a debug utility or embedded in app settings
 */

import { getDB } from "../db/local/schema";
import { PerformanceCheckpoint } from "./performance";

export interface PerformanceStats {
  checkpoint: string;
  count: number;
  mean_ms: number;
  min_ms: number;
  max_ms: number;
  p50_ms: number;
  p95_ms: number;
  p99_ms: number;
}

export interface TransactionPerformanceSummary {
  transactionId: string;
  signing_ms: number | null;
  relay_ms: number | null;
  polling_ms: number | null;
  total_ms: number | null;
  retryCount: number;
}

export class PerformanceDashboard {
  /**
   * Get statistics for all checkpoints
   */
  static async getAllCheckpointStats(): Promise<PerformanceStats[]> {
    try {
      const db = await getDB();

      const checkpoints = Object.values(PerformanceCheckpoint);
      const stats: PerformanceStats[] = [];

      for (const checkpoint of checkpoints) {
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

        if (result.length === 0 || (result[0] as any).count === 0) continue;

        const row = result[0] as any;
        const percentiles = await db.getAllAsync(
          `
          SELECT elapsedMs FROM performance_metrics
          WHERE checkpointName = ?
          ORDER BY elapsedMs ASC
        `,
          [checkpoint],
        );

        const p50Idx = Math.floor(percentiles.length * 0.5);
        const p95Idx = Math.floor(percentiles.length * 0.95);
        const p99Idx = Math.floor(percentiles.length * 0.99);

        stats.push({
          checkpoint,
          count: row.count,
          mean_ms: Math.round(row.mean_ms),
          min_ms: row.min_ms,
          max_ms: row.max_ms,
          p50_ms: (percentiles[p50Idx] as any)?.elapsedMs || 0,
          p95_ms: (percentiles[p95Idx] as any)?.elapsedMs || 0,
          p99_ms: (percentiles[p99Idx] as any)?.elapsedMs || 0,
        });
      }

      return stats;
    } catch (error) {
      console.error(
        "[PerformanceDashboard] Failed to get checkpoint stats:",
        error,
      );
      return [];
    }
  }

  /**
   * Get performance summary for a specific transaction
   */
  static async getTransactionSummary(
    transactionId: string,
  ): Promise<TransactionPerformanceSummary | null> {
    try {
      const db = await getDB();

      const metrics = await db.getAllAsync(
        `
        SELECT * FROM performance_metrics
        WHERE transactionId = ?
        ORDER BY timestamp ASC
      `,
        [transactionId],
      );

      if (metrics.length === 0) return null;

      const metricsArray = metrics as any[];

      // Calculate durations between checkpoints
      const signing = this.getLatency(
        metricsArray,
        PerformanceCheckpoint.SIGN_START,
        PerformanceCheckpoint.SIGN_COMPLETE,
      );

      const relay = this.getLatency(
        metricsArray,
        PerformanceCheckpoint.RELAY_SUBMISSION_START,
        PerformanceCheckpoint.RELAY_SUBMISSION_COMPLETE,
      );

      const polling = this.getLatency(
        metricsArray,
        PerformanceCheckpoint.POLLING_START,
        PerformanceCheckpoint.POLLING_CONFIRMED,
      );

      const total = metricsArray[metricsArray.length - 1]?.elapsedMs || null;

      const retryCount = metricsArray.filter((m) => m.retryCount > 0).length;

      return {
        transactionId,
        signing_ms: signing,
        relay_ms: relay,
        polling_ms: polling,
        total_ms: total,
        retryCount,
      };
    } catch (error) {
      console.error(
        "[PerformanceDashboard] Failed to get transaction summary:",
        error,
      );
      return null;
    }
  }

  /**
   * Get recent transactions with performance data
   */
  static async getRecentTransactionsSummary(
    limit: number = 20,
  ): Promise<TransactionPerformanceSummary[]> {
    try {
      const db = await getDB();

      const recentTxs = await db.getAllAsync(
        `
        SELECT DISTINCT transactionId FROM performance_metrics
        ORDER BY timestamp DESC
        LIMIT ?
      `,
        [limit],
      );

      const summaries: TransactionPerformanceSummary[] = [];

      for (const row of recentTxs as any[]) {
        const summary = await this.getTransactionSummary(row.transactionId);
        if (summary) summaries.push(summary);
      }

      return summaries;
    } catch (error) {
      console.error(
        "[PerformanceDashboard] Failed to get recent transactions:",
        error,
      );
      return [];
    }
  }

  /**
   * Generate performance report for a time period
   */
  static async generateReport(
    startTime?: number,
    endTime?: number,
  ): Promise<string> {
    try {
      const stats = await this.getAllCheckpointStats();
      const recentTxs = await this.getRecentTransactionsSummary(10);

      let report = "\n=== ZYPP PAY PERFORMANCE REPORT ===\n";
      report += `Generated: ${new Date().toISOString()}\n\n`;

      // Checkpoint stats table
      report += "## CHECKPOINT STATISTICS\n";
      report +=
        "Checkpoint                                     | Count  | Mean    | P50     | P95     | P99\n";
      report += `${"-".repeat(45)}-+-${"-".repeat(6)}-+-${"-".repeat(7)}-+-${"-".repeat(7)}-+-${"-".repeat(7)}-+-${"-".repeat(7)}\n`;

      for (const stat of stats) {
        const checkpointPad = stat.checkpoint.padEnd(45);
        const countPad = String(stat.count).padEnd(6);
        const meanPad = String(stat.mean_ms).padEnd(7);
        const p50Pad = String(stat.p50_ms).padEnd(7);
        const p95Pad = String(stat.p95_ms).padEnd(7);
        const p99Str = String(stat.p99_ms);
        report += `${checkpointPad} | ${countPad} | ${meanPad} | ${p50Pad} | ${p95Pad} | ${p99Str}\n`;
      }

      // Transaction summary
      report += "\n## RECENT TRANSACTIONS\n";
      report +=
        "TX ID                                    | Sign   | Relay  | Poll   | Total  | Retry\n";
      report += `${"-".repeat(40)}-+-${"-".repeat(6)}-+-${"-".repeat(6)}-+-${"-".repeat(6)}-+-${"-".repeat(6)}-+-${"-".repeat(5)}\n`;

      for (const tx of recentTxs) {
        const txIdPad = tx.transactionId.substring(0, 40).padEnd(40);
        const signPad = String(tx.signing_ms || "-").padEnd(6);
        const relayPad = String(tx.relay_ms || "-").padEnd(6);
        const pollPad = String(tx.polling_ms || "-").padEnd(6);
        const totalPad = String(tx.total_ms || "-").padEnd(6);
        const retryStr = String(tx.retryCount);
        report += `${txIdPad} | ${signPad} | ${relayPad} | ${pollPad} | ${totalPad} | ${retryStr}\n`;
      }

      // Summary stats
      const avgSigning = Math.round(
        recentTxs.reduce((sum, tx) => sum + (tx.signing_ms || 0), 0) /
          (recentTxs.filter((tx) => tx.signing_ms).length || 1),
      );
      const avgRelay = Math.round(
        recentTxs.reduce((sum, tx) => sum + (tx.relay_ms || 0), 0) /
          (recentTxs.filter((tx) => tx.relay_ms).length || 1),
      );
      const avgPolling = Math.round(
        recentTxs.reduce((sum, tx) => sum + (tx.polling_ms || 0), 0) /
          (recentTxs.filter((tx) => tx.polling_ms).length || 1),
      );

      report += "\n## SUMMARY\n";
      report += `Average Signing Time: ${avgSigning}ms\n`;
      report += `Average Relay Time: ${avgRelay}ms\n`;
      report += `Average Polling Time: ${avgPolling}ms\n`;

      return report;
    } catch (error) {
      console.error("[PerformanceDashboard] Failed to generate report:", error);
      return `[Error] Failed to generate report: ${error}`;
    }
  }

  /**
   * Helper: Calculate latency between two checkpoints
   */
  private static getLatency(
    metrics: any[],
    fromCheckpoint: PerformanceCheckpoint,
    toCheckpoint: PerformanceCheckpoint,
  ): number | null {
    const from = metrics.find((m) => m.checkpointName === fromCheckpoint);
    const to = metrics.find((m) => m.checkpointName === toCheckpoint);

    if (!from || !to) return null;
    return to.elapsedMs - from.elapsedMs;
  }

  /**
   * Export metrics as JSON for external analysis
   */
  static async exportMetricsAsJSON(transactionId?: string): Promise<any[]> {
    try {
      const db = await getDB();

      let query = "SELECT * FROM performance_metrics";
      const params: any[] = [];

      if (transactionId) {
        query += " WHERE transactionId = ?";
        params.push(transactionId);
      }

      query += " ORDER BY timestamp ASC";

      const metrics = await db.getAllAsync(query, params);
      return metrics as any[];
    } catch (error) {
      console.error("[PerformanceDashboard] Failed to export metrics:", error);
      return [];
    }
  }

  /**
   * Clear old metrics (cleanup for storage)
   */
  static async clearOldMetrics(olderThanDays: number = 7): Promise<number> {
    try {
      const db = await getDB();
      const cutoffTime = Date.now() - olderThanDays * 24 * 60 * 60 * 1000;

      const result = await db.runAsync(
        "DELETE FROM performance_metrics WHERE createdAt < ?",
        [cutoffTime / 1000],
      );

      return result.changes || 0;
    } catch (error) {
      console.error(
        "[PerformanceDashboard] Failed to clear old metrics:",
        error,
      );
      return 0;
    }
  }
}
