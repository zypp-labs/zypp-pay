/**
 * Create Test Users - BTUser1 and BTUser2
 * Generates real Solana keypairs and creates users in Supabase
 * No mocking - real data only
 */

import { Keypair } from "@solana/web3.js";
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

async function createTestUsers() {
  console.log("\n=== Creating Test Users (Real Keypairs) ===\n");

  try {
    // Generate real keypairs
    const user1Keypair = Keypair.generate();
    const user2Keypair = Keypair.generate();

    const user1Data = {
      id: user1Keypair.publicKey.toBase58(),
      username: "btuser1",
      zypp_id: "btuser1.zypp",
      profile_picture: null,
      last_nonce: 0,
      confirmed_balance: 1000,
      locked_funds: 0,
      pending_incoming: 0,
      created_at: new Date().toISOString(),
      last_updated: new Date().toISOString(),
    };

    const user2Data = {
      id: user2Keypair.publicKey.toBase58(),
      username: "btuser2",
      zypp_id: "btuser2.zypp",
      profile_picture: null,
      last_nonce: 0,
      confirmed_balance: 1000,
      locked_funds: 0,
      pending_incoming: 0,
      created_at: new Date().toISOString(),
      last_updated: new Date().toISOString(),
    };

    console.log("1. Generated Real Keypairs");
    console.log(`\n   BTUser1:`);
    console.log(`   - Public Key: ${user1Keypair.publicKey.toBase58()}`);
    console.log(
      `   - Secret Key (first 16 bytes): ${Array.from(user1Keypair.secretKey.slice(0, 16)).join(",")}`,
    );
    console.log(`\n   BTUser2:`);
    console.log(`   - Public Key: ${user2Keypair.publicKey.toBase58()}`);
    console.log(
      `   - Secret Key (first 16 bytes): ${Array.from(user2Keypair.secretKey.slice(0, 16)).join(",")}`,
    );

    // Upsert users to Supabase
    console.log("\n2. Upserting Users to Supabase...");

    const { error: error1 } = await supabase
      .from("users")
      .upsert(user1Data, { onConflict: "id" });

    if (error1) {
      console.error(`   ERROR inserting BTUser1: ${error1.message}`);
      throw error1;
    }
    console.log(`   ✓ BTUser1 inserted`);

    const { error: error2 } = await supabase
      .from("users")
      .upsert(user2Data, { onConflict: "id" });

    if (error2) {
      console.error(`   ERROR inserting BTUser2: ${error2.message}`);
      throw error2;
    }
    console.log(`   ✓ BTUser2 inserted`);

    // Verify users were created
    console.log("\n3. Verifying Users in Supabase...");
    const { data: users, error: selectError } = await supabase
      .from("users")
      .select("id, username, zypp_id, confirmed_balance, created_at")
      .in("username", ["btuser1", "btuser2"]);

    if (selectError) {
      console.error(`   ERROR selecting users: ${selectError.message}`);
      throw selectError;
    }

    console.log(`   Retrieved ${users?.length || 0} users`);
    users?.forEach((u) => {
      console.log(`   - ${u.username} (${u.zypp_id})`);
      console.log(`     ID: ${u.id}`);
      console.log(`     Balance: ${u.confirmed_balance} SOL`);
    });

    console.log("\n=== Test Users Created Successfully ===\n");

    // Save keypairs to file for reference
    const keyPairData = {
      btuser1: {
        username: "btuser1",
        zyppId: "btuser1.zypp",
        publicKey: user1Keypair.publicKey.toBase58(),
        secretKey: Array.from(user1Keypair.secretKey),
        createdAt: new Date().toISOString(),
      },
      btuser2: {
        username: "btuser2",
        zyppId: "btuser2.zypp",
        publicKey: user2Keypair.publicKey.toBase58(),
        secretKey: Array.from(user2Keypair.secretKey),
        createdAt: new Date().toISOString(),
      },
    };

    console.log("4. Keypair Reference (store securely):");
    console.log(JSON.stringify(keyPairData, null, 2));

    return { user1Data, user2Data, user1Keypair, user2Keypair };
  } catch (error) {
    console.error("Fatal error:", error);
    process.exit(1);
  }
}

createTestUsers();
