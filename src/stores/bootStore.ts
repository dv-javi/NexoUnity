import { create } from "zustand";
import { persist } from "zustand/middleware";

export type BootMode = "cinematic" | "fast" | "instant";
export type BootDensity = "low" | "medium" | "high";

interface BootState {
  mode: BootMode;
  density: BootDensity;
  setMode: (mode: BootMode) => void;
  setDensity: (density: BootDensity) => void;
}

export const useBootStore = create<BootState>()(
  persist(
    (set) => ({
      mode: "cinematic", // default: full opening animation on cold launch
      density: "medium",
      setMode: (mode) => set({ mode }),
      setDensity: (density) => set({ density }),
    }),
    { name: "nexo-boot-prefs-v2" }
  )
);

// Stage durations in ms: [impact, construction, formation, lock, transition]
export const STAGE_DURATIONS_MS: Record<BootMode, number[]> = {
  cinematic: [350, 650, 750, 550, 700],
  fast:      [80,  150, 180, 100, 300],
  instant:   [0,     0,   0,   0,   0],
};
