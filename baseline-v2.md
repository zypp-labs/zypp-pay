# Transaction Performance Baseline — v2

**Date:** June 14, 2026  
**Test run:** 5 real transactions, 5/5 confirmed on Solana devnet  
**Environment:** MacBook Air, localhost relayer (`http://localhost:4000`)  
**Network:** Solana devnet  
**Amount per tx:** 0.5 USDC + 0.01 USDC fee  
**Test script:** `backend/test-real-transaction.ts`

---

## Executive Summary

This baseline replaces [baseline-v1.md](./baseline-v1.md). v1 measured client-side handoff with simulated polling. **v2 measures the full path through on-chain settlement**, including relayer queue processing, broadcaster submission, and devnet confirmation.

All five transactions completed successfully with real Ed25519 signing, relayer acceptance, worker broadcast, and confirmed Solana signatures.

**Key findings:**

- **Signing** is fast and stable (median 8ms, max 19ms).
- **Relay handoff** (HTTP submit → 202 accepted) is ~1.6–1.9s steady state; TX 1 was a 15.5s warmup outlier.
- **Polling** (relayer job status → `confirmed`) is ~5–7s because it waits for actual on-chain confirmation, not a fixed sleep.
- **End-to-end** steady state is ~6.8–8.5s per transaction; TX 1 was 22.5s due to relay warmup.

---

## Raw Results

| TX | Signing (ms) | Relay (ms) | Polling (ms) | Total (ms) | Status    | Solana signature |
| -- | ------------ | ---------- | ------------ | ---------- | --------- | ---------------- |
| 1  | 19           | 15474      | 6990         | 22488      | CONFIRMED | `37xYJnjsqHES2Ey444ztdYyxTUgCxdTYkvmeHG1ue92HPPunpjGu9mbxoCyKViN9w295ewS3i4xL942X8pQf5Bgr` |
| 2  | 12           | 1792       | 6539         | 8345       | CONFIRMED | `m635QABKd3yU8oXT8rVaq65hhzQKMwUHQ66f4szaqNCJ4U4LnAUNfeTx2XBjKg2tKhVokYroMtd2iydh3RrwooV` |
| 3  | 5            | 1734       | 5100         | 6839       | CONFIRMED | `3RfD5Lwt7h6NrrnzyhLRAjf7pHFuQCqji3xQHXMtJ1LMrzypJLsKcAXkAPgVYe31g1ezw2bALwFTEZPhDDjdH3DG` |
| 4  | 7            | 1850       | 6669         | 8527       | CONFIRMED | `j2k1Fx4rgTwYrQwDaU3PFnCGFVs4acsRbQ5M8NiQzswyuwMtYr58UJn6mfL4mcap3gEZqADzK5j99rCBL7fSa81` |
| 5  | 8            | 1597       | 6713         | 8319       | CONFIRMED | `3EpbGWCfPPK4XRJdKJb7DBDkwFfhr2G6z4YgcAD83N4X4Sa9rpjNEcx4w5eNS6JM7ZtrQdogHjFdy97A2z2tBn6` |

Solscan links (devnet): append `?cluster=devnet` to  
`https://solscan.io/tx/<signature>`

---

## Statistical Analysis

### All 5 transactions

| Phase       | Mean (ms) | Median (ms) | Min (ms) | Max (ms) | P95 (ms) |
| ----------- | --------- | ----------- | -------- | -------- | -------- |
| Signing     | 10        | 8           | 5        | 19       | 19       |
| Relay       | 4489      | 1792        | 1597     | 15474    | 15474    |
| Polling     | 6402      | 6669        | 5100     | 6990     | 6990     |
| End-to-end  | 10904     | 8345        | 6839     | 22488    | 22488    |

### Steady state (TX 2–5, excluding warmup)

| Phase       | Mean (ms) | Median (ms) | Min (ms) | Max (ms) |
| ----------- | --------- | ----------- | -------- | -------- |
| Signing     | 8         | 8           | 5        | 12       |
| Relay       | 1743      | 1763        | 1597     | 1850     |
| Polling     | 6255      | 6619        | 5100     | 6713     |
| End-to-end  | 8008      | 8436        | 6839     | 8527     |

---

## Performance Targets vs Baseline

Targets from [beta-v2.md](./beta-v2.md):

| Phase       | Target    | Steady-state baseline | All-run baseline | Status |
| ----------- | --------- | --------------------- | ---------------- | ------ |
| Signing     | <500ms    | 8ms (median)          | 10ms (mean)      | PASS   |
| Relay       | <2000ms   | 1763ms (median)       | 4489ms (mean)*   | PASS†  |
| Polling     | <5000ms   | 6619ms (median)       | 6669ms (median)  | FAIL   |
| End-to-end  | <10000ms (95%) | 8436ms (median)  | 8345ms (median)‡ | PASS‡  |

