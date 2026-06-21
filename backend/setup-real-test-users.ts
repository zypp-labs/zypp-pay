/**
 * Setup Real Test Users with Actual Keypairs for Signing
 * This creates fresh users where we KNOW the private keys
 */

import { Keypair } from "@solana/web3.js";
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

async function setupTestUsers() {
  console.log("\n=== Setting Up Real Test Users ===\n");

  // Generate FRESH keypairs (we'll know the private keys)
  const btuser1Kp = Keypair.generate();
  const btuser2Kp = Keypair.generate();

  const user1 = {
    id: btuser1Kp.publicKey.toBase58(),
    username: "testuser1",
    zypp_id: "testuser1.zypp",
    profile_picture: null,
    last_nonce: 0,
    confirmed_balance: 10,
    locked_funds: 0,
    pending_incoming: 0,
    created_at: new Date().toISOString(),
    last_updated: new Date().toISOString(),
  };

  const user2 = {
    id: btuser2Kp.publicKey.toBase58(),
    username: "testuser2",
    zypp_id: "testuser2.zypp",
    profile_picture: null,
    last_nonce: 0,
    confirmed_balance: 10,
    locked_funds: 0,
    pending_incoming: 0,
    created_at: new Date().toISOString(),
    last_updated: new Date().toISOString(),
  };

  console.log("Upserting TestUser1 and TestUser2...");
  
  const { error: err1 } = await supabase
    .from("users")
    .upsert(user1, { onConflict: "id" });

  if (err1) {
    console.error("Error creating TestUser1:", err1.message);
    process.exit(1);
  }

  const { error: err2 } = await supabase
    .from("users")
    .upsert(user2, { onConflict: "id" });

  if (err2) {
    console.error("Error creating TestUser2:", err2.message);
    process.exit(1);
  }

  // Save keypairs to file for test simulation to use
  const keypairData = {
    testuser1: {
      username: "testuser1",
      zyppId: "testuser1.zypp",
      publicKey: btuser1Kp.publicKey.toBase58(),
      secretKey: Array.from(btuser1Kp.secretKey),
    },
    testuser2: {
      username: "testuser2",
      zyppId: "testuser2.zypp",
      publicKey: btuser2Kp.publicKey.toBase58(),
      secretKey: Array.from(btuser2Kp.secretKey),
    },
  };

  const keypairPath = path.join(__dirname, "../test-keypairs.json");
  fs.writeFileSync(keypairPath, JSON.stringify(keypairData, null, 2));

  console.log("\nTestUser1:");
  console.log(`  Public Key: ${user1.id}`);
  console.log(`  Balance: 10 SOL`);

  console.log("\nTestUser2:");
  console.log(`  Public Key: ${user2.id}`);
  console.log(`  Balance: 10 SOL`);

  console.log(`\nKeypairs saved to: ${keypairPath}`);
  console.log("Ready for REAL transaction signing!\n");
}

setupTestUsers();
