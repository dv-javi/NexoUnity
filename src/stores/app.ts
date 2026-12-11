import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { NavSection } from "@/types";

interface AppState {
  activeSection: NavSection;
  sidebarCollapsed: boolean;
  onboardingCompleted: boolean;
  setActiveSection: (section: NavSection) => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setOnboardingCompleted: (completed: boolean) => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      activeSection: "home",
      sidebarCollapsed: false,
      onboardingCompleted: false,
      setActiveSection: (section) => set({ activeSection: section }),
      setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
      setOnboardingCompleted: (completed) => set({ onboardingCompleted: completed }),
    }),
    {
      name: "nexo-app-state",
      partialize: (s) => ({
        sidebarCollapsed: s.sidebarCollapsed,
        onboardingCompleted: s.onboardingCompleted,
        activeSection: s.activeSection,
      }),
    }
  )
);
