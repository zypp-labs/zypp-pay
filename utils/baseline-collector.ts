/**
 * Baseline Measurement Script
 * Collects performance data from test transactions and generates baseline report
 *
 * Usage:
 * 1. Run 5-10 test payments in the app
 * 2. Run this script to generate baseline report
 * 3. Use metrics to set optimization targets
 */

import { PerformanceDashboard } from "./performance-dashboard";
import { getDB } from "../db/local/schema";

export interface BaselineMeasurement {
  timestamp: string;
  totalTransactions: number;
  signingMetrics: {
    mean_ms: number;
    p50_ms: number;
    p95_ms: number;
    p99_ms: number;
    min_ms: number;
    max_ms: number;
  };
  relayMetrics: {
    mean_ms: number;
    p50_ms: number;
    p95_ms: number;
    p99_ms: number;
    min_ms: number;
    max_ms: number;
  };
  pollingMetrics: {
    mean_ms: number;
    p50_ms: number;
    p95_ms: number;
    p99_ms: number;
    min_ms: number;
    max_ms: number;
  };
  endToEndMetrics: {
    mean_ms: number;
    p50_ms: number;
    p95_ms: number;
    p99_ms: number;
    min_ms: number;
    max_ms: number;
  };
  recommendations: string[];
}

export class BaselineMeasurementCollector {
  /**
   * Generate baseline report from collected metrics
   */
  static async generateBaseline(): Promise<BaselineMeasurement | null> {
    try {
      const db = await getDB();

      // Get all transactions with performance data
      const txs = (await db.getAllAsync(`
        SELECT DISTINCT transactionId FROM performance_metrics
        ORDER BY timestamp DESC
      `)) as any[];

      if (txs.length === 0) {
        console.log(
          "[Baseline] No transactions found. Run test payments first.",
        );
        return null;
      }

      console.log(`[Baseline] Analyzing ${txs.length} transactions...`);

      // Collect phase-specific metrics
      const signingTimes: number[] = [];
      const relayTimes: number[] = [];
      const pollingTimes: number[] = [];
      const endToEndTimes: number[] = [];

      for (const tx of txs) {
        const summary = await PerformanceDashboard.getTransactionSummary(
          tx.transactionId,
        );
        if (!summary) continue;

        if (summary.signing_ms !== null) signingTimes.push(summary.signing_ms);
        if (summary.relay_ms !== null) relayTimes.push(summary.relay_ms);
        if (summary.polling_ms !== null) pollingTimes.push(summary.polling_ms);
        if (summary.total_ms !== null) endToEndTimes.push(summary.total_ms);
      }

      // Calculate statistics for each phase
      const signingMetrics = this.calculateStats(signingTimes);
      const relayMetrics = this.calculateStats(relayTimes);
      const pollingMetrics = this.calculateStats(pollingTimes);
      const endToEndMetrics = this.calculateStats(endToEndTimes);

      // Generate recommendations based on metrics
      const recommendations = this.generateRecommendations(
        signingMetrics,
        relayMetrics,
        pollingMetrics,
        endToEndMetrics,
      );

      const baseline: BaselineMeasurement = {
        timestamp: new Date().toISOString(),
        totalTransactions: txs.length,
        signingMetrics,
        relayMetrics,
        pollingMetrics,
        endToEndMetrics,
        recommendations,
      };

      return baseline;
    } catch (error) {
      console.error("[Baseline] Failed to generate baseline:", error);
      return null;
    }
  }

  /**
   * Display baseline report in human-readable format
   */
  static async displayBaseline(): Promise<void> {
    const baseline = await this.generateBaseline();
    if (!baseline) {
      console.log("No baseline data available.");
      return;
    }

    let report =
      "\n╔════════════════════════════════════════════════════════════════╗\n";
    report +=
      "║              ZYPP PAY - BASELINE MEASUREMENT REPORT               ║\n";
    report +=
      "╚════════════════════════════════════════════════════════════════╝\n\n";

    report += `Generated: ${baseline.timestamp}\n`;
    report += `Total Transactions Analyzed: ${baseline.totalTransactions}\n\n`;

    // Signing phase
    report += this.formatMetricsTable(
      "SIGNING PHASE",
      baseline.signingMetrics,
      500,
    );

    // Relay phase
    report += this.formatMetricsTable(
      "RELAY HANDOFF PHASE",
      baseline.relayMetrics,
      2000,
    );

    // Polling phase
    report += this.formatMetricsTable(
      "POLLING PHASE",
      baseline.pollingMetrics,
      5000,
    );

    // End-to-end
    report += this.formatMetricsTable(
      "END-TO-END (P95)",
      baseline.endToEndMetrics,
      10000,
    );

    // Recommendations
    report +=
      "\n┌─ OPTIMIZATION RECOMMENDATIONS ─────────────────────────────────┐\n";
    for (const rec of baseline.recommendations) {
      report += `│ • ${rec.padEnd(55)} │\n`;
    }
    report +=
      "└────────────────────────────────────────────────────────────────┘\n";

    console.log(report);
  }

