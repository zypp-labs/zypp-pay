import { TransactionStatus } from "@/types/transaction";

/** User-facing payment phase copy for wallet and send flows. */
export function getPaymentStatusLabel(status: TransactionStatus): string {
  switch (status) {
    case TransactionStatus.CREATED:
    case TransactionStatus.LOCKED:
      return "Pending";
    case TransactionStatus.SHARED:
      return "Shared";
    case TransactionStatus.RELAYED:
    case TransactionStatus.PENDING_RECEIVED:
      return "Confirming...";
    case TransactionStatus.CONFIRMED:
      return "Confirmed";
    case TransactionStatus.FAILED:
      return "Failed";
    default:
      return status;
  }
}
