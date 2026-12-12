import { useState } from "react";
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
import { BootSequence } from "@/components/boot/BootSequence";
import { useAppStore, getActiveModule } from "@/stores/app";
import type { NavSection } from "@/types";

const qc = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false },
  },
});

export default function App() {
  return (
    <QueryClientProvider client={qc}>
      <AppShell />
    </QueryClientProvider>
  );
}

function AppShell() {
  const { onboardingCompleted, activeSection, contextPanelOpen } = useAppStore();
  const [bootDone, setBootDone] = useState(false);
  const activeModule = getActiveModule(activeSection);
  const showPanel = contextPanelOpen && activeModule !== "home";

  if (!onboardingCompleted) {
    return <OnboardingWizard />;
  }

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-black">
      {!bootDone && (
        <div className="absolute inset-0 z-50">
          <BootSequence onDone={() => setBootDone(true)} />
        </div>
      )}

      <NativeTitleBar />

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
