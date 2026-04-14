# Zypp Pay - Project Deliverables & Architecture

## 0. Core Philosophy

- **Offline-first**: Optimistic offline payments with asynchronous on-chain settlement.
- **Local Truth**: Device-level validation before network propagation.
- **QR-based Exchange**: Universal QR-to-QR flow for intent sharing.
- **Gasless Experience**: Users pay fees in USDC; the Relayer handles SOL gas costs.
- **Two-Stage Confirmation**:
  - **Stage 1 (Local)**: Immediate UX; receiver validates and stores intent locally.
  - **Stage 2 (Network)**: Final truth; relayer submits to Solana for `CONFIRMED` status.

**One Line Summary**: “Offline-first, gasless USDC payments on Solana via QR-based intent exchange.”

---

## 1. System Architecture (The 4 Layers)

### I. Intent Layer (Creation & Signing)

- **Compact Payloads**: Uses `CompactTransaction` to minimize QR density.
- **Deterministic IDs**: Transaction ID is a SHA-256 hash of the intent body.
- **Ed25519 Signatures**: Intents are signed locally using `tweetnacl` (Private keys stay in `SecureStore`).
- **Distributed Nonces**: Uses `timestamp-random` nonces for collision resistance without global state.

### II. Local State Layer (SQLite)

- **Primary Truth**: `expo-sqlite` acts as the source of truth for the mobile app.
- **Balance Management**:
  - `confirmed_balance`: Verified on-chain USDC.
  - `locked_usdc`: Outgoing funds from signed intents not yet confirmed.
  - `pending_usdc`: Incoming funds from scanned intents not yet confirmed.
- **Sync Queue**: Tracks items (Transactions, User Profiles) needing remote propagation.

### III. Validation Layer (Anti-Fraud)

- **Receiver-Side Checks**:
  - Signature verification (is the sender who they say they are?).
  - Integrity check (does the ID match the body?).
  - Nonce deduplication (prevent replay attacks).
- **Witnessing**: Receivers append their own signature to intents to prove propagation.

### IV. Relay Layer (Settlement)

- **Sync Engine**: Monitors connectivity and pushes queue items to the Relayer.
- **Gasless Execution**: Relayer reconstructs the transaction, injects a blockhash, pays gas, and submits to Solana.
- **Job Tracking**: Relayer returns a `jobId` for status polling (Queued → Relayed → Confirmed).

---

## 2. Tech Stack

### Mobile App (zypp-pay)

- **Framework**: Expo / React Native (NativeWind).
- **Database**: `expo-sqlite` (Local) / Supabase (Remote backup).
- **Crypto**: `tweetnacl`, `expo-crypto`, `@solana/web3.js`.
- **Storage**: `expo-secure-store` for private keys and PINs.

### Relayer (zypp-relayer)

- **Framework**: Fastify (API) / BullMQ (Queue).
- **Database**: PostgreSQL (Job tracking).
- **Blockchain**: `@solana/web3.js` with multi-RPC failover.

---

## 3. Data Models

### Transaction Intent

```json
{
  "id": "hash",
  "sender": "pubkey",
  "receiver": "pubkey",
  "amount": number,
  "fee": 0.01,
  "total": number,
  "nonce": "timestamp-random",
  "timestamp": number,
  "signature": "base64",
  "status": "CREATED | LOCKED | SHARED | PENDING_RECEIVED | RELAYED | CONFIRMED | FAILED",
  "metadata": {
    "witness": { "pubkey": "...", "sig": "..." }
  }
}
```

---

## 4. Security & Compliance

- **Biometric Locking**: Authorization required for signing transactions or initializing USDC accounts.
- **Optimistic Locking**: Funds are deducted from "Available" balance immediately upon signing to prevent double-spending.
- **Conflict Resolution**: "First valid nonce to hit the Relayer/Chain wins."

---

## 5. Current Implementation Status

- [x] **Offline Intent Creation**: Signed SHA-256 hashes.
- [x] **QR Exchange Protocol**: Compact encoding/decoding.
- [x] **Receiver Validation**: Signature and nonce checks.
- [x] **Local State Engine**: SQLite balance locking.
- [x] **Sync Engine**: Background queue processing.
- [x] **Relayer Infrastructure**: Transaction reconstruction and gasless submission.
- [x] **USDC Delegation**: One-time onboarding step to delegate spend authority to relayer.
- [x] **PIN Fallback**: Enhanced authentication with PIN fallback for biometrics.
- [x] **Status Polling**: Transaction status tracking from RELAYED to CONFIRMED.
- [x] **Fund Recovery**: Automatic unlock of failed transaction funds.
- [x] **API Standardization**: Versioned `/v1/` endpoints for app-relayer communication.
- [ ] **On-Chain Validation Program**: (Future) Custom Solana program for Ed25519 signature verification.
- [ ] **Offline Indicator**: UI indicator for network connectivity status.
