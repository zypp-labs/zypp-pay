import { createClient } from "@supabase/supabase-js";
import * as fs from "fs";
import * as path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const envPath = path.join(__dirname, "../.env.local");
const envContent = fs.readFileSync(envPath, "utf-8");
const envVars: Record<string, string> = {};

envContent.split("\n").forEach((line) => {
  const [key, value] = line.split("=");
  if (key && value) {
    envVars[key.trim()] = value.trim();
  }
});

const supabase = createClient(
  envVars.EXPO_PUBLIC_SUPABASE_URL,
  envVars.SUPABASE_SERVICE_ROLE_KEY,
);

async function queryMetrics() {
  console.log("\n=== Metrics in Supabase ===\n");

  const { data, error } = await supabase
    .from("transaction_metrics")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) {
    console.error("ERROR:", error.message);
    process.exit(1);
  }

  if (!data || data.length === 0) {
    console.log("No metrics found");
    return;
  }

  console.log(`Total records: ${data.length}\n`);

  (data as any[]).forEach((m, i) => {
    console.log(`${i + 1}. ${m.transaction_id}`);
    console.log(
      `   Timing: Signing ${m.signing_ms}ms | Relay ${m.relay_ms}ms | Polling ${m.polling_ms}ms | Total ${m.total_ms}ms`,
    );
    console.log(`   Status: ${m.status} | Device: ${m.device_info}`);
    console.log(`   Created: ${m.created_at}\n`);
  });
}

queryMetrics();
