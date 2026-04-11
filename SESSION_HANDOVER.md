# Zypp Pay - Session Handover & Progress Report

## 0. Project Overview

Zypp Pay is a **Universal QR-based offline payment system** built on the Solana blockchain. It follows an **Offline-first** philosophy with a two-stage confirmation model: immediate local UX and eventual on-chain settlement.

- **Frontend**: Expo / React Native (NativeWind, Tailwind CSS)
- **Local DB**: `expo-sqlite`
- **Online DB**: Supabase (Postgres + Buckets for storage)
- **Relay Layer**: `zypp-relayer` (Fastify + BullMQ + Solana RPC)

---

## 1. Core Architecture

- **Optimistic Offline Payments**: Sender signs a transaction offline, receiver validates it locally, and it's marked as `PENDING_RECEIVED`.
- **Double QR Exchange**:
  1. Receiver shows "Who to pay" QR.
  2. Sender scans, signs, and shows "Proof of payment" QR.
- **Unified Sync Engine**: Syncs both `TRANSACTION` and `USER_PROFILE` entities. Handles offline username changes with a `CONFLICT` resolution state.
- **Security**: Private keys never leave the device (`SecureStore`). PINs are hashed locally.

---

## 2. Progress Checklist

### **Infrastructure & Setup**

- [x] Defined Core Philosophy & Deliverables in `deliverables.md`
- [x] Cloned and analyzed `zypp-relayer` service.
- [x] Connected Supabase for online storage and authentication.
- [x] Initialized local SQLite schema with `expo-sqlite`.

### **Data Models (types/)**

- [x] `transaction.ts`: `Transaction` and `CompactTransaction` (QR-optimized).
- [x] `user.ts`: `User` profile with balance locking fields.
- [x] `qr.ts`: Universal QR payloads and `zypp.pay/` URI scheme.
- [x] `sync.ts`: Unified sync queue types with `DIRTY`, `RELAYED`, and `CONFLICT` states.
- [x] `database.ts`: Shared schema for local/remote DBs.

### **Backend Logic (backend/)**

- [x] `user.ts`:
  - `createAccount`: Generates keypairs, hashes PIN, saves to SQLite/Supabase.
  - `isUsernameAvailable`: Real-time online check.
  - `syncUserToRemote`: Handles background profile sync and conflicts.
  - `verifyUserPin`: Secure local PIN validation.
  - `uploadProfilePicture`: Supabase Bucket integration.

---

## 3. Database Schema

### **Online (Supabase/Postgres)**

- `users`: `id` (PK), `username`, `zypp_id`, `last_nonce`, `confirmed_balance`, etc.
- `transactions`: `id` (PK), `sender`, `receiver`, `amount`, `signature`, `status`.
- `sync_queue`: Tracks background sync jobs for the Relayer.

### **Local (SQLite)**

- Matches the online schema but adds `sync_status` (`DIRTY`, `SUCCESS`, `CONFLICT`) to the `users` table to manage offline-first consistency.

---

## 4. Pending Tasks (Next Steps)

### **Backend**

1. **Transaction Functions**: Implement `createOfflineTransaction`, `validateReceivedTransaction`, and `relayTransactionToSolana`.
2. **Sync Engine Implementation**: Create the background worker that monitors network status and processes the `sync_queue`.

### **Frontend Integration**

1. **Onboarding Wiring**: Connect `app/(auth)/create-account.tsx` to `backend/user.ts`.
2. **Wallet View**: Fetch and display real balance and transaction history from SQLite.
3. **Receive Screen**: Generate dynamic QR codes using the `ReceivePayload` type.
4. **Send Screen**: Implement the "Scan to Pay" logic that parses the `TransactionPayload`.

### **State Management**

1. **Zustand Store**: Create `useUserStore` and `useTransactionStore` to act as a reactive cache for the SQLite data.

### **State Management (store/)**

- [x] `useUserStore.ts`: Zustand store for managing local user state, actions, and optimistic updates.
- [ ] `useTransactionStore.ts`: (Pending) Store for managing the local transaction list and history.

---

## 5. Important Files

- **Deliverables**: [deliverables.md](file:///Users/joshua/projects/zypp-labs/zypp-pay/deliverables.md)
- **Types**: [types/index.ts](file:///Users/joshua/projects/zypp-labs/zypp-pay/types/index.ts)
- **Local DB**: [db/local/schema.ts](file:///Users/joshua/projects/zypp-labs/zypp-pay/db/local/schema.ts)
- **User Backend**: [backend/user.ts](file:///Users/joshua/projects/zypp-labs/zypp-pay/backend/user.ts)
- **User Store**: [store/useUserStore.ts](file:///Users/joshua/projects/zypp-labs/zypp-pay/store/useUserStore.ts)
