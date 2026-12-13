import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { NavSection, Module } from "@/types";
import { SECTION_TO_MODULE } from "@/types";

interface AppState {
  activeSection: NavSection;
  contextPanelOpen: boolean;
  onboardingCompleted: boolean;
  setActiveSection: (section: NavSection) => void;
  setContextPanelOpen: (open: boolean) => void;
  setOnboardingCompleted: (completed: boolean) => void;
  /** The chat open in the workspace: its folder and Claude Code session id (null = new chat). */
  chat: { cwd: string | null; id: string | null; nonce: number };
  openChat: (cwd: string | null, id: string | null) => void;
}

export function getActiveModule(section: NavSection): Module {
  return SECTION_TO_MODULE[section];
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      activeSection: "home",
      contextPanelOpen: true,
      onboardingCompleted: false,
      setActiveSection: (section) => set({ activeSection: section }),
      setContextPanelOpen: (open) => set({ contextPanelOpen: open }),
      setOnboardingCompleted: (completed) => set({ onboardingCompleted: completed }),
      chat: { cwd: null, id: null, nonce: 0 },
      openChat: (cwd, id) => set((s) => ({ chat: { cwd, id, nonce: s.chat.nonce + 1 }, activeSection: "workspace" })),
    }),
    {
      name: "nexo-app-state",
      partialize: (s) => ({
        contextPanelOpen: s.contextPanelOpen,
        onboardingCompleted: s.onboardingCompleted,
        activeSection: s.activeSection,
      }),
    }
  )
);
