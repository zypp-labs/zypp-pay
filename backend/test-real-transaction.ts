/**
 * REAL Transaction Test - Actual Cryptographic Signing
 * Uses real keypairs to sign transactions
 * Submits to relayer with proper auth
 */

import { Keypair } from "@solana/web3.js";
import { createClient } from "@supabase/supabase-js";
import nacl from "tweetnacl";
import * as fs from "fs";
import * as path from "path";
import { fileURLToPath } from "url";
import { Buffer } from "buffer";
import { createHash } from "crypto";
import crypto from "crypto";
import {
  Connection,
  PublicKey,
  Transaction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import {
  getAssociatedTokenAddress,
  createApproveInstruction,
} from "@solana/spl-token";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load env
const envPath = path.join(__dirname, "../.env.local");
const envContent = fs.readFileSync(envPath, "utf-8");
const envVars: Record<string, string> = {};

envContent.split("\n").forEach((line) => {
  const eqIndex = line.indexOf("=");
  if (eqIndex > 0) {
    const key = line.substring(0, eqIndex).trim();
    const value = line.substring(eqIndex + 1).trim();
    if (key && value) {
      envVars[key] = value;
    }
  }
});

// Load keypairs
const keypairPath = path.join(__dirname, "../test-keypairs.json");
const keypairData = JSON.parse(fs.readFileSync(keypairPath, "utf-8"));

const SUPABASE_URL = envVars.EXPO_PUBLIC_SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = envVars.SUPABASE_SERVICE_ROLE_KEY;
const RELAYER_URL = envVars.EXPO_PUBLIC_RELAYER_URL || "http://localhost:4000";
const RELAYER_API_KEY = envVars.EXPO_PUBLIC_RELAYER_API_KEY;

if (!RELAYER_API_KEY) {
  console.error("RELAYER_API_KEY not found");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

interface TestTransaction {
  txId: string;
  sender: string;
  receiver: string;
  signingMs: number;
  relayMs: number;
  pollingMs: number;
  totalMs: number;
  status: string;
  txHash?: string;
}

function computeIntentId(
  sender: string,
  receiver: string,
  amount: number,
  fee: number,
  total: number,
  nonce: string,
  timestamp: number,
): string {
  const canonicalBody = JSON.stringify({
    s: sender,
    r: receiver,
    a: amount,
    f: fee,
    t: total,
    n: nonce,
    ts: timestamp,
  });
  return createHash("sha256").update(canonicalBody).digest("hex");
}

function computeMessageToSign(intentId: string): Buffer {
  const intentDomain = "zypp-pay:v1:intent";
  const digest = createHash("sha256")
    .update(`${intentDomain}:${intentId}`)
    .digest();
  return Buffer.from(digest);
}

async function getTestUsers() {
  console.log("1. Fetching test users...");

  const { data: users } = await supabase
    .from("users")
    .select("id, username, zypp_id")
    .in("username", ["testuser1", "testuser2"]);

  if (!users || users.length !== 2) {
    throw new Error("Test users not found");
  }

  return users;
}

function signTransaction(txId: string, senderSecretKey: Uint8Array): string {
  // Create domain-separated message to sign (matching relayer verification)
  const message = computeMessageToSign(txId);

  // Sign with keypair
  const signature = nacl.sign.detached(message, senderSecretKey);

  return Buffer.from(signature).toString("base64");
}

async function simulateTransaction(
  sender: any,
  receiver: any,
  senderKeyPair: any,
  txIndex: number,
) {
  const startTime = Date.now();
  // Intent amounts are human USDC (same as createTransaction in transaction.ts).
  // The relayer converts to micro-USDC via amount * 1_000_000 in broadcast.ts.
  const amount = 0.5;
  const fee = 0.01;
  const total = amount + fee;
  // Use production nonce format: timestamp-randomHex
  const timestamp = Date.now();
  const randomBytes = crypto.getRandomValues(new Uint8Array(8));
  const randomHex = Array.from(randomBytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const nonce = `${timestamp}-${randomHex}`;

  // Compute canonical ID
  const txId = computeIntentId(
    sender.id,
    receiver.id,
    amount,
    fee,
    total,
    nonce,
    timestamp,
  );

  const tx: TestTransaction = {
    txId,
    sender: sender.username,
    receiver: receiver.username,
    signingMs: 0,
    relayMs: 0,
    pollingMs: 0,
    totalMs: 0,
    status: "PENDING",
  };

  try {
    console.log(`\n[TX ${txIndex}] Starting real transaction...`);

    // ACTUAL SIGNING
    console.log(`[TX ${txIndex}] Signing with real keypair...`);
    const signingStart = Date.now();

    const secretKeyUint8 = new Uint8Array(senderKeyPair.secretKey);
    const signature = signTransaction(txId, secretKeyUint8);

    tx.signingMs = Date.now() - signingStart;
    console.log(`[TX ${txIndex}] Signed in ${tx.signingMs}ms`);

    // BUILD INTENT
    const intentPayload = {
      intent: {
        id: txId,
        sender: sender.id,
        receiver: receiver.id,
        amount: amount,
        fee: fee,
        total: total,
        nonce: nonce,
        timestamp: timestamp,
        signature: signature,
        metadata: {
          v: 1,
          app: "zypp-pay",
          network: "devnet",
          chain: "solana",
          hw: "ts-node",
        },
      },
    };

    const payloadBase64 = Buffer.from(JSON.stringify(intentPayload)).toString(
      "base64",
    );

    // SUBMIT TO RELAYER
    console.log(`[TX ${txIndex}] Submitting to relayer...`);
    const relayStart = Date.now();

    const relayResponse = await fetch(`${RELAYER_URL}/v1/intents`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-relayer-api-key": RELAYER_API_KEY,
      },
      body: JSON.stringify({ payload: payloadBase64 }),
    });

    if (!relayResponse.ok) {
      const errorText = await relayResponse.text();
      throw new Error(
        `Relayer ${relayResponse.status}: ${errorText.substring(0, 150)}`,
      );
    }

    const relayData = (await relayResponse.json()) as any;
    const jobId = relayData.jobId;

    if (!jobId) {
      throw new Error("Relayer response missing jobId");
    }

    tx.relayMs = Date.now() - relayStart;
    console.log(
      `[TX ${txIndex}] Relayer accepted (${tx.relayMs}ms), job: ${jobId}`,
    );

    // Poll relayer API until on-chain confirmation (same as scripts/bench.ts)
    console.log(`[TX ${txIndex}] Polling for confirmation...`);
    const pollingStart = Date.now();
    const POLLING_TIMEOUT = 120_000; // devnet can be slow
    const POLLING_INTERVAL = 1000;

    let jobConfirmed = false;

    while (Date.now() - pollingStart < POLLING_TIMEOUT) {
      const statusRes = await fetch(`${RELAYER_URL}/v1/transactions/${jobId}`, {
        headers: { "x-relayer-api-key": RELAYER_API_KEY },
      });

      if (!statusRes.ok) {
        const errText = await statusRes.text();
        console.log(
          `[TX ${txIndex}] Status poll HTTP ${statusRes.status}: ${errText.substring(0, 80)}`,
        );
      } else {
        const jobData = (await statusRes.json()) as {
          status: string;
          txSignature?: string;
          lastError?: string;
        };

        console.log(`[TX ${txIndex}] Job status: ${jobData.status}`);

        if (jobData.status === "confirmed") {
          jobConfirmed = true;
          tx.txHash = jobData.txSignature;
          break;
        }
        if (jobData.status === "failed") {
          throw new Error(`Job failed: ${jobData.lastError || "unknown error"}`);
        }
      }

      await new Promise((resolve) => setTimeout(resolve, POLLING_INTERVAL));
    }

    tx.pollingMs = Date.now() - pollingStart;

    if (!jobConfirmed) {
      throw new Error(`Job not confirmed within ${POLLING_TIMEOUT}ms`);
    }

    tx.totalMs = Date.now() - startTime;
    tx.status = "CONFIRMED";

    console.log(`[TX ${txIndex}] CONFIRMED in ${tx.totalMs}ms`);
    console.log(`  - Signing: ${tx.signingMs}ms`);
    console.log(`  - Relay: ${tx.relayMs}ms`);
    console.log(`  - Polling: ${tx.pollingMs}ms`);
    console.log(`  - Tx Hash: ${tx.txHash}`);
    if (tx.txHash) {
      console.log(
        `  - Solscan (devnet): https://solscan.io/tx/${tx.txHash}?cluster=devnet`,
      );
    }

    return tx;
  } catch (error) {
    tx.status = "FAILED";
    tx.totalMs = Date.now() - startTime;
    console.error(
      `[TX ${txIndex}] FAILED: ${error instanceof Error ? error.message : String(error)}`,
    );
    return tx;
  }
}

async function uploadMetrics(transactions: TestTransaction[]) {
  console.log("\n2. Uploading metrics to Supabase...");

  const metricsData = transactions.map((tx) => ({
    transaction_id: tx.txId,
    signing_ms: tx.signingMs,
    relay_ms: tx.relayMs,
    polling_ms: tx.pollingMs,
    total_ms: tx.totalMs,
    status: tx.status,
    retry_count: 0,
    device_info: "real-signing-test",
    network_type: "WiFi",
  }));

  const { error } = await supabase
    .from("transaction_metrics")
    .insert(metricsData);

  if (error) {
    console.error(`ERROR: ${error.message}`);
    throw error;
  }

  console.log(`Uploaded ${metricsData.length} metrics`);
}

async function main() {
  console.log(
    "\n========================================\nREAL TRANSACTION TEST\n========================================",
  );

  try {
    const users = await getTestUsers();
    const sender = users.find((u) => u.username === "testuser1")!;
    const receiver = users.find((u) => u.username === "testuser2")!;

    console.log(`Sender: ${sender.username}`);
    console.log(`Receiver: ${receiver.username}`);

    const senderKeyPair = keypairData.testuser1;
    const receiverKeyPair = keypairData.testuser2;

    // Step 1: Ensure both users have delegated USDC authority to hotWallet
    console.log("\n1. Setting up USDC delegation (one-time)...");
    const connection = new Connection(
      envVars.EXPO_PUBLIC_SOLANA_RPC_URL ||
        "https://solana-devnet.g.alchemy.com/v2/Z3pPaBT-tVLxpyybB9n9S",
      "confirmed",
    );

    const USDC_MINT = new PublicKey(
      envVars.EXPO_PUBLIC_USDC_MINT_ADDRESS ||
        "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU",
    );
    const HOT_WALLET = new PublicKey(
      envVars.EXPO_PUBLIC_HOT_WALLET ||
        "ByfuXzkiUdo7S4MQfJWV2fJoLS2HFhfM73shu4WYEHvj",
    );

    for (const [username, keypair] of Object.entries(keypairData)) {
      const userKeypair = Keypair.fromSecretKey(
        new Uint8Array((keypair as any).secretKey),
      );
      const userAta = await getAssociatedTokenAddress(
        USDC_MINT,
        userKeypair.publicKey,
      );

      // Check current allowance
      try {
        const tokenAccount = await connection.getParsedTokenAccountsByOwner(
          userKeypair.publicKey,
          { mint: USDC_MINT },
        );
        if (tokenAccount.value.length > 0) {
          const delegate =
            tokenAccount.value[0].account.data.parsed.info.delegate;
          const allowance =
            tokenAccount.value[0].account.data.parsed.info.delegatedAmount
              ?.amount;
          if (delegate && allowance && BigInt(allowance) > 0n) {
            console.log(`  ✓ ${username} already delegated`);
            continue;
          }
        }
      } catch (e) {
        // Continue to approve
      }

      console.log(`  → Approving ${username} for 1000 USDC...`);
      const instruction = createApproveInstruction(
        userAta,
        HOT_WALLET,
        userKeypair.publicKey,
        1000n * 1_000_000n, // 1000 USDC
      );

      const tx = new Transaction().add(instruction);
      tx.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;
      tx.feePayer = userKeypair.publicKey;
      tx.sign(userKeypair);
      
      const sig = await connection.sendRawTransaction(tx.serialize());
      console.log(`    Sent: ${sig.substring(0, 20)}...`);
      
      // Wait a bit for confirmation
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }

    const NUM_TRANSACTIONS = 5;
    const transactions: TestTransaction[] = [];

    console.log(`\nRunning ${NUM_TRANSACTIONS} transactions...\n`);

    for (let i = 1; i <= NUM_TRANSACTIONS; i++) {
      const tx = await simulateTransaction(sender, receiver, senderKeyPair, i);
      transactions.push(tx);

      if (i < NUM_TRANSACTIONS) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
    }

    const confirmed = transactions.filter((t) => t.status === "CONFIRMED");
    console.log(`\n${confirmed.length}/${NUM_TRANSACTIONS} confirmed`);

    if (confirmed.length > 0) {
      await uploadMetrics(confirmed);
    }

    console.log("\n========================================\n");
  } catch (error) {
    console.error("Fatal error:", error);
    process.exit(1);
  }
}

main();
