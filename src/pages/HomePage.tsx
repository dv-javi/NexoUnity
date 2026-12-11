import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import { Plus, FolderOpen, Bot, Activity, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { ipc } from "@/lib/ipc";
import { useAppStore } from "@/stores/app";
import { TitleBar } from "@/components/layout/TitleBar";

export function HomePage() {
  const { setActiveSection } = useAppStore();

  const { data: providers = [] } = useQuery({
    queryKey: ["providers", "detected"],
    queryFn: () => ipc.providers.detect(),
    staleTime: 30_000,
  });

  const detectedCount = providers.filter((p) => p.detected).length;

  return (
    <div className="flex flex-col h-full bg-background">
      <TitleBar>
        <div className="titlebar-drag w-full" />
      </TitleBar>

      <ScrollArea className="flex-1">
        <div className="p-6 max-w-3xl mx-auto space-y-8">
          {/* Hero */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
          >
            <div className="space-y-1">
              <h1 className="text-2xl font-semibold text-text-primary">
                Nexo Harness
              </h1>
              <p className="text-text-secondary text-md">
                One interface. Every intelligence.
              </p>
            </div>
          </motion.div>

          {/* Quick Actions */}
          <motion.section
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.05 }}
          >
            <div className="grid grid-cols-3 gap-3">
              <QuickAction
                icon={<Plus size={18} />}
                label="New Session"
                description="Start a new agent session"
                onClick={() => setActiveSection("workspace")}
                accent
              />
              <QuickAction
                icon={<FolderOpen size={18} />}
                label="Open Workspace"
                description="Open a project folder"
                onClick={() => setActiveSection("workspace")}
              />
              <QuickAction
                icon={<Bot size={18} />}
                label="Configure Agent"
                description="Set up a specialized agent"
                onClick={() => setActiveSection("agents")}
              />
            </div>
          </motion.section>

          {/* Provider Status */}
          <motion.section
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.1 }}
            className="space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium text-text-secondary">Provider Status</h2>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setActiveSection("accounts")}
                className="text-xs text-text-tertiary"
              >
                Manage
              </Button>
            </div>

            <div className="rounded-lg border border-border overflow-hidden">
              {providers.length === 0 ? (
                <ProviderSkeletons />
              ) : (
                providers.map((p, i) => (
                  <div key={p.id}>
                    {i > 0 && <Separator />}
                    <ProviderRow provider={p} />
                  </div>
                ))
              )}
            </div>

            {detectedCount === 0 && providers.length > 0 && (
              <div className="flex items-center gap-2 text-xs text-text-tertiary bg-background-secondary rounded-lg p-3 border border-border">
                <Activity size={13} className="text-status-warning" />
                No providers detected. Connect accounts in the Accounts section.
              </div>
            )}
          </motion.section>

          {/* Recent Sessions */}
          <motion.section
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.15 }}
            className="space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium text-text-secondary">Recent Sessions</h2>
            </div>
            <EmptyState
              icon={<Clock size={20} className="text-text-disabled" />}
              title="No sessions yet"
              description="Start a new session to see it here"
            />
          </motion.section>
        </div>
      </ScrollArea>
    </div>
  );
}

function QuickAction({
  icon,
  label,
  description,
  onClick,
  accent,
}: {
  icon: React.ReactNode;
  label: string;
  description: string;
  onClick: () => void;
  accent?: boolean;
}) {
  return (
    <motion.button
      whileHover={{ scale: 1.01 }}
      whileTap={{ scale: 0.98 }}
      onClick={onClick}
      className={`
        relative w-full text-left p-4 rounded-lg border transition-colors duration-100
        ${
          accent
            ? "bg-white/[0.04] border-white/10 hover:bg-white/[0.07] hover:border-white/15"
            : "bg-background-secondary border-border hover:bg-background-elevated hover:border-border-strong"
        }
      `}
    >
      <div className="flex flex-col gap-2">
        <div
          className={`w-8 h-8 rounded-md flex items-center justify-center ${
            accent
              ? "bg-white/10 text-text-primary"
              : "bg-background-elevated text-text-secondary"
          }`}
        >
          {icon}
        </div>
        <div>
          <div className="text-sm font-medium text-text-primary">{label}</div>
          <div className="text-xs text-text-tertiary mt-0.5">{description}</div>
        </div>
      </div>
    </motion.button>
  );
}

function ProviderRow({
  provider,
}: {
  provider: {
    id: string;
    name: string;
    detected: boolean;
    version?: string;
    providerType: string;
    notes?: string;
  };
}) {
  return (
    <div className="flex items-center justify-between px-4 py-3 bg-background-secondary hover:bg-background-elevated transition-colors">
      <div className="flex items-center gap-3">
        <ProviderDot active={provider.detected} />
        <div>
          <div className="text-sm text-text-primary">{provider.name}</div>
          {provider.version && (
            <div className="text-xs text-text-tertiary">{provider.version}</div>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Badge variant={provider.detected ? "success" : "outline"}>
          {provider.detected ? "Detected" : "Not found"}
        </Badge>
        <Badge variant="outline">{provider.providerType}</Badge>
      </div>
    </div>
  );
}

function ProviderDot({ active }: { active: boolean }) {
  return (
    <div className="relative">
      <div
        className={`w-2 h-2 rounded-full ${
          active ? "bg-status-success" : "bg-status-inactive"
        }`}
      />
      {active && (
        <div className="absolute inset-0 w-2 h-2 rounded-full bg-status-success animate-ping opacity-50" />
      )}
    </div>
  );
}

function ProviderSkeletons() {
  return (
    <>
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i}>
          {i > 0 && <Separator />}
          <div className="flex items-center justify-between px-4 py-3 bg-background-secondary">
            <div className="flex items-center gap-3">
              <div className="w-2 h-2 rounded-full skeleton" />
              <div className="space-y-1.5">
                <div className="h-3 w-28 rounded skeleton" />
                <div className="h-2.5 w-16 rounded skeleton" />
              </div>
            </div>
            <div className="h-5 w-16 rounded-full skeleton" />
          </div>
        </div>
      ))}
    </>
  );
}

function EmptyState({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-12 gap-3 rounded-lg border border-border bg-background-secondary">
      {icon}
      <div className="text-center space-y-1">
        <p className="text-sm font-medium text-text-secondary">{title}</p>
        <p className="text-xs text-text-tertiary">{description}</p>
      </div>
    </div>
  );
}
