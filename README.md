# Zypp Pay

Spend your stablecoins — even without stable internet.

Zypp Pay is a gasless, offline-first mobile payment app built by Zypp Labs. It enables users to send and receive stablecoins seamlessly, even in environments with little or no network connectivity.

## What is Zypp Pay?

Zypp Pay allows transactions to happen locally first, without relying on constant internet access. Instead of failing when connectivity drops, payments are:

- Created and exchanged offline
- Verified instantly between devices
- Later relayed and settled on-chain

This makes digital payments reliable in real-world conditions, not just ideal ones.

## Core Features

- **Offline Payments:** Send and receive funds without internet using QR-based interactions.
- **Gasless Experience:** Users don't need to hold native tokens for gas. Zypp handles execution through its relayer infrastructure.
- **Self-Custody:** Users retain full control of their funds and keys.
- **Automatic Sync & Settlement:** Transactions are propagated and finalized when connectivity becomes available.
- **Smart Transaction Logic:** Built to prevent double-spending and ensure consistency across offline environments.

## Where it Works Best

Zypp Pay is designed for:

- Campuses
- Local markets
- Events and crowded environments
- Regions with unreliable internet
- Anywhere connectivity fails — Zypp keeps payments working.

## Architecture (High-Level)

Zypp Pay operates through:

- **Mobile App:** Handles user interaction, offline transactions, and local state.
- **Sync Engine:** Ensures transactions are propagated when online.
- **Zypp Relayer:** Executes and settles transactions on-chain.

_Note: The core infrastructure and relayer system are proprietary and not open source._

## Security

- All transactions are cryptographically signed on-device.
- Private keys never leave the user's device.
- Validation occurs both locally and during relay.

## Status

Zypp Pay is currently:

- Fully built
- Entering real-world testing
- Preparing for early user adoption

## Built by Zypp Labs

Zypp Labs is building infrastructure for offline-first financial systems, making digital payments accessible regardless of connectivity.

## Follow the Journey

Stay updated as we push the boundaries of payments:

- **X (Twitter):** [https://x.com/use_zypp](https://x.com/use_zypp)

