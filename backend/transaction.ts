import { Keypair, PublicKey } from "@solana/web3.js";
import * as Crypto from "expo-crypto";
import { getDB } from "../db/local/schema";
import {
  Transaction,
  TransactionStatus,
  CompactTransaction,
} from "../types/transaction";
import { getAuthorizedSecretKey, getUserProfile, getLocalState } from "./user";
import nacl from "tweetnacl";
import { Buffer } from "buffer";
import { SyncStatus, SyncEntityType } from "../types/sync";
import {
  buildIntentMetadata,
  getTransferCanonicalPayload,
  signableMessageForIntentId,
} from "./intent-security";
import {
  performanceTracker,
  PerformanceCheckpoint,
} from "../utils/performance";

/**
 * PRODUCTION-READY Nonce Engine
 * Generates a collision-resistant nonce for distributed offline transactions.
 */
export const generateNonce = async (): Promise<string> => {
  const timestamp = Date.now();
  const randomBytes = await Crypto.getRandomBytesAsync(8);
  const randomHex = Array.from(randomBytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `${timestamp}-${randomHex}`;
};

/**
 * PRODUCTION-READY Hashing
 * Hashes a transaction intent using SHA-256 for deterministic identification.
 */
export const hashTransaction = async (
  tx: Partial<Transaction>,
): Promise<string> => {
  const body = getTransferCanonicalPayload(tx);

  // Stable SHA-256 hash for intent identification
  const hash = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    body,
  );
  return hash;
};

/**
 * Compact representation for QR protocol.
 */
export const compactTransaction = (tx: Transaction): CompactTransaction => {
  return {
    s: tx.sender,
    r: tx.receiver,
    a: tx.amount,
    f: tx.fee,
    t: tx.total,
    n: tx.nonce,
    ts: tx.timestamp,
    sig: tx.signature,
    m: tx.metadata,
  };
};

/**
 * Restoration from QR data.
 */
export const decompactTransaction = async (
  compact: CompactTransaction,
): Promise<Transaction> => {
  const tx: Partial<Transaction> = {
    sender: compact.s,
    receiver: compact.r,
    amount: compact.a,
    fee: compact.f,
    total: compact.t,
    nonce: compact.n,
    timestamp: compact.ts,
  };

  const id = await hashTransaction(tx);

  return {
    ...(tx as Transaction),
    id,
    signature: compact.sig,
    status: TransactionStatus.CREATED,
    metadata: compact.m,
  };
};

/**
 * PRODUCTION-READY Intent Creation (Sender side)
 */
export const createTransaction = async (
  receiverId: string,
  amount: number,
  receiverZyppId?: string,
): Promise<Transaction> => {
  const user = await getUserProfile();
  if (!user) throw new Error("User not found");

  const fee = Number(process.env.EXPO_PUBLIC_FEE_AMOUNT || "0.01");
  const total = amount + fee;
  const nonce = await generateNonce();
  const timestamp = Date.now();

  // Pull hot wallet from env
  const hotWallet = process.env.EXPO_PUBLIC_HOT_WALLET;
  if (!hotWallet)
    throw new Error(
      "EXPO_PUBLIC_HOT_WALLET is required for secure intent metadata",
    );

  const tx: Partial<Transaction> = {
    sender: user.id,
    receiver: receiverId,
    amount,
    fee,
    total,
    nonce,
    timestamp,
    status: TransactionStatus.CREATED,
    direction: "sent",
    metadata: {
      ...buildIntentMetadata(hotWallet),
      senderZyppId: user.zyppId,
      ...(receiverZyppId ? { receiverZyppId } : {}),
    },
  };

  tx.id = await hashTransaction(tx);
  return tx as Transaction;
};

/**
 * PRODUCTION-READY Signing & Locking
 * Triggers biometric/PIN auth, signs, and optimistically locks funds.
 * Includes performance instrumentation at key checkpoints.
 */
