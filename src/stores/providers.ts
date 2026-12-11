import { create } from "zustand";
import type { Account, DetectedProvider, ProviderStatus } from "@/types";

interface ProvidersState {
  detected: DetectedProvider[];
  accounts: Account[];
  statuses: Record<string, ProviderStatus>;
  setDetected: (providers: DetectedProvider[]) => void;
  setAccounts: (accounts: Account[]) => void;
  setStatus: (providerId: string, status: ProviderStatus) => void;
  updateAccount: (id: string, patch: Partial<Account>) => void;
}

export const useProvidersStore = create<ProvidersState>((set) => ({
  detected: [],
  accounts: [],
  statuses: {},
  setDetected: (detected) => set({ detected }),
  setAccounts: (accounts) => set({ accounts }),
  setStatus: (providerId, status) =>
    set((s) => ({ statuses: { ...s.statuses, [providerId]: status } })),
  updateAccount: (id, patch) =>
    set((s) => ({
      accounts: s.accounts.map((a) => (a.id === id ? { ...a, ...patch } : a)),
    })),
}));
