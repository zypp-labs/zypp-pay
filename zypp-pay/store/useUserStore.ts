import { create } from 'zustand';
import { User, SyncStatus, UserLocalState } from '../types';
import * as userBackend from '../backend/user';
import { router } from 'expo-router';

interface UserState {
  user: User | null;
  localState: UserLocalState | null;
  isLoading: boolean;
  isActionLoading: boolean;
  hasInitialized: boolean;
  error: string | null;

  // Actions
  initialize: () => Promise<void>;
  loadUser: () => Promise<void>;
  loadLocalState: () => Promise<void>;
  setUser: (user: User | null) => void;
  updateUser: (updates: Partial<User>) => Promise<void>;
  updateLocalState: (updates: Partial<UserLocalState>) => Promise<void>;
  verifyPin: (pin: string) => Promise<boolean>;
  authenticateWithBiometrics: () => Promise<boolean>;
  toggleBiometrics: (enabled: boolean) => Promise<void>;
  logout: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  refreshUser: () => Promise<void>;
  initializeUSDC: (pin?: string) => Promise<{ status: 'confirmed' | 'queued', signature?: string }>;
  delegateUSDC: (pin?: string, amount?: number) => Promise<string>;
  clearUser: () => void;
}

export const useUserStore = create<UserState>((set, get) => ({
  user: null,
  localState: null,
  isLoading: false,
  isActionLoading: false,
  hasInitialized: false,
  error: null,

  delegateUSDC: async (pin?: string, amount?: number) => {
    set({ isActionLoading: true, error: null });
    try {
      const signature = await userBackend.delegateUSDCAuthority(pin, amount);
      await get().refreshUser();
      set({ isActionLoading: false });
      return signature;
    } catch (err) {
      set({ error: (err as Error).message, isActionLoading: false });
      throw err;
    }
  },

  initializeUSDC: async (pin?: string) => {
    set({ isActionLoading: true, error: null });
    try {
      const result = await userBackend.initializeUSDCAccount(pin);
      await get().refreshUser();
      set({ isActionLoading: false });
      return result;
    } catch (err) {
      set({ error: (err as Error).message, isActionLoading: false });
      throw err;
    }
  },

  initialize: async () => {
    console.log('[UserStore] Starting initialization');
    set({ isLoading: true, error: null });
    try {
      await Promise.all([get().loadUser(), get().loadLocalState()]);
      console.log('[UserStore] Initialization complete');
      set({ hasInitialized: true, isLoading: false });
    } catch (err) {
      console.error('[UserStore] Initialization failed:', err);
      set({ hasInitialized: true, isLoading: false, error: (err as Error).message });
    }
  },

  refreshUser: async () => {
    console.log('[UserStore] Refreshing user data');
    try {
      const updatedUser = await userBackend.refreshUserProfile();
      if (updatedUser) {
        set({ user: updatedUser });
      }
    } catch (err) {
      console.error('[UserStore] Error refreshing user data:', err);
      set({ error: (err as Error).message });
    }
  },

  loadUser: async () => {
    console.log('[UserStore] Loading user profile from backend');
    try {
      const user = await userBackend.getUserProfile();
      console.log('[UserStore] User profile loaded', user ? user.username : 'null');
      set({ user });
    } catch (err) {
      console.error('[UserStore] Error loading user profile:', err);
      set({ error: (err as Error).message });
    }
  },

  loadLocalState: async () => {
    console.log('[UserStore] Loading local state from backend');
    try {
      const state = await userBackend.getLocalState();
      console.log('[UserStore] Local state loaded', state);
      set({ localState: state });
    } catch (err) {
      console.error('[UserStore] Error loading local state:', err);
      set({ error: (err as Error).message });
    }
  },

  setUser: (user) => {
    console.log('[UserStore] Setting user state', user ? user.username : 'null');
    set({ user });
  },

  updateUser: async (updates) => {
    const { user } = get();
    if (!user) return;

    console.log('[UserStore] Updating user profile', updates);
    // Optimistic Update
    const optimisticUser = { ...user, ...updates, syncStatus: SyncStatus.DIRTY };
    set({ user: optimisticUser });

    try {
      await userBackend.updateUserProfile(updates);
      console.log('[UserStore] User profile updated successfully in backend');
      // Backend handles the DIRTY -> SUCCESS sync in background, 
      // but we might want to refresh from DB to get the latest state
      const refreshedUser = await userBackend.getUserProfile();
      set({ user: refreshedUser });
    } catch (err) {
      console.error('[UserStore] Error updating user profile:', err);
      // Rollback on error if necessary or handle conflict
      set({ error: (err as Error).message });
    }
  },

  updateLocalState: async (updates) => {
    console.log('[UserStore] Updating local state', updates);
    try {
      const newState = await userBackend.updateLocalState(updates);
      console.log('[UserStore] Local state updated successfully');
      set({ localState: newState });
    } catch (err) {
      console.error('[UserStore] Error updating local state:', err);
      set({ error: (err as Error).message });
    }
  },

  verifyPin: async (pin) => {
    console.log('[UserStore] Verifying PIN');
    const isValid = await userBackend.verifyUserPin(pin);
    console.log('[UserStore] PIN verification result:', isValid);
    if (isValid) {
      await get().updateLocalState({ isAuth: true });
    }
    return isValid;
  },

  authenticateWithBiometrics: async () => {
    console.log('[UserStore] Authenticating with biometrics');
    const success = await userBackend.authenticateWithBiometrics();
    console.log('[UserStore] Biometric authentication result:', success);
    if (success) {
      const state = await userBackend.getLocalState();
      set({ localState: state });
    }
    return success;
  },

  toggleBiometrics: async (enabled) => {
    console.log('[UserStore] Toggling biometrics', enabled);
    await userBackend.toggleBiometrics(enabled);
    const state = await userBackend.getLocalState();
    set({ localState: state });
  },

  logout: async () => {
    console.log('[UserStore] Initiating logout process');
    await userBackend.logout();
    set({ user: null, localState: null }); // Clear user and localState
    console.log('[UserStore] User data cleared from store, redirecting to root');
    router.replace('/'); // Redirect to the root (unauthenticated) route
  },

  deleteAccount: async () => {
    console.log('[UserStore] Deleting user account');
    set({ isActionLoading: true });
    try {
      await userBackend.deleteAccount();
      console.log('[UserStore] User account deleted successfully');
      set({ user: null, localState: null, isActionLoading: false });
    } catch (err) {
      console.error('[UserStore] Error deleting user account:', err);
      set({ error: (err as Error).message, isActionLoading: false });
    }
  },

  clearUser: () => set({ user: null, localState: null, error: null }),
}));
