/**
 * Verify a Solana transaction signature exists on devnet.
 * Usage: npx ts-node backend/verify-tx-on-devnet.ts <signature>
 */

import { Connection } from "@solana/web3.js";

const RPC =
  process.env.EXPO_PUBLIC_SOLANA_RPC_URL ||
  "https://api.devnet.solana.com";

async function main() {
  const signature = process.argv[2];
  if (!signature) {
    console.error("Usage: npx ts-node backend/verify-tx-on-devnet.ts <signature>");
    process.exit(1);
  }

  const connection = new Connection(RPC, "confirmed");
  const statuses = await connection.getSignatureStatuses([signature], {
    searchTransactionHistory: true,
  });

  const status = statuses.value[0];
  if (!status) {
    console.log("Not found on devnet (or not yet indexed).");
    console.log(
      `Solscan devnet: https://solscan.io/tx/${signature}?cluster=devnet`,
    );
    process.exit(1);
  }

  console.log("Found on devnet:");
  console.log(`  Confirmation: ${status.confirmationStatus ?? "unknown"}`);
  console.log(`  Slot: ${status.slot ?? "n/a"}`);
  console.log(`  Error: ${status.err ? JSON.stringify(status.err) : "none"}`);
  console.log(
    `  Solscan: https://solscan.io/tx/${signature}?cluster=devnet`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
