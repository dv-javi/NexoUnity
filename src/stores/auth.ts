import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { AuthUser } from "@/types";

export const GUEST_ID = "guest";

interface AuthState {
  /** Restored from the Keychain on launch; never persisted in JS. */
  user: AuthUser | null;
  guest: boolean;
  setUser: (user: AuthUser | null) => void;
  setGuest: (guest: boolean) => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      guest: false,
      setUser: (user) => set({ user, guest: false }),
      setGuest: (guest) => set({ guest, user: null }),
    }),
    { name: "nexo-auth", partialize: (s) => ({ guest: s.guest }) },
  ),
);

/** Id of the account whose data (selected providers…) is in use, or null if signed out. */
export const activeAccountId = (s: Pick<AuthState, "user" | "guest">) =>
  s.user?.id ?? (s.guest ? GUEST_ID : null);
