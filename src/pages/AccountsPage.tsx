import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import { Plus, RefreshCw, Wifi } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tooltip, TooltipProvider } from "@/components/ui/tooltip";
import { TitleBar } from "@/components/layout/TitleBar";
import { ipc } from "@/lib/ipc";
import type { DetectedProvider } from "@/types";

const PROVIDER_CONFIGS = [
  {
    id: "claude-code",
    name: "Claude Code",
    description: "Anthropic's official coding agent",
    authMethod: "Browser OAuth",
    plans: ["Free", "Pro", "Max"],
    providerBadge: "claude" as const,
    connectInstructions: "Run `claude` in a terminal to authenticate",
  },
  {
    id: "ollama",
    name: "Ollama",
    description: "Local AI models — no account required",
    authMethod: "None (local)",
    plans: ["Local"],
    providerBadge: "local" as const,
    connectInstructions: "Install Ollama from ollama.ai and run `ollama serve`",
  },
  {
    id: "openai-api",
    name: "OpenAI API",
    description: "GPT-4o, o1, o3 via API key",
    authMethod: "API Key",
    plans: ["Pay as you go"],
    providerBadge: "openai" as const,
    connectInstructions: "Get an API key from platform.openai.com",
  },
  {
    id: "anthropic-api",
    name: "Anthropic API",
    description: "Claude 3.5/4 family via API key",
    authMethod: "API Key",
    plans: ["Pay as you go"],
    providerBadge: "claude" as const,
    connectInstructions: "Get an API key from console.anthropic.com",
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    description: "Unified gateway to 200+ models",
    authMethod: "API Key",
    plans: ["Free tier", "Pay as you go"],
    providerBadge: "openai" as const,
    connectInstructions: "Get an API key from openrouter.ai",
  },
  {
    id: "gemini-cli",
    name: "Google Gemini CLI",
    description: "Gemini 2.5 Pro via Google account",
    authMethod: "Google OAuth",
    plans: ["Free", "Advanced"],
    providerBadge: "google" as const,
    connectInstructions: "Install Gemini CLI and run `gemini auth login`",
  },
  {
    id: "omni-route",
    name: "OmniRoute",
    description: "Local AI gateway at localhost:20128",
    authMethod: "None (local)",
    plans: ["Local"],
    providerBadge: "local" as const,
    connectInstructions: "Start OmniRoute server locally",
  },
];

export function AccountsPage() {
  const qc = useQueryClient();

  const { data: detected = [], isLoading } = useQuery({
    queryKey: ["providers", "detected"],
    queryFn: () => ipc.providers.detect(),
    staleTime: 15_000,
  });

  const detectedMap = Object.fromEntries(detected.map((p) => [p.id, p]));

  const { mutate: checkStatus, isPending: checking } = useMutation({
    mutationFn: async (providerId: string) => {
      return ipc.providers.getStatus(providerId);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["providers"] });
    },
  });

  return (
    <TooltipProvider>
      <div className="flex flex-col h-full bg-background">
        <TitleBar>
          <div className="flex items-center justify-between w-full titlebar-no-drag">
            <h1 className="text-sm font-medium text-text-primary">Accounts</h1>
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => qc.invalidateQueries({ queryKey: ["providers"] })}
                className="gap-1.5"
              >
                <RefreshCw size={13} className={checking ? "animate-spin" : ""} />
                Refresh
              </Button>
              <Button size="sm" variant="secondary" className="gap-1.5">
                <Plus size={13} />
                Add Account
              </Button>
            </div>
          </div>
        </TitleBar>

        <ScrollArea className="flex-1">
          <div className="p-5 space-y-4 max-w-3xl mx-auto">
            {/* Detection summary */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex items-center gap-2 text-xs text-text-tertiary"
            >
              <div
                className={`w-1.5 h-1.5 rounded-full ${
                  isLoading ? "bg-status-warning animate-pulse" : "bg-status-success"
                }`}
              />
              {isLoading
                ? "Detecting installed tools…"
                : `${detected.filter((d) => d.detected).length} of ${detected.length} providers detected`}
            </motion.div>

            {/* Provider cards */}
            <div className="space-y-2">
              {PROVIDER_CONFIGS.map((config, i) => {
                const detection = detectedMap[config.id];
                return (
                  <motion.div
                    key={config.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.03 }}
                  >
                    <ProviderCard
                      config={config}
                      detection={detection}
                      onCheckStatus={() => checkStatus(config.id)}
                    />
                  </motion.div>
                );
              })}
            </div>

            {/* API Key providers note */}
            <div className="rounded-lg border border-border bg-background-secondary p-4 text-xs text-text-tertiary space-y-1">
              <p className="text-text-secondary font-medium">About credential storage</p>
              <p>
                API keys are stored exclusively in macOS Keychain. Nexo Harness never writes
                credentials to disk in plain text. OAuth tokens for CLI tools are managed
                by their respective tools and are not accessed or modified.
              </p>
            </div>
          </div>
        </ScrollArea>
      </div>
    </TooltipProvider>
  );
}

function ProviderCard({
  config,
  detection,
  onCheckStatus,
}: {
  config: (typeof PROVIDER_CONFIGS)[0];
  detection?: DetectedProvider;
  onCheckStatus: () => void;
}) {
  const isDetected = detection?.detected ?? false;
  const isLocal = config.authMethod === "None (local)";

  return (
    <div className="rounded-lg border border-border bg-background-secondary overflow-hidden">
      <div className="flex items-start justify-between p-4 gap-4">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          {/* Status dot */}
          <div className="mt-0.5">
            <StatusDot detected={isDetected} />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-medium text-text-primary">{config.name}</span>
              <Badge variant={config.providerBadge} className="text-2xs">
                {config.authMethod}
              </Badge>
            </div>
            <p className="text-xs text-text-tertiary mt-0.5">{config.description}</p>

            {detection?.version && (
              <p className="text-2xs text-text-disabled mt-1">
                {detection.version}
                {detection.path && ` · ${detection.path}`}
              </p>
            )}

            {!isDetected && (
              <p className="text-2xs text-text-disabled mt-1 font-mono">
                {config.connectInstructions}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          {isDetected ? (
            <Badge variant="success">Connected</Badge>
          ) : (
            <Badge variant="outline">Not configured</Badge>
          )}

          {isLocal ? (
            <Tooltip content="Check connection">
              <Button
                variant="ghost"
                size="icon"
                onClick={onCheckStatus}
                className="h-7 w-7"
              >
                <Wifi size={13} />
              </Button>
            </Tooltip>
          ) : isDetected ? (
            <Button variant="ghost" size="sm" className="text-xs">
              Disconnect
            </Button>
          ) : (
            <Button variant="secondary" size="sm" className="text-xs">
              Connect
            </Button>
          )}
        </div>
      </div>

      {/* Plan badges */}
      <div className="flex items-center gap-1.5 px-4 pb-3">
        {config.plans.map((plan) => (
          <Badge key={plan} variant="outline" className="text-2xs">
            {plan}
          </Badge>
        ))}
      </div>
    </div>
  );
}

function StatusDot({ detected }: { detected: boolean }) {
  return (
    <div className="relative w-2.5 h-2.5 flex items-center justify-center">
      <div
        className={`w-2 h-2 rounded-full ${
          detected ? "bg-status-success" : "bg-status-inactive"
        }`}
      />
      {detected && (
        <div className="absolute inset-0 w-2.5 h-2.5 rounded-full bg-status-success/30 animate-ping" />
      )}
    </div>
  );
}
