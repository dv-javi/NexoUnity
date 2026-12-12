import { create } from "zustand";
import { persist } from "zustand/middleware";

export type BootMode = "cinematic" | "fast" | "instant";

interface BootState {
  mode: BootMode;
  setMode: (mode: BootMode) => void;
}

export const useBootStore = create<BootState>()(
  persist(
    (set) => ({
      mode: "cinematic", // default: full opening animation on cold launch
      setMode: (mode) => set({ mode }),
    }),
    { name: "nexo-boot-prefs-v2" }
  )
);
