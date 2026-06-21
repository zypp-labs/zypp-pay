/**
 * Verify Test Users in Supabase
 */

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
  envVars.EXPO_PUBLIC_SUPABASE_KEY,
);

async function verifyUsers() {
  console.log("\n=== Verifying Test Users ===\n");

  const { data: users } = await supabase
    .from("users")
    .select("id, username, zypp_id, confirmed_balance, created_at")
    .in("username", ["btuser1", "btuser2"]);

  if (!users || users.length !== 2) {
    console.error("ERROR: Test users not found!");
    process.exit(1);
  }

  console.log("Test Users Found:\n");
  users.forEach((u) => {
    console.log(`Username: ${u.username}`);
    console.log(`Zypp ID: ${u.zypp_id}`);
    console.log(`Public Key: ${u.id}`);
    console.log(`Balance: ${u.confirmed_balance} SOL`);
    console.log(`Created: ${u.created_at}\n`);
  });

  console.log("=== Ready for Test Simulation ===\n");
}

verifyUsers();
