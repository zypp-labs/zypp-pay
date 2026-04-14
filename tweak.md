# Zypp Pay - Tweak & Task List

This document tracks the specific "lapses" and tasks required to bridge the gap between the current implementation and the production-ready gasless, offline-first vision.

## 1. On-Chain Authority & Gasless Logic (The Delegation Gap)

Currently, the user signs an offline intent, but the relayer cannot move USDC without a mechanism that the Solana blockchain recognizes.

- [ ] **Implement USDC Delegation Flow**: Create a one-time, online onboarding step where the user delegates a specific USDC spend limit to the relayer's hot wallet.
  - [ ] Add `delegateUSDCAuthority` function to [user.ts](file:///Users/joshua/projects/zypp-labs/zypp-pay/backend/user.ts).
  - [ ] Create UI in `wallet.tsx` or `create-account.tsx` to trigger this delegation.
  - [ ] Update [deliverables.md](file:///Users/joshua/projects/zypp-labs/zypp-pay/deliverables.md) to reflect delegation as a mandatory onboarding step.
- [ ] **On-Chain Validation (Future)**: Research/Design a custom Solana program to verify Ed25519 signatures on-chain (long-term alternative to delegation).

## 2. Security & Authentication

Ensuring that the private key is never accessed without explicit user consent.

- [ ] **PIN Fallback in getAuthorizedSecretKey**: Fix the security gap where biometrics might be bypassed or fail.
  - [ ] Update `getAuthorizedSecretKey` in [user.ts](file:///Users/joshua/projects/zypp-labs/zypp-pay/backend/user.ts) to require a PIN if biometrics are disabled or fail.
  - [ ] Ensure `signAndLockTransaction` and `initializeUSDCAccount` propagate the PIN correctly.
- [ ] **Secure Store Cleanup**: Audit `expo-secure-store` usage to ensure no sensitive data is leaked in logs.

## 3. API & Communication Layer

Standardizing the interface between the mobile app and the relayer.

- [ ] **Standardize API Endpoints**: Move all app requests to the `/v1/` versioned API.
  - [ ] Update [sync-engine.ts](file:///Users/joshua/projects/zypp-labs/zypp-pay/backend/sync-engine.ts) to use `POST /v1/intents`.
  - [ ] Update [sync-engine.ts](file:///Users/joshua/projects/zypp-labs/zypp-pay/backend/sync-engine.ts) to use `GET /v1/transactions/:jobId` for status.
- [ ] **Relayer Job Tracking**: Ensure the relayer returns a consistent `jobId` and status for every intent submission.

## 4. Sync Engine & Feedback Loop

Bridging the gap between `RELAYED` and `CONFIRMED`.

- [ ] **Implement Status Polling**:
  - [ ] Add `pollRelayerStatus` to [sync-engine.ts](file:///Users/joshua/projects/zypp-labs/zypp-pay/backend/sync-engine.ts).
  - [ ] Implement exponential backoff or fixed interval (e.g., 15s) for polling.
- [ ] **Fund Recovery Mechanism**:
  - [ ] Implement `unlockFundsOnFailure` in [transaction.ts](file:///Users/joshua/projects/zypp-labs/zypp-pay/backend/transaction.ts) to return `locked_usdc` to the available balance if a transaction fails on-chain.
  - [ ] Trigger this in the SyncEngine when a `FAILED` status is received from the relayer.
- [ ] **Database Schema Update**:
  - [ ] Add `relayer_job_id` column to the `transactions` table in [schema.ts](file:///Users/joshua/projects/zypp-labs/zypp-pay/db/local/schema.ts).

## 5. User Experience (UX)

- [ ] **Transaction Status UI**: Update the wallet view to clearly distinguish between `LOCKED`, `RELAYED`, and `CONFIRMED` states.
- [ ] **Offline Indicator**: Add a clear "Syncing..." or "Offline" indicator to the UI so users understand why settlement is pending.

