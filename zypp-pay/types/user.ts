import { SyncStatus } from './sync';

export interface User {
  id: string; // Solana Public key (Base58 encoded)
  username: string; // ".zypp" identifier
  zyppId: string; // full username.zypp
  profilePicture?: string;
  lastNonce: number;

  // Balance structure for multiple assets
  confirmedBalance: number; // SOL balance (for gas and secondary use)
  usdcBalance: number; // USDC balance (primary stablecoin for payments)
  usdcInitialized: boolean; // Whether the USDC Associated Token Account exists
  usdcDelegatedAmount: number; // How much USDC is delegated to the relayer

  lockedFunds: number; // SOL locked
  lockedUsdc: number; // USDC locked

  pendingIncoming: number; // SOL pending
  pendingUsdc: number; // USDC pending

  syncStatus: SyncStatus; // Track if profile is DIRTY or SYNCED
  lastUpdated: number; // Local timestamp
}

export interface UserLocalState {
  isAuth: boolean;
  pin?: string;
  biometricsEnabled: boolean;
  onboardingComplete: boolean;
  networkId: number; // Default: 1 (Devnet)
}
