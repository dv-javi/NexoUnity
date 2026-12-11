import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { Sidebar } from "@/components/layout/Sidebar";
import { HomePage } from "@/pages/HomePage";
import { WorkspacePage } from "@/pages/WorkspacePage";
import { AccountsPage } from "@/pages/AccountsPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { PlaceholderPage } from "@/pages/PlaceholderPage";
import { OnboardingWizard } from "@/components/onboarding/OnboardingWizard";
import { useAppStore } from "@/stores/app";
import type { NavSection } from "@/types";

const qc = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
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
  const { onboardingCompleted, activeSection } = useAppStore();

  if (!onboardingCompleted) {
    return <OnboardingWizard />;
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-background">
      <Sidebar />
      <main className="flex-1 min-w-0 overflow-hidden">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeSection}
            className="h-full"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.1 }}
          >
            <PageRouter section={activeSection} />
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}

function PageRouter({ section }: { section: NavSection }) {
  switch (section) {
    case "home":
      return <HomePage />;
    case "workspace":
      return <WorkspacePage />;
    case "accounts":
      return <AccountsPage />;
    case "settings":
      return <SettingsPage />;
    default:
      return <PlaceholderPage section={section} />;
  }
}