  /**
   * Export baseline as JSON for integration with CI/monitoring tools
   */
  static async exportBaseline(): Promise<BaselineMeasurement | null> {
    return this.generateBaseline();
  }

  /**
   * Private: Calculate p50, p95, p99 stats
   */
  private static calculateStats(values: number[]): {
    mean_ms: number;
    p50_ms: number;
    p95_ms: number;
    p99_ms: number;
    min_ms: number;
    max_ms: number;
  } {
    if (values.length === 0) {
      return {
        mean_ms: 0,
        p50_ms: 0,
        p95_ms: 0,
        p99_ms: 0,
        min_ms: 0,
        max_ms: 0,
      };
    }

    const sorted = values.sort((a, b) => a - b);
    const mean = Math.round(values.reduce((a, b) => a + b, 0) / values.length);
    const p50 = sorted[Math.floor(sorted.length * 0.5)];
    const p95 = sorted[Math.floor(sorted.length * 0.95)];
    const p99 = sorted[Math.floor(sorted.length * 0.99)];

    return {
      mean_ms: mean,
      p50_ms: p50,
      p95_ms: p95,
      p99_ms: p99,
      min_ms: Math.min(...values),
      max_ms: Math.max(...values),
    };
  }

  /**
   * Private: Format metrics as ASCII table
   */
  private static formatMetricsTable(
    title: string,
    metrics: any,
    target: number,
  ): string {
    const p95Status = metrics.p95_ms <= target ? "✓" : "✗";
    const p95Color = metrics.p95_ms <= target ? "OK" : "SLOW";

    let table = `\n┌─ ${title} ${"-".repeat(48 - title.length)}┐\n`;
    table += `│ Mean:    ${String(metrics.mean_ms).padEnd(6)}ms │ Min: ${String(metrics.min_ms).padEnd(6)}ms │ Max: ${String(metrics.max_ms).padEnd(6)}ms │\n`;
    table += `│ P50:     ${String(metrics.p50_ms).padEnd(6)}ms │ P95: ${String(metrics.p95_ms).padEnd(6)}ms │ P99: ${String(metrics.p99_ms).padEnd(6)}ms │\n`;
    table += `│ Target:  <${String(target).padEnd(5)}ms  [${p95Status} ${p95Color}]${" ".repeat(30 - p95Color.length)}│\n`;
    table += `└${"─".repeat(66)}┘\n`;

    return table;
  }

  /**
   * Private: Generate optimization recommendations
   */
  private static generateRecommendations(
    signing: any,
    relay: any,
    polling: any,
    endToEnd: any,
  ): string[] {
    const recs: string[] = [];

    // Signing recommendations
    if (signing.p95_ms > 500) {
      recs.push(
        "Signing slow (>500ms). Consider: parallel crypto ops, cached blockhash, faster auth UI.",
      );
    }
    if (signing.p99_ms > 1000) {
      recs.push(
        "Signing P99 exceeds 1s. Profile tweetnacl & biometric auth overhead.",
      );
    }

    // Relay recommendations
    if (relay.p95_ms > 2000) {
      recs.push(
        "Relay handoff slow (>2s). Check: batch size, API latency, network retry logic.",
      );
    }
    if (relay.p99_ms > 5000) {
      recs.push(
        "Relay P99 exceeds 5s. May indicate network flakiness or relayer congestion.",
      );
    }

    // Polling recommendations
    if (polling.p95_ms > 5000) {
      recs.push(
        "Polling slow. Consider: faster poll interval, parallel requests, optimistic UI.",
      );
    }

    // End-to-end recommendations
    if (endToEnd.p95_ms > 10000) {
      recs.push(
        "End-to-end P95 exceeds 10s target. Largest bottleneck determines priority.",
      );
    }

    if (recs.length === 0) {
      recs.push(
        "✓ All metrics within target ranges. No optimization needed for release.",
      );
    }

    return recs;
  }
}

/**
 * Run baseline collection from command line
 * Usage: npx ts-node utils/baseline-collector.ts
 */
if (require.main === module) {
  BaselineMeasurementCollector.displayBaseline().catch(console.error);
}
