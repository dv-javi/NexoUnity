import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { NavSection, Module, PermissionMode } from "@/types";
import { SECTION_TO_MODULE } from "@/types";

interface AppState {
  activeSection: NavSection;
  contextPanelOpen: boolean;
  onboardingCompleted: boolean;
  setActiveSection: (section: NavSection) => void;
  setContextPanelOpen: (open: boolean) => void;
  setOnboardingCompleted: (completed: boolean) => void;
  /** The chat on screen (a sessions row); null shows the new-chat screen. */
  chatId: string | null;
  openChat: (id: string) => void;
  newChat: () => void;
  /** How much Claude may do without asking, for every new turn. */
  permissionMode: PermissionMode;
  setPermissionMode: (m: PermissionMode) => void;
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
      chatId: null,
      openChat: (id) => set({ chatId: id, activeSection: "workspace" }),
      newChat: () => set({ chatId: null, activeSection: "home" }),
      permissionMode: "acceptEdits",
      setPermissionMode: (permissionMode) => set({ permissionMode }),
    }),
    {
      name: "nexo-app-state",
      partialize: (s) => ({
        contextPanelOpen: s.contextPanelOpen,
        onboardingCompleted: s.onboardingCompleted,
        activeSection: s.activeSection,
        chatId: s.chatId,
        permissionMode: s.permissionMode,
      }),
    }
  )
);