export const signAndLockTransaction = async (
  tx: Transaction,
  pin?: string,
): Promise<Transaction> => {
  // Start performance tracking
  performanceTracker.startTransaction(tx.id);
  performanceTracker.recordCheckpoint(
    tx.id,
    PerformanceCheckpoint.SIGN_START,
    "User confirmed payment",
  );

  try {
    const secretKey = await getAuthorizedSecretKey(
      "Authorize to sign your payment",
      pin,
    );
    performanceTracker.recordCheckpoint(
      tx.id,
      PerformanceCheckpoint.SIGN_NONCE_GENERATED,
      "Authorized",
    );

    const keypair = Keypair.fromSecretKey(secretKey);

    performanceTracker.recordCheckpoint(
      tx.id,
      PerformanceCheckpoint.SIGN_HASH_COMPUTED,
      "Keypair derived",
    );

    // Sign domain-separated intent message to prevent cross-protocol replay
    const message = await signableMessageForIntentId(tx.id);
    const signature = nacl.sign.detached(message, keypair.secretKey);

    performanceTracker.recordCheckpoint(
      tx.id,
      PerformanceCheckpoint.SIGN_SIGNATURE_CREATED,
      "Signature created",
    );

    const signedTx: Transaction = {
      ...tx,
      signature: Buffer.from(signature).toString("base64"),
      status: TransactionStatus.LOCKED,
    };

    const db = await getDB();

    // 1. ATOMIC Lock Check & Update
    await db.withTransactionAsync(async () => {
      const user = await db.getFirstAsync<any>(
        `SELECT usdc_balance, locked_usdc FROM users WHERE id = ?`,
        [signedTx.sender],
      );
      if (!user || user.usdc_balance - user.locked_usdc < signedTx.total) {
        throw new Error("Insufficient balance to lock funds");
      }

      await db.runAsync(
        `UPDATE users SET locked_usdc = locked_usdc + ? WHERE id = ?`,
        [signedTx.total, signedTx.sender],
      );

      // 2. Persist transaction
      await saveTransaction(signedTx);
    });

    performanceTracker.recordCheckpoint(
      tx.id,
      PerformanceCheckpoint.SIGN_COMPLETE,
      "Funds locked in DB",
    );

    return signedTx;
  } catch (error) {
    performanceTracker.recordCheckpoint(
      tx.id,
      PerformanceCheckpoint.SIGN_COMPLETE,
      `Error: ${error instanceof Error ? error.message : "Unknown"}`,
    );
    throw error;
  }
};

/**
 * Persistence Helper
 */
