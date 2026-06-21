/**
 * Create Test Users WITH STORED KEYPAIRS
 * We need to persist keypairs to use them in the test simulation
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

async function main() {
  console.log("\nFetching BTUser1 and BTUser2 from Supabase...");

  const { data: users } = await supabase
    .from("users")
    .select("id, username")
    .in("username", ["btuser1", "btuser2"]);

  if (!users || users.length !== 2) {
    console.error("Users not found!");
    process.exit(1);
  }

  // For now, we'll retrieve the keypairs from a JSON file 
  // (they should have been saved when users were created)
  const keypairFile = path.join(__dirname, "../test-keypairs.json");
  
  if (!fs.existsSync(keypairFile)) {
    console.log("\ntest-keypairs.json not found. Creating new keypairs and saving...");
    
    const btuser1Kp = Keypair.generate();
    const btuser2Kp = Keypair.generate();
    
    const keypairs = {
      btuser1: {
        publicKey: btuser1Kp.publicKey.toBase58(),
        secretKey: Array.from(btuser1Kp.secretKey),
      },
      btuser2: {
        publicKey: btuser2Kp.publicKey.toBase58(),
        secretKey: Array.from(btuser2Kp.secretKey),
      },
    };
    
    fs.writeFileSync(keypairFile, JSON.stringify(keypairs, null, 2));
    console.log(`Saved to ${keypairFile}`);
  }
  
  const keypairs = JSON.parse(fs.readFileSync(keypairFile, "utf-8"));
  
  console.log("\nTest Users & Keypairs:");
  console.log(`BTUser1: ${users[0].id}`);
  console.log(`BTUser2: ${users[1].id}`);
  console.log("\nKeypairs saved in test-keypairs.json - ready for signing!");
}

main();
