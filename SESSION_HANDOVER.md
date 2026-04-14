# Zypp Pay - Session Handover & Progress Report

## 0. Project Overview

Zypp Pay is an **Offline-first, gasless USDC payment system** on Solana. It uses a **two-stage confirmation** model: local validation for immediate UX and a relayer-based settlement for on-chain finality.

---

## 1. Core Architecture (The 4 Layers)

- **I. Intent Layer**: Signed SHA-256 intent hashes using `tweetnacl`. No network needed.
- **II. Local State Layer**: `expo-sqlite` tracks `locked`, `pending`, and `confirmed` USDC balances.
- **III. Validation Layer**: Receiver performs cryptographic signature and nonce checks before local acceptance.
- **IV. Relay Layer**: Sync Engine pushes intents to `zypp-relayer`, which executes gasless transactions on Solana.

---

## 2. Progress Checklist

### **Completed & Verified**

- [x] **Deliverables & Architecture**: Updated in `deliverables.md`.
- [x] **Local DB Schema**: SQLite migrations and tables for users, transactions, and sync queue.
- [x] **Intent Logic**: `hashTransaction`, `signAndLockTransaction`, `verifyBeforeAccept`.
- [x] **QR Exchange**: `CompactTransaction` encoding and QR scanner integration in `receive.tsx`.
- [x] **Relayer Infrastructure**: BullMQ worker for transaction reconstruction and submission.
- [x] **Sync Engine (Part 1)**: Basic queue processing for user profiles and transaction intents.

### **In-Progress / Current Task**

- [ ] **Auth Layer Enhancement**: Adding PIN fallback to `getAuthorizedSecretKey` when biometrics are disabled.
- [ ] **Feedback Loop**: Implementing job status polling in `SyncEngine` to transition transactions from `RELAYED` to `CONFIRMED`.
- [ ] **API Standardization**: Moving app from `/api/relay` to `/v1/intents` and `/v1/transactions/:jobId`.

---

## 3. Known Gaps & Critical Blockers

### **Critical (Blocker)**

- **On-Chain Authority**: The relayer builds standard USDC transfers, but the user only signed an _offline intent_. This requires a custom Solana program to verify the Ed25519 signature on-chain to move funds.

### **Functional Gaps**

- **Confirmation Loop**: The app currently marks transactions as `RELAYED` and stops. It needs a polling mechanism to check the relayer's job status and update to `CONFIRMED`.
- **Fund Recovery**: If the relayer fails to settle a transaction, the app must unlock the sender's `locked_usdc`.
- **Global Nonce Sync**: Relayer needs a way to track nonces beyond the local jobs table to prevent cross-device replay.

---

## 4. Next Steps for Current Turn

1. **Standardize Endpoints**: Update `SyncEngine` to use the relayer's `/v1/` REST API.
2. **Implement PIN Fallback**: Fix security gap in `getAuthorizedSecretKey`.
3. **Add Polling Logic**: Enable `SyncEngine` to follow jobs until confirmation.