export const saveTransaction = async (tx: Transaction): Promise<void> => {
  const db = await getDB();
  await db.runAsync(
    `INSERT OR REPLACE INTO transactions (id, sender, receiver, amount, fee, total, nonce, timestamp, signature, status, direction, tx_hash, relayer_job_id, metadata) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      tx.id,
      tx.sender,
      tx.receiver,
      tx.amount,
      tx.fee,
      tx.total,
      tx.nonce,
      tx.timestamp,
      tx.signature,
      tx.status,
      tx.direction || null,
      tx.txHash || null,
      tx.relayerJobId || null,
      tx.metadata ? JSON.stringify(tx.metadata) : null,
    ],
  );
};

/**
 * Lifecycle Helper
 */
export const markAsShared = async (txId: string): Promise<void> => {
  const db = await getDB();
  await db.runAsync(`UPDATE transactions SET status = ? WHERE id = ?`, [
    TransactionStatus.SHARED,
    txId,
  ]);
  // Queue for relay now that the receiver has the QR
  await queueForRelay(txId);
};

/**
 * PRODUCTION-READY Validation (Receiver Side)
 * The "Anti-Replay Wall"
 */
export const verifyBeforeAccept = async (tx: Transaction): Promise<boolean> => {
  // 0. Receiver check — only the intended recipient can accept
  const user = await getUserProfile();
  if (!user) return false;
  if (tx.receiver !== user.id) return false;

  // 1. Integrity Check: Re-hash and compare ID
  const recomputedId = await hashTransaction(tx);
  if (recomputedId !== tx.id) return false;

  // 2. Cryptographic Signature Check
  try {
    const message = await signableMessageForIntentId(tx.id);
    const signature = Buffer.from(tx.signature, "base64");
    const publicKey = new PublicKey(tx.sender).toBytes();

    const isValid = nacl.sign.detached.verify(message, signature, publicKey);
    if (!isValid) return false;
  } catch {
    return false;
  }

  // 3. Nonce & Duplication Wall
  const db = await getDB();
  const isDuplicate = await dedupeTransaction(tx.id, tx.sender, tx.nonce);
  if (isDuplicate) return false;

  // 4. Protocol Invariants
  const expectedFee = Number(process.env.EXPO_PUBLIC_FEE_AMOUNT || "0.01");
  if (tx.fee !== expectedFee) return false;
  if (tx.metadata?.app !== "zypp-pay" || tx.metadata?.v !== 1) return false;

  return true;
};

/**
 * Deduplication Gate
 */
export const dedupeTransaction = async (
  txId: string,
  sender: string,
  nonce: string,
): Promise<boolean> => {
  const db = await getDB();
  const existing = await db.getFirstAsync<any>(
    `SELECT id FROM transactions WHERE (id = ? OR (sender = ? AND nonce = ?)) AND direction = 'received'`,
    [txId, sender, nonce],
  );
  return !!existing;
};

/**
 * PRODUCTION-READY Witnessing
 */
export const addWitnessSignature = async (
  tx: Transaction,
  pin?: string,
): Promise<Transaction> => {
  const secretKey = await getAuthorizedSecretKey(
    "Witnessing payment propagation",
    pin,
  );
  const keypair = Keypair.fromSecretKey(secretKey);

  const message = Buffer.from(tx.id, "hex");
  const witnessSig = nacl.sign.detached(message, keypair.secretKey);

  return {
    ...tx,
    metadata: {
      ...tx.metadata,
      witness: {
        pubkey: keypair.publicKey.toBase58(),
        sig: Buffer.from(witnessSig).toString("base64"),
        ts: Date.now(),
      },
    },
  };
};

/**
 * Receiver Acceptance
 */
export const acceptIncomingTransaction = async (
  tx: Transaction,
  pin?: string,
): Promise<void> => {
  const user = await getUserProfile();
  if (!user) throw new Error("User not found");

  // 1. Add Witness Proof
  const witnessedTx = await addWitnessSignature(tx, pin);

  // 2. For self-payments: the sent record already exists with this id.
  //    Save received under a derived local id so both appear in history.
  const db = await getDB();
  const existingSent = await db.getFirstAsync<any>(
    `SELECT direction FROM transactions WHERE id = ? AND direction = 'sent'`,
    [witnessedTx.id],
  );
  const localId = existingSent ? `${witnessedTx.id}_rx` : witnessedTx.id;

  const receivedTx: Transaction = {
    ...witnessedTx,
    id: localId,
    status: TransactionStatus.PENDING_RECEIVED,
    direction: "received",
  };

  await db.withTransactionAsync(async () => {
    // 3. Update local pending incoming
    await db.runAsync(
      `UPDATE users SET pending_usdc = pending_usdc + ? WHERE id = ?`,
      [receivedTx.amount, user.id],
    );

    // 4. Save locally (with localId)
    await saveTransaction(receivedTx);
  });

  // 5. Queue for relay — look up by localId but relay with the real tx id
  await queueForRelay(witnessedTx.id, localId);

  // 5. Local push notification
  try {
    const Notifications = await import("expo-notifications");
    const { status } = await Notifications.getPermissionsAsync();
    if (status === "granted") {
      const sender = tx.metadata?.senderZyppId ?? `${tx.sender.slice(0, 6)}...`;
      await Notifications.scheduleNotificationAsync({
        content: {
          title: "Payment Received",
          body: `+$${tx.amount.toFixed(2)} USDC from ${sender}`,
        },
        trigger: null,
      });
    }
  } catch {
    // Non-critical — don't fail the acceptance
  }
};

/**
 * Sync Queue Integration
 */
export const queueForRelay = async (txId: string, localId?: string): Promise<void> => {
  const db = await getDB();
  // localId differs from txId for self-payments (stored as `${txId}_rx`)
  const tx = await db.getFirstAsync<any>(
    `SELECT * FROM transactions WHERE id = ?`,
    [localId ?? txId],
  );
  if (!tx) return;

  await db.runAsync(
    `INSERT OR REPLACE INTO sync_queue (id, type, status, retry_count, priority, data) VALUES (?, ?, ?, ?, ?, ?)`,
    [
      txId, // always the real tx id for relay
      SyncEntityType.TRANSACTION,
      SyncStatus.PENDING,
      0,
      1, // High priority
      JSON.stringify({ ...tx, id: txId }), // ensure relay sees real id
    ],
  );

  // Process immediately — don't wait for app restart or network toggle
  const { syncEngine } = await import("./sync-engine");
  syncEngine.processQueue().catch(console.error);
};

/**
 * PRODUCTION-READY Relay Preparation
 * Bridges Intent Bundle to Relayer Format
 */
export const prepareForRelay = async (tx: Transaction): Promise<string> => {
  const payload = {
    intent: tx,
    // Relayer will add blockhash and sponsor sig
  };
  return Buffer.from(JSON.stringify(payload)).toString("base64");
};

/**
 * Conflict Resolution (Double-Spend)
 */
export const resolveConflict = async (txId: string): Promise<void> => {
  const db = await getDB();
  await db.runAsync(`UPDATE transactions SET status = ? WHERE id = ?`, [
    TransactionStatus.FAILED,
    txId,
  ]);
  await unlockFundsOnFailure(txId);
};

/**
 * Fund Recovery logic
 */
export const unlockFundsOnFailure = async (txId: string): Promise<void> => {
  const db = await getDB();
  const tx = await db.getFirstAsync<any>(
    `SELECT total, sender, direction FROM transactions WHERE id = ?`,
    [txId],
  );
  if (!tx || tx.direction !== "sent") return;

  await db.runAsync(
    `UPDATE users SET locked_usdc = MAX(0, locked_usdc - ?) WHERE id = ?`,
    [tx.total, tx.sender],
  );
};

/**
 * Status Tracking
 */
export const checkTransactionStatus = async (
  txId: string,
): Promise<TransactionStatus> => {
  const db = await getDB();
  const tx = await db.getFirstAsync<any>(
    `SELECT status FROM transactions WHERE id = ?`,
    [txId],
  );
  return tx ? (tx.status as TransactionStatus) : TransactionStatus.FAILED;
};

/**
 * 1-Tap Retry for Failed Transactions
 */
export const retryFailedTransaction = async (txId: string): Promise<void> => {
  const db = await getDB();
  const tx = await db.getFirstAsync<any>(
    `SELECT * FROM transactions WHERE id = ? AND status = ?`,
    [txId, TransactionStatus.FAILED],
  );
  if (!tx) throw new Error("Transaction not found or not in failed state");

  await db.withTransactionAsync(async () => {
    // If it was a sent transaction, we must re-lock the funds to ensure safety
    if (tx.direction === "sent") {
      const user = await db.getFirstAsync<any>(
        `SELECT confirmed_balance, locked_usdc FROM users WHERE id = ?`,
        [tx.sender],
      );
      if (!user || user.confirmed_balance - user.locked_usdc < tx.total) {
        throw new Error(
          "Insufficient balance to retry this transaction. Funds may have been spent.",
        );
      }
      await db.runAsync(
        `UPDATE users SET locked_usdc = locked_usdc + ? WHERE id = ?`,
        [tx.total, tx.sender],
      );
    }

    // Set the status back to LOCKED (if sent) or PENDING_RECEIVED (if received)
    const newStatus =
      tx.direction === "sent"
        ? TransactionStatus.LOCKED
        : TransactionStatus.PENDING_RECEIVED;

    await db.runAsync(
      `UPDATE transactions SET status = ?, relayer_job_id = NULL, tx_hash = NULL WHERE id = ?`,
      [newStatus, tx.id],
    );

    // Put it back in the sync queue to trigger the sync engine immediately when online
    await db.runAsync(
      `INSERT OR REPLACE INTO sync_queue (id, type, status, retry_count, priority, data) VALUES (?, ?, ?, ?, ?, ?)`,
      [
        tx.id,
        SyncEntityType.TRANSACTION,
        SyncStatus.PENDING,
        0,
        1, // High priority
        JSON.stringify({ ...tx, status: newStatus }),
      ],
    );
  });
};

/**
 * Data Access
 */
export const getLocalTransactions = async (
  limit: number = 20,
): Promise<Transaction[]> => {
  const db = await getDB();
  const rows = await db.getAllAsync<any>(
    `SELECT * FROM transactions ORDER BY timestamp DESC LIMIT ?`,
    [limit],
  );

  return rows.map((row) => ({
    id: row.id,
    sender: row.sender,
    receiver: row.receiver,
    amount: row.amount,
    fee: row.fee,
    total: row.total,
    nonce: row.nonce,
    timestamp: row.timestamp,
    signature: row.signature,
    status: row.status as TransactionStatus,
    direction: row.direction as "sent" | "received",
    txHash: row.tx_hash,
    metadata: row.metadata ? JSON.parse(row.metadata) : undefined,
  }));
};

export const getTransactionDetails = async (
  txId: string,
): Promise<Transaction | null> => {
  const db = await getDB();
  const row = await db.getFirstAsync<any>(
    `SELECT * FROM transactions WHERE id = ?`,
    [txId],
  );
  if (!row) return null;

  return {
    id: row.id,
    sender: row.sender,
    receiver: row.receiver,
    amount: row.amount,
    fee: row.fee,
    total: row.total,
    nonce: row.nonce,
    timestamp: row.timestamp,
    signature: row.signature,
    status: row.status as TransactionStatus,
    direction: row.direction as "sent" | "received",
    txHash: row.tx_hash,
    metadata: row.metadata ? JSON.parse(row.metadata) : undefined,
  };
};
