# Zypp Pay Backend System

## 0. Core Philosophy

- **Offline-first**: Optimistic offline payments with delayed on-chain settlement.
- **Local Truth**: Device-level validation before network propagation.
- **QR-based Exchange**: No BLE/NFC required; universal QR-to-QR flow.
- **Two-Stage Confirmation**:
  - **Stage 1 (Local)**: Immediate UX; receiver validates and stores transaction.
  - **Stage 2 (Network)**: Final truth; on-chain settlement on Solana.

**One Line Summary**: “QR-based offline payments with local confirmation and delayed on-chain settlement.”

### Core Flow (The Backbone)

1. **Receiver QR**: Receiver shows "Who to pay" (Address + Metadata).
2. **Sender Scan**: Sender scans receiver's QR.
3. **Input & Sign**: Sender enters amount, signs, and locks funds locally.
4. **Transaction QR**: Sender shows "Proof of payment" (Signed Transaction QR).
5. **Receiver Scan**: Receiver scans transaction QR, validates signature/format.
6. **Local Confirm**: Receiver marks as `PENDING_RECEIVED` (Immediate UX).
7. **Relay & Confirm**: Any device with internet relays to Solana RPC for final `CONFIRMED` status.

---

## 1. Tech Stack (Everything is a Function)

### App Layer (Frontend + Logic)

- **Framework**: Expo / React Native
- **Local Store**: `expo-sqlite` (primary "backend" on-device)
- **Crypto**: `tweetnacl` / `@solana/web3.js`
- **Relay Logic**: Built-in Solana submission function (no central backend required)

### Infrastructure Layer

- **Solana Network**: The final source of truth.
- **RPC Providers**: Alchemy, Helius, or any public RPC node.
- **No Hosted Middleware**: No downtime risk or cold starts.

---

## 2. Identity Layer

### Responsibilities

- Generate cryptographic identity
- Map username → public key
- Secure storage

### Logic

- Generate keypair (ed25519)
- Create Zypp ID:
  username + ".zypp"

### Storage

- private_key (secure)
- public_key
- username

### Validation

- username format
- uniqueness (only when online)

---

## 3. Transaction Model

### Schema

{
"id": "hash",
"sender": "pubkey",
"receiver": "pubkey",
"amount": number,
"recent_blockhash": "string (or placeholder)",
"nonce": number,
"timestamp": number,
"signature": "sig",
"witnesses": [],
"status": "PENDING | PROPAGATING | RELAYED | CONFIRMED | FAILED",
"metadata": {}
}

### Design Principles

- **Compact**: Minimal payload for QR-friendliness.
- **Verifiable**: Self-contained signature verification.
- **Serializable**: Easy to encode/decode for transport.

### Logic

- hash(tx_body)
- sign(hash, private_key)

---

## 4. Nonce Engine

### Purpose

Prevent double spend

### Logic

- nonce = last_nonce + 1

### Validation

- reject if nonce <= last_nonce

### Storage

- last_nonce
- pending_nonces

---

## 5. Transaction Lifecycle

CREATED (Sender) → LOCKED → SHARED (QR) → PENDING_RECEIVED (Receiver) → RELAYED (RPC) → CONFIRMED | FAILED

---

## 6. Local-First Engine (SQLite / Async Storage)

### Purpose

Acts as the primary "backend" on device.

### Tables

- **accounts**: `id`, `public_key`, `username`
- **transactions**: `id`, `sender`, `receiver`, `amount`, `nonce`, `status`, `timestamp`
- **witnesses**: `tx_id`, `witness_pubkey`, `signature`
- **sync_queue**: `tx_id`, `retry_count`, `last_attempt`

### State Machine

- `CREATED`: Transaction object generated on sender's device.
- `LOCKED`: Funds marked as unavailable locally to prevent offline double-spending.
- `PENDING_RECEIVED`: Receiver has scanned the QR and validated the transaction locally.
- `RELAYED`: Transaction submitted to Solana RPC by either sender or receiver.
- `CONFIRMED`: Finality achieved on the Solana blockchain.
- `FAILED`: On-chain failure or invalid signature detected by RPC.

---

## 7. QR Protocol

### Payload

{
"type": "receive",
"pubkey": "...",
"zypp_id": "...",
"metadata": {}
}