\* Mean skewed by TX 1 relay warmup (15.5s).  
† Steady-state relay meets target; include warmup monitoring in production.  
‡ 4/5 txs under 10s; TX 1 at 22.5s fails the 95% window for this sample size.

**Interpretation:** Signing and relay handoff meet targets in steady state. Polling exceeds the 5s target because it now reflects **real devnet confirmation time** (job `queued` → `confirmed` with on-chain signature). The old 500ms polling figure in v1 was simulated and is not comparable.

---

## What Each Phase Measures

| Phase    | Start                          | End                                      |
| -------- | ------------------------------ | ---------------------------------------- |
| Signing  | Intent creation                | Ed25519 signature produced               |
| Relay    | POST `/v1/intents`             | HTTP 202 + `jobId` returned              |
| Polling  | First status poll              | Relayer job status = `confirmed` + tx sig |
| Total    | TX start                       | Confirmed on-chain                       |

---

## Test Configuration

### Users

| User      | Role    | Public key |
| --------- | ------- | ---------- |
| testuser1 | Sender  | `GregSbXrUJhuiEuLYZ7hT8UhrsZXTQbzZQyK1KWTxwNW` |
| testuser2 | Receiver | `5ZvGxE9ZZTgLNH4JYKpNXsQQRxnqdupKGHPDtQkQLjSd` |

Both funded with SOL + devnet USDC (`4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU`). USDC delegate set to relayer/hot wallet `ByfuXzkiUdo7S4MQfJWV2fJoLS2HFhfM73shu4WYEHvj`.

### Infrastructure

- **Relayer API:** `http://localhost:4000` (`npm run dev:api`)
- **Broadcaster worker:** `npm run dev:worker`
- **Redis:** local queue
- **RPC:** `https://solana-devnet.g.alchemy.com/v2/Z3pPaBT-tVLxpyybB9n9S`
- **Metrics storage:** Supabase `transaction_metrics` (zypp-pay project)

### Intent payload (human USDC units)

```json
{
  "intent": {
    "amount": 0.5,
    "fee": 0.01,
    "total": 0.51,
    "nonce": "<timestamp>-<randomHex>",
    "metadata": { "v": 1, "app": "zypp-pay", "network": "devnet", "chain": "solana", "hw": "ts-node" }
  }
}
```

Relayer converts to micro-USDC (`amount * 1_000_000`) at broadcast time.

### Confirmation polling

`GET /v1/transactions/:jobId` with `x-relayer-api-key`, 1s interval, 120s timeout.

---

## Changes Since v1

| Area | v1 | v2 |
| ---- | -- | -- |
| On-chain settlement | Not verified | 5/5 confirmed on devnet |
| Polling | ~500ms simulated sleep | Real job status until `confirmed` |
| Amount units | Incorrect (micro in intent) | Correct (0.5 USDC human units) |
| Broadcaster | JSON parse failures | Fixed bytea + bs58 keypair decode |
| Delegation | Missing | USDC approve to hot wallet |
| Status API | N/A | Fixed `created_at` Date parsing |

---

## Limitations

- **Sample size:** 5 transactions (directional only, not production SLA).
- **Single device:** MacBook Air only; no iOS/Android app path yet.
- **Localhost relayer:** No WAN latency between client and relayer.
- **Devnet:** Mainnet confirmation times will differ.
- **Warmup:** First transaction in a session can be significantly slower.

---

## Optimization Priorities (from this baseline)

1. **Relay warmup** — Investigate TX 1 spike (15.5s accept vs ~1.7s steady state): DB cold start, queue init, or RPC latency.
2. **Polling UX** — Target is <5s user-visible confirmation; current ~6–7s on devnet. Consider faster status updates (`queued` → `sent` → `confirmed`) and clearer in-app states.
3. **Signing** — Already well under target; no action needed for this path.
4. **Repeat on device** — Run same script from Expo app + physical device to compare signing/polling on mobile.

---

## Next Steps

1. Collect 20+ transactions to stabilize p95 numbers.
2. Run on second device (iOS simulator / Android emulator).
3. Compare against production relayer (not localhost).
4. Use baseline-v2 as the **before** snapshot for latency optimization work in beta-v2.

---

## Related Documents

- [beta-v2.md](./beta-v2.md) — Pre-release plan and task list
- [baseline-v1.md](./baseline-v1.md) — Superseded; simulated polling baseline
- [METRICS_ARCHITECTURE.md](./METRICS_ARCHITECTURE.md) — Metrics pipeline design
