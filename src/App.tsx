import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { NativeTitleBar } from "@/components/layout/NativeTitleBar";
import { ModuleDock } from "@/components/layout/ModuleDock";
import { ContextPanel } from "@/components/layout/ContextPanel";
import { AmbientBackground } from "@/components/ambient/AmbientBackground";
import { HomePage } from "@/pages/HomePage";
import { WorkspacePage } from "@/pages/WorkspacePage";
import { SessionsPage } from "@/pages/SessionsPage";
import { AccountsPage } from "@/pages/AccountsPage";
import { AnalyticsPage } from "@/pages/AnalyticsPage";
import { MCPPage } from "@/pages/MCPPage";
import { TasksPage } from "@/pages/TasksPage";
import { ContextPage } from "@/pages/ContextPage";
import { IntelligencePage } from "@/pages/IntelligencePage";
import { AgentsPage } from "@/pages/AgentsPage";
import { ExtensionsPage } from "@/pages/ExtensionsPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { PlaceholderPage } from "@/pages/PlaceholderPage";
import { OnboardingWizard } from "@/components/onboarding/OnboardingWizard";
import { AuthGate } from "@/components/auth/AuthGate";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { UpdateBanner } from "@/components/layout/UpdateBanner";
import { useAppStore } from "@/stores/app";
import type { AgentResult, NavSection } from "@/types";
import { useEffect } from "react";
import { listen } from "@tauri-apps/api/event";
import { useQueryClient } from "@tanstack/react-query";
import { ipc } from "@/lib/ipc";
import { dbMessages, dbSessions } from "@/lib/db";
import { useBootStore } from "@/stores/bootStore";

const qc = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false },
  },
});

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={qc}>
        <AppShell />
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

// The opening animation runs in its own transparent "splash" window (see SplashApp);
// this window is shown only after it finishes.
function AppShell() {
  const { onboardingCompleted } = useAppStore();
  if (!onboardingCompleted) return <OnboardingWizard />;
  return (
    <AuthGate>
      <MainShell />
    </AuthGate>
  );
}

/** Keeps the notch window in step with Settings, and stores every agent run's result. */
function useNotchBridge() {
  const notch = useBootStore((s) => s.notch);
  const qc = useQueryClient();
  useEffect(() => {
    void ipc.notch.show(notch).catch(() => {});
  }, [notch]);
  useEffect(() => {
    // The main window keeps every chat's history, whichever window started the turn.
    const off = listen<AgentResult>("agent:result", async (e) => {
      const r = e.payload;
      await dbSessions.recordResult(r).catch(() => {});
      if (r.reply) await dbMessages.add(r.sessionId, "assistant", r.reply).catch(() => {}); // not a chat (e.g. Agents page)
      void qc.invalidateQueries({ queryKey: ["sessions"] });
      void qc.invalidateQueries({ queryKey: ["messages", r.sessionId] });
    });
    // "Abrir en la app" from the notch.
    const offOpen = listen<string>("nexo:open-chat", (e) => useAppStore.getState().openChat(e.payload));
    return () => {
      void off.then((f) => f());
      void offOpen.then((f) => f());
    };
  }, [qc]);
}

function MainShell() {
  useNotchBridge();
  const { contextPanelOpen } = useAppStore();
  const showPanel = contextPanelOpen;

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-black">
      <NativeTitleBar />
      <UpdateBanner />

      <div className="flex flex-1 overflow-hidden min-h-0">
        <ModuleDock />

        {showPanel && <ContextPanel />}

        <main className="relative flex-1 min-w-0 overflow-hidden">
          <AmbientBackground />
          <div className="relative z-10 h-full overflow-hidden">
            <PageContent />
          </div>
        </main>
      </div>
    </div>
  );
}

function PageContent() {
  const { activeSection } = useAppStore();

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={activeSection}
        className="h-full"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.12 }}
      >
        <PageRouter section={activeSection} />
      </motion.div>
    </AnimatePresence>
  );
}

function PageRouter({ section }: { section: NavSection }) {
  switch (section) {
    case "home":      return <HomePage />;
    case "workspace": return <WorkspacePage />;
    case "sessions":  return <SessionsPage />;
    case "accounts":  return <AccountsPage />;
    case "analytics": return <AnalyticsPage />;
    case "mcp":       return <MCPPage />;
    case "tasks":     return <TasksPage />;
    case "context":      return <ContextPage />;
    case "intelligence": return <IntelligencePage />;
    case "agents":       return <AgentsPage />;
    case "extensions":   return <ExtensionsPage />;
    case "settings":     return <SettingsPage />;
    default:          return <PlaceholderPage section={section} />;
  }
}