### Logic

- encode → QR
- scan → decode → validate

---

## 8. Transaction Creation Flow

1. scan QR / enter Zypp ID
2. resolve public key
3. input amount
4. create tx
5. sign
6. store locally
7. mark PENDING

---

## 9. Signature Verification

- recompute hash
- verify signature

Reject if:

- invalid
- malformed

---

## 10. Proof of Propagation (PoP)

### Witness

Each device:

- verifies tx
- signs tx_hash
- appends witness

{
"pubkey": "...",
"signature": "...",
"timestamp": ...
}

---

## 11. Propagation Logic

- exchange txs between devices
- verify + store
- append witness

### Deduplication

- ignore if hash exists

---

## 12. Propagation Score

### Inputs

- witness_count
- unique_devices
- time_spread

### Example

score =
(unique_witnesses \* 2) +
log(time_elapsed + 1)

---

## 13. Device Communication

### Channels

- QR
- Bluetooth LE
- WiFi Direct (optional)

### BLE Flow

- discover
- handshake
- exchange txs

---

## 14. Solana Relay Function (Built-in)

### Purpose

Bridge between local storage and the Solana blockchain, executing directly on-device when online.

### Trigger

- Network availability detected by the Sync Engine.

### Logic

- **Fetch**: Retrieve `PENDING` or `PROPAGATING` transactions from local storage.
- **Relay**: Call the built-in `sendTransaction` function using the local `@solana/web3.js` library.
- **Submit**: Directly to Solana RPC (no middleware).
- **Mark**: Set status to `RELAYED`.
- **Confirm**: Monitor for finality and update state to `CONFIRMED`.

---

## 15. Resilience Strategy

### No Central Server

- No single point of failure.
- No "downtime" or "cold starts".
- Any device with internet can relay its own or peer transactions.

### Redundancy

- Use multiple public/private RPC endpoints.
- Automatic fallback if one RPC provider is down.

---

## 16. Settlement

### Validate

- signature
- nonce
- balance

### Result

- CONFIRMED
- FAILED

---

## 17. Conflict Resolution

### Rule

- first valid nonce wins

### Others

- FAILED

---

## 18. Balance Engine

### Types

- **Confirmed Balance**: On-chain verified amount.
- **Locked Funds (Outgoing)**: Amount signed in offline transactions but not yet `CONFIRMED`.
- **Pending Incoming**: Transactions received locally but not yet `CONFIRMED`.

### Formula

- **Available to Spend** = `Confirmed` - `Locked Funds`
- **Total Portfolio** = `Confirmed` + `Pending Incoming`

---

## 19. Sync Engine (Network Awareness)

### Responsibilities

- **Network Detection**: Monitor for internet access.
- **Relay Execution**: Trigger the built-in `Solana Relay Function`.
- **Propagation**: Share transactions between peers (QR/BLE).
- **Auto-Retry**: Resubmit if RPC call fails.

### Sync Rules

- Server state is the source of truth for `CONFIRMED`.
- Resolve `FAILED` states based on server response.

---

## 20. Security Basics

### Protections

- **Optimistic Locking**: Immediate deduction of funds from sender's "Available" balance to prevent local double-spending.
- **Two-Stage Validation**: Receiver validates signature and structure before local acceptance.
- **Replay Protection**: Unique Transaction ID + Solana `recent_blockhash` or custom nonce logic.
- **Privacy**: Only public keys and minimal metadata exchanged via QR.

---

## 21. Merchant Acceptance

- **Optional**: BLE/NFC transport for seamless device-to-device transfers.
- **Proof-of-Propagation (PoP)**: Acceptance based on propagation score.
- **Multiple Relayers**: Support for decentralized relay endpoints.

---

## 22. Background Jobs

- retry relay
- sync
- cleanup

---

## 23. Error Handling

Cases:

- invalid signature
- insufficient balance
- nonce conflict
- relay failure

---

## 24. Observability

### Logs

- tx creation
- propagation
- relay

### Metrics

- success rate
- latency
- failures

---

## 25. Constraints

- must work offline
- local validation required
- eventual consistency

---

## 26. Non-Negotiables

- nonce system
- signature verification
- local storage
- relay retry
- conflict resolution
