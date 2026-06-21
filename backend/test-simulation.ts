/**
 * Test Simulation - Standalone Version
 * Tests metrics collection without Expo dependencies
 * Creates mock transactions and verifies Supabase upload
 */

import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY = process.env.EXPO_PUBLIC_SUPABASE_KEY;
const NUM_TRANSACTIONS = 5;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error("Error: EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_KEY required");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

async function generateMockMetrics() {
  const metrics = [];
  
  for (let i = 0; i < NUM_TRANSACTIONS; i++) {
    const signing = 150 + Math.random() * 150; // 150-300ms
    const relay = 700 + Math.random() * 600; // 700-1300ms
    const polling = 2000 + Math.random() * 3000; // 2000-5000ms
    
    metrics.push({
      transaction_id: `sim-${Date.now()}-${i}`,
      signing_ms: Math.round(signing),
      relay_ms: Math.round(relay),
      polling_ms: Math.round(polling),
      total_ms: Math.round(signing + relay + polling),
      status: "CONFIRMED",
      retry_count: 0,
      device_info: "test-simulator",
      network_type: "WiFi",
    });
  }
  
  return metrics;
}

async function runSimulation() {
  console.log("\nTest Transaction Simulation");
  console.log("===========================\n");

  try {
    // 1. Generate mock metrics
    console.log("1. Generating mock transaction metrics...");
    const mockMetrics = await generateMockMetrics();
    console.log(`   Generated ${mockMetrics.length} mock transactions\n`);

    // 2. Upload to Supabase
    console.log("2. Uploading metrics to Supabase...");
    const { data, error } = await supabase
      .from("transaction_metrics")
      .insert(mockMetrics)
      .select();

    if (error) {
      console.error(`   ERROR: ${error.message}`);
      console.error("   Make sure transaction_metrics table exists");
      console.error("   Run: db/migrations/002_transaction_metrics.sql");
      process.exit(1);
    }

    console.log(`   SUCCESS: Inserted ${data?.length || 0} metrics\n`);

    // 3. Query back the metrics
    console.log("3. Querying metrics from Supabase...");
    const { data: queryData, error: queryError } = await supabase
      .from("transaction_metrics")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(10);

    if (queryError) {
      console.error(`   ERROR: ${queryError.message}`);
      process.exit(1);
    }

    console.log(`   SUCCESS: Retrieved ${queryData?.length || 0} metrics\n`);

    // 4. Display recent metrics
    if (queryData && queryData.length > 0) {
      console.log("4. Recent Metrics:");
      (queryData as any[]).slice(0, 5).forEach((m) => {
        console.log(`   TX: ${m.transaction_id}`);
        console.log(`   Signing: ${m.signing_ms}ms | Relay: ${m.relay_ms}ms | Polling: ${m.polling_ms}ms | Total: ${m.total_ms}ms`);
      });
      console.log();
    }

    // 5. Calculate baseline
    console.log("5. Calculating Baseline Metrics...");
    const { data: baselineData, error: baselineError } = await supabase
      .from("transaction_metrics")
      .select("signing_ms, relay_ms, polling_ms, total_ms")
      .eq("status", "CONFIRMED")
      .order("created_at", { ascending: false })
      .limit(100);

    if (baselineError) {
      console.error(`   ERROR: ${baselineError.message}`);
      process.exit(1);
    }

    if (baselineData && baselineData.length > 0) {
      const signingTimes = (baselineData as any[])
        .map((d) => d.signing_ms)
        .filter((v): v is number => v !== null)
        .sort((a, b) => a - b);

      const relayTimes = (baselineData as any[])
        .map((d) => d.relay_ms)
        .filter((v): v is number => v !== null)
        .sort((a, b) => a - b);

      const pollingTimes = (baselineData as any[])
        .map((d) => d.polling_ms)
        .filter((v): v is number => v !== null)
        .sort((a, b) => a - b);

      const totalTimes = (baselineData as any[])
        .map((d) => d.total_ms)
        .filter((v): v is number => v !== null)
        .sort((a, b) => a - b);

      const getP95 = (times: number[]): number => {
        if (times.length === 0) return 0;
        const idx = Math.ceil(times.length * 0.95) - 1;
        return times[Math.max(0, idx)] || 0;
      };

      const getMean = (times: number[]): number => {
        if (times.length === 0) return 0;
        return Math.round(times.reduce((a, b) => a + b, 0) / times.length);
      };

      console.log("   Baseline Report (last 100 confirmed transactions):\n");

      console.log("   SIGNING PHASE");
      console.log(`   Samples: ${signingTimes.length} | Mean: ${getMean(signingTimes)}ms | P95: ${getP95(signingTimes)}ms`);
      console.log(`   Target: <500ms\n`);

      console.log("   RELAY PHASE");
      console.log(`   Samples: ${relayTimes.length} | Mean: ${getMean(relayTimes)}ms | P95: ${getP95(relayTimes)}ms`);
      console.log(`   Target: <2000ms\n`);

      console.log("   POLLING PHASE");
      console.log(`   Samples: ${pollingTimes.length} | Mean: ${getMean(pollingTimes)}ms | P95: ${getP95(pollingTimes)}ms`);
      console.log(`   Target: <5000ms\n`);

      console.log("   END-TO-END");
      console.log(`   Samples: ${totalTimes.length} | Mean: ${getMean(totalTimes)}ms | P95: ${getP95(totalTimes)}ms`);
      console.log(`   Target: <10000ms\n`);
    }

    console.log("===========================");
    console.log("Test Simulation Complete");
    console.log("===========================\n");
    console.log("Status: All metrics successfully stored in Supabase\n");

  } catch (error) {
    console.error("Fatal error:", error);
    process.exit(1);
  }
}

runSimulation();
