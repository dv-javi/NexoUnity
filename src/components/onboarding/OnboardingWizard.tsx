import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion, AnimatePresence } from "motion/react";
import {
  CheckCircle2,
  ChevronRight,
  Terminal,
  Bot,
  Zap,
  Shield,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ipc } from "@/lib/ipc";
import { useAppStore } from "@/stores/app";
import type { DetectedProvider } from "@/types";

interface Step {
  id: string;
  title: string;
  description: string;
  icon: React.ElementType;
  optional?: boolean;
}

const STEPS: Step[] = [
  {
    id: "welcome",
    title: "Welcome to Nexo Harness",
    description: "Universal AI Agent Orchestration Platform",
    icon: Bot,
  },
  {
    id: "detect",
    title: "Detect Tools",
    description: "Scanning for installed AI providers and CLIs",
    icon: Terminal,
  },
  {
    id: "accounts",
    title: "Connect Accounts",
    description: "Link your AI providers and models",
    icon: Zap,
    optional: true,
  },
  {
    id: "permissions",
    title: "Configure Permissions",
    description: "Set the default permission mode for agents",
    icon: Shield,
  },
];

export function OnboardingWizard() {
  const [step, setStep] = useState(0);
  const { setOnboardingCompleted } = useAppStore();

  const { data: providers = [], isFetching } = useQuery({
    queryKey: ["providers", "detected"],
    queryFn: () => ipc.providers.detect(),
    enabled: step >= 1,
  });

  const current = STEPS[step];
  const isLast = step === STEPS.length - 1;

  const advance = () => {
    if (isLast) {
      setOnboardingCompleted(true);
    } else {
      setStep((s) => s + 1);
    }
  };

  return (
    <div className="fixed inset-0 bg-background flex flex-col items-center justify-center z-50">
      {/* Gradient backdrop */}
      <div className="absolute inset-0 bg-gradient-radial from-accent-violet-dark/30 via-transparent to-transparent pointer-events-none" />

      <div className="relative w-full max-w-lg mx-auto px-6">
        {/* Progress */}
        <div className="flex items-center justify-center gap-1.5 mb-10">
          {STEPS.map((s, i) => (
            <div
              key={s.id}
              className={`h-0.5 rounded-full transition-all duration-300 ${
                i <= step ? "w-8 bg-white/60" : "w-4 bg-white/10"
              }`}
            />
          ))}
        </div>

        {/* Step content */}
        <AnimatePresence mode="wait">
          <motion.div
            key={current.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25 }}
            className="space-y-6"
          >
            {/* Icon */}
            <div className="flex justify-center">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-white/10 to-white/[0.03] border border-white/10 flex items-center justify-center shadow-glow-sm">
                <current.icon size={24} className="text-white/80" />
              </div>
            </div>

            {/* Title */}
            <div className="text-center space-y-2">
              <h1 className="text-2xl font-semibold text-text-primary">
                {current.title}
              </h1>
              <p className="text-text-secondary">{current.description}</p>
            </div>

            {/* Step-specific content */}
            <div>
              {current.id === "welcome" && <WelcomeContent />}
              {current.id === "detect" && (
                <DetectContent providers={providers} loading={isFetching} />
              )}
              {current.id === "accounts" && (
                <AccountsContent providers={providers} />
              )}
              {current.id === "permissions" && <PermissionsContent />}
            </div>
          </motion.div>
        </AnimatePresence>

        {/* Navigation */}
        <div className="flex items-center justify-between mt-8">
          {step > 0 ? (
            <Button variant="ghost" size="sm" onClick={() => setStep((s) => s - 1)}>
              Back
            </Button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            {current.optional && !isLast && (
              <Button variant="ghost" size="sm" onClick={advance}>
                Skip
              </Button>
            )}
            <Button onClick={advance} className="gap-1.5">
              {isLast ? "Open Nexo Harness" : "Continue"}
              {!isLast && <ChevronRight size={14} />}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function WelcomeContent() {
  return (
    <div className="rounded-xl border border-border bg-background-secondary p-5 space-y-3 text-sm text-text-secondary">
      <div className="flex items-start gap-2.5">
        <CheckCircle2 size={14} className="text-status-success mt-0.5 flex-shrink-0" />
        <span>Execute real AI agents from a unified interface</span>
      </div>
      <div className="flex items-start gap-2.5">
        <CheckCircle2 size={14} className="text-status-success mt-0.5 flex-shrink-0" />
        <span>Switch between Claude Code, Ollama, OpenAI and more</span>
      </div>
      <div className="flex items-start gap-2.5">
        <CheckCircle2 size={14} className="text-status-success mt-0.5 flex-shrink-0" />
        <span>All credentials stored securely in macOS Keychain</span>
      </div>
      <div className="flex items-start gap-2.5">
        <CheckCircle2 size={14} className="text-status-success mt-0.5 flex-shrink-0" />
        <span>Built native for Apple Silicon — optimized for M2</span>
      </div>
    </div>
  );
}

function DetectContent({
  providers,
  loading,
}: {
  providers: DetectedProvider[];
  loading: boolean;
}) {
  if (loading) {
    return (
      <div className="space-y-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-10 rounded-lg skeleton"
            style={{ animationDelay: `${i * 0.1}s` }}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {providers.map((p) => (
        <div
          key={p.id}
          className="flex items-center justify-between px-4 py-2.5 rounded-lg border border-border bg-background-secondary"
        >
          <div className="flex items-center gap-2.5">
            <div
              className={`w-1.5 h-1.5 rounded-full ${
                p.detected ? "bg-status-success" : "bg-status-inactive"
              }`}
            />
            <span className="text-sm text-text-primary">{p.name}</span>
            {p.version && (
              <span className="text-xs text-text-tertiary">{p.version}</span>
            )}
          </div>
          <Badge variant={p.detected ? "success" : "outline"}>
            {p.detected ? "Found" : "Not installed"}
          </Badge>
        </div>
      ))}
    </div>
  );
}

function AccountsContent({ providers }: { providers: DetectedProvider[] }) {
  const detected = providers.filter((p) => p.detected);
  return (
    <div className="rounded-xl border border-border bg-background-secondary p-4 text-sm text-text-secondary space-y-2">
      {detected.length > 0 ? (
        <>
          <p className="text-text-primary font-medium">
            {detected.length} provider{detected.length !== 1 ? "s" : ""} ready to use
          </p>
          {detected.map((p) => (
            <div key={p.id} className="flex items-center gap-2">
              <CheckCircle2 size={13} className="text-status-success" />
              <span>{p.name}</span>
            </div>
          ))}
        </>
      ) : (
        <p>No providers detected. You can connect accounts later in the Accounts section.</p>
      )}
    </div>
  );
}

function PermissionsContent() {
  const [mode, setMode] = useState("ask");
  const modes = [
    {
      id: "readonly",
      label: "Read Only",
      description: "Agents can only read files, no modifications",
    },
    {
      id: "ask",
      label: "Ask Before Changes",
      description: "Confirm before any file is created, modified, or deleted",
    },
    {
      id: "workspace",
      label: "Workspace Access",
      description: "Agents can freely modify files within the open workspace",
    },
  ];

  return (
    <div className="space-y-2">
      {modes.map((m) => (
        <button
          key={m.id}
          onClick={() => setMode(m.id)}
          className={`w-full flex items-start gap-3 px-4 py-3 rounded-lg border text-left transition-colors ${
            mode === m.id
              ? "border-white/20 bg-white/[0.06]"
              : "border-border bg-background-secondary hover:bg-background-elevated"
          }`}
        >
          <div
            className={`mt-0.5 w-4 h-4 rounded-full border-2 flex items-center justify-center flex-shrink-0 ${
              mode === m.id ? "border-white" : "border-border-strong"
            }`}
          >
            {mode === m.id && (
              <div className="w-2 h-2 rounded-full bg-white" />
            )}
          </div>
          <div>
            <p className="text-sm font-medium text-text-primary">{m.label}</p>
            <p className="text-xs text-text-tertiary mt-0.5">{m.description}</p>
          </div>
        </button>
      ))}
    </div>
  );
}
