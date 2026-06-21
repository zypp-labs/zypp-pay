/**
 * Metrics Sync Utility
 * Uploads overall transaction metrics to Supabase for latency tracking
 * Only sends aggregate data (signing, relay, polling, total times)
 * Checkpoint-level details remain local in SQLite
 */

import { createClient } from "@supabase/supabase-js";
import { PerformanceCheckpoint } from "./performance";
import NetInfo from "@react-native-community/netinfo";

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY = process.env.EXPO_PUBLIC_SUPABASE_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  throw new Error("Supabase credentials required for metrics sync");
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

export interface OverallTransactionMetrics {
  transactionId: string;
  signingMs: number | null;
  relayMs: number | null;
  pollingMs: number | null;
  totalMs: number;
  status: "CONFIRMED" | "FAILED" | "TIMEOUT";
  retryCount: number;
  deviceInfo?: string;
  networkType?: string;
  timestamp: number;
}

/**
 * Get current network type (WiFi or Cellular)
 */
export const getNetworkType = async (): Promise<string> => {
  try {
    const state = await NetInfo.fetch();
    if (state.type === "wifi") return "WiFi";
    if (state.type === "cellular") return "Cellular";
    return state.type || "Unknown";
  } catch {
    return "Unknown";
  }
};

/**
 * Upload overall metrics to Supabase
 * Called after each transaction completes
 */
export const uploadMetricsToSupabase = async (
  metrics: OverallTransactionMetrics,
): Promise<boolean> => {
  try {
    const networkType = await getNetworkType();

    const { error } = await supabase.from("transaction_metrics").insert([
      {
        transaction_id: metrics.transactionId,
        signing_ms: metrics.signingMs,
        relay_ms: metrics.relayMs,
        polling_ms: metrics.pollingMs,
        total_ms: metrics.totalMs,
        status: metrics.status,
        retry_count: metrics.retryCount,
        device_info: metrics.deviceInfo || "unknown",
        network_type: networkType,
        created_at: new Date(metrics.timestamp).toISOString(),
      },
    ]);

    if (error) {
      console.error("[MetricsSync] Failed to upload metrics:", error);
      return false;
    }

    console.log(
      `[MetricsSync] Uploaded metrics for transaction ${metrics.transactionId}`,
    );
    return true;
  } catch (error) {
    console.error("[MetricsSync] Exception uploading metrics:", error);
    return false;
  }
};

/**
 * Query baseline metrics from Supabase
 * Returns aggregated stats (p50, p95, p99) for latency comparison
 */
export const queryBaselineMetrics = async (): Promise<{
  signingP95: number | null;
  relayP95: number | null;
  pollingP95: number | null;
  totalP95: number | null;
} | null> => {
  try {
    const { data, error } = await supabase
      .from("transaction_metrics")
      .select("signing_ms, relay_ms, polling_ms, total_ms")
      .eq("status", "CONFIRMED")
      .order("created_at", { ascending: false })
      .limit(100);

    if (error || !data || data.length === 0) {
      console.warn("[MetricsSync] No baseline data available");
      return null;
    }

    // Calculate p95 for each metric
    const signingTimes = (data as any[])
      .map((d) => d.signing_ms)
      .filter((v): v is number => v !== null)
      .sort((a, b) => a - b);

    const relayTimes = (data as any[])
      .map((d) => d.relay_ms)
      .filter((v): v is number => v !== null)
      .sort((a, b) => a - b);

    const pollingTimes = (data as any[])
      .map((d) => d.polling_ms)
      .filter((v): v is number => v !== null)
      .sort((a, b) => a - b);

    const totalTimes = (data as any[])
      .map((d) => d.total_ms)
      .filter((v): v is number => v !== null)
      .sort((a, b) => a - b);

    const getP95 = (times: number[]): number | null => {
      if (times.length === 0) return null;
      const idx = Math.ceil(times.length * 0.95) - 1;
      return times[idx] || null;
    };

    return {
      signingP95: getP95(signingTimes),
      relayP95: getP95(relayTimes),
      pollingP95: getP95(pollingTimes),
      totalP95: getP95(totalTimes),
    };
  } catch (error) {
    console.error("[MetricsSync] Exception querying baseline:", error);
    return null;
  }
};

/**
 * Compare new transaction against baseline
 */
export const compareAgainstBaseline = async (
  metrics: OverallTransactionMetrics,
): Promise<{ improvement: string; status: string } | null> => {
  const baseline = await queryBaselineMetrics();
  if (!baseline) return null;

  const improvements: string[] = [];

  if (
    baseline.signingP95 &&
    metrics.signingMs &&
    metrics.signingMs < baseline.signingP95
  ) {
    const pct = Math.round(
      ((baseline.signingP95 - metrics.signingMs) / baseline.signingP95) * 100,
    );
    improvements.push(`Signing: ${pct}% faster`);
  }

  if (
    baseline.relayP95 &&
    metrics.relayMs &&
    metrics.relayMs < baseline.relayP95
  ) {
    const pct = Math.round(
      ((baseline.relayP95 - metrics.relayMs) / baseline.relayP95) * 100,
    );
    improvements.push(`Relay: ${pct}% faster`);
  }

  if (
    baseline.pollingP95 &&
    metrics.pollingMs &&
    metrics.pollingMs < baseline.pollingP95
  ) {
    const pct = Math.round(
      ((baseline.pollingP95 - metrics.pollingMs) / baseline.pollingP95) * 100,
    );
    improvements.push(`Polling: ${pct}% faster`);
  }

  return {
    improvement:
      improvements.length > 0
        ? improvements.join("; ")
        : "No improvement vs baseline",
    status: improvements.length > 0 ? "IMPROVED" : "BASELINE",
  };
};
