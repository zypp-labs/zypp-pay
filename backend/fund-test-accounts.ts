/**
 * Fund Test Accounts on Devnet
 * Airdrops SOL to BTUser1 and BTUser2 from Solana devnet faucet
 */

import { Connection, PublicKey, clusterApiUrl } from "@solana/web3.js";
import { createClient } from "@supabase/supabase-js";
import * as fs from "fs";
import * as path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env.local
const envPath = path.join(__dirname, "../.env.local");
const envContent = fs.readFileSync(envPath, "utf-8");
const envVars: Record<string, string> = {};

envContent.split("\n").forEach((line) => {
  const [key, value] = line.split("=");
  if (key && value) {
    envVars[key.trim()] = value.trim();
  }
});

const SUPABASE_URL = envVars.EXPO_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY = envVars.EXPO_PUBLIC_SUPABASE_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error(
    "Error: EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_KEY required in .env.local",
  );
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
const connection = new Connection(clusterApiUrl("devnet"), "confirmed");

async function fundTestAccounts() {
  console.log("\n=== Funding Test Accounts on Devnet ===\n");

  try {
    // 1. Get test users from Supabase
    console.log("1. Fetching test users from Supabase...");
    const { data: users, error } = await supabase
      .from("users")
      .select("id, username, zypp_id")
      .in("username", ["btuser1", "btuser2"]);

    if (error) {
      console.error(`   ERROR: ${error.message}`);
      throw error;
    }

    if (!users || users.length !== 2) {
      console.error(`   ERROR: Expected 2 users, found ${users?.length || 0}`);
      throw new Error("Test users not found in database");
    }

    console.log(`   Found ${users.length} users:\n`);
    users.forEach((u) => {
      console.log(`   - ${u.username} (${u.zypp_id})`);
      console.log(`     Address: ${u.id}`);
    });

    // 2. Request airdrops
    console.log("\n2. Requesting airdrops from Devnet faucet...");
    const airdropPromises = users.map(async (user) => {
      try {
        const pubkey = new PublicKey(user.id);
        console.log(`\n   Airdropping 2 SOL to ${user.username}...`);

        const signature = await connection.requestAirdrop(pubkey, 2 * 1e9); // 2 SOL
        console.log(`   Signature: ${signature}`);

        // Wait for confirmation
        const latestBlockhash = await connection.getLatestBlockhash();
        await connection.confirmTransaction(
          { signature, ...latestBlockhash },
          "confirmed",
        );

        console.log(`   ✓ Confirmed`);
        return { username: user.username, success: true, signature };
      } catch (err) {
        console.error(
          `   ✗ Failed for ${user.username}: ${err instanceof Error ? err.message : String(err)}`,
        );
        return { username: user.username, success: false, error: err };
      }
    });

    const results = await Promise.all(airdropPromises);

    // 3. Verify balances
    console.log("\n3. Verifying balances on Devnet...");
    const balances = await Promise.all(
      users.map(async (user) => {
        const pubkey = new PublicKey(user.id);
        const balance = await connection.getBalance(pubkey);
        const solBalance = balance / 1e9;
        console.log(`   ${user.username}: ${solBalance} SOL`);
        return { username: user.username, balance: solBalance };
      }),
    );

    // 4. Summary
    console.log("\n=== Funding Complete ===\n");
    const allSuccess = results.every((r) => r.success);

    if (allSuccess) {
      console.log("Status: All accounts funded successfully\n");
      console.log("Test Account Summary:");
      balances.forEach((b) => {
        console.log(`  - ${b.username}: ${b.balance} SOL`);
      });
    } else {
      console.log("Status: Some accounts failed to fund");
      results.forEach((r) => {
        if (!r.success) {
          console.log(`  - ${r.username}: FAILED`);
        }
      });
    }

    console.log("\n");
  } catch (error) {
    console.error("Fatal error:", error);
    process.exit(1);
  }
}

fundTestAccounts();
