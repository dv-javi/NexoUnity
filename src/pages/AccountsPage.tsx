import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import {
  Search, Plus, RefreshCw, ChevronDown, ChevronRight,
  CheckCircle2, Circle, Wifi, WifiOff,
  Key, Globe, Terminal, Server,
} from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ipc } from "@/lib/ipc";
import { cn } from "@/lib/utils";
import type { DetectedProvider } from "@/types";

// ── Provider organization definitions ─────────────────────────────────────

type ProviderCategory = "cloud" | "local" | "gateway" | "api";

interface ProviderOrg {
  id: string;
  organization: string;
  displayName: string;
  category: ProviderCategory;
  color: string;              // Brand accent color
  connections: ConnectionDef[];
}

interface ConnectionDef {
  id: string;
  label: string;
  type: "oauth" | "api_key" | "cli" | "local";
  icon: React.ReactNode;
  instructions: string;
}

const PROVIDER_ORGS: ProviderOrg[] = [
  {
    id: "anthropic",
    organization: "Anthropic",
    displayName: "Anthropic",
    category: "cloud",
    color: "#CC785C",
    connections: [
      { id: "claude-code", label: "Claude Code", type: "cli", icon: <Terminal size={11} />, instructions: "Run `claude` in terminal to authenticate" },
      { id: "anthropic-api", label: "Anthropic API", type: "api_key", icon: <Key size={11} />, instructions: "Get key at console.anthropic.com" },
    ],
  },
  {
    id: "openai",
    organization: "OpenAI",
    displayName: "OpenAI",
    category: "cloud",
    color: "#74AA9C",
    connections: [
      { id: "openai-api", label: "OpenAI API", type: "api_key", icon: <Key size={11} />, instructions: "Get key at platform.openai.com" },
    ],
  },
  {
    id: "google",
    organization: "Google",
    displayName: "Google",
    category: "cloud",
    color: "#4285F4",
    connections: [
      { id: "gemini-cli", label: "Gemini CLI", type: "cli", icon: <Terminal size={11} />, instructions: "Install Gemini CLI and run `gemini auth login`" },
    ],
  },
  {
    id: "openrouter",
    organization: "OpenRouter",
    displayName: "OpenRouter",
    category: "gateway",
    color: "#8B8FA8",
    connections: [
      { id: "openrouter", label: "OpenRouter API", type: "api_key", icon: <Globe size={11} />, instructions: "Get key at openrouter.ai" },
    ],
  },
  {
    id: "deepseek",
    organization: "DeepSeek",
    displayName: "DeepSeek",
    category: "cloud",
    color: "#5B9BD5",
    connections: [
      { id: "deepseek-api", label: "DeepSeek API", type: "api_key", icon: <Key size={11} />, instructions: "Get key at platform.deepseek.com" },
    ],
  },
  {
    id: "xai",
    organization: "xAI",
    displayName: "xAI / Grok",
    category: "cloud",
    color: "#E0E0E0",
    connections: [
      { id: "xai-api", label: "xAI API", type: "api_key", icon: <Key size={11} />, instructions: "Get key at console.x.ai" },
    ],
  },
  {
    id: "groq",
    organization: "Groq",
    displayName: "Groq",
    category: "cloud",
    color: "#F55036",
    connections: [
      { id: "groq-api", label: "Groq API", type: "api_key", icon: <Key size={11} />, instructions: "Get key at console.groq.com" },
    ],
  },
  {
    id: "mistral",
    organization: "Mistral AI",
    displayName: "Mistral",
    category: "cloud",
    color: "#FF7000",
    connections: [
      { id: "mistral-api", label: "Mistral API", type: "api_key", icon: <Key size={11} />, instructions: "Get key at console.mistral.ai" },
    ],
  },
  {
    id: "ollama",
    organization: "Ollama",
    displayName: "Ollama",
    category: "local",
    color: "#7824D8",
    connections: [
      { id: "ollama", label: "Ollama Local", type: "local", icon: <Server size={11} />, instructions: "Install from ollama.ai and run `ollama serve`" },
    ],
  },
  {
    id: "omni-route",
    organization: "OmniRoute",
    displayName: "OmniRoute",
    category: "gateway",
    color: "#8B8FA8",
    connections: [
      { id: "omni-route", label: "Local Gateway", type: "local", icon: <Server size={11} />, instructions: "Start OmniRoute server locally" },
    ],
  },
];

type FilterTab = "all" | "connected" | "cloud" | "local" | "gateway";

// ── AccountsPage ───────────────────────────────────────────────────────────

export function AccountsPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterTab>("all");

  const { data: detected = [], isLoading } = useQuery({
    queryKey: ["providers", "detected"],
    queryFn: () => ipc.providers.detect(),
    staleTime: 15_000,
  });

  const { mutate: refresh, isPending: refreshing } = useMutation({
    mutationFn: async () => ipc.providers.detect(),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["providers"] }),
  });

  const detectedMap = Object.fromEntries(detected.map((p) => [p.id, p]));
  const connectedCount = detected.filter((d) => d.detected).length;

  const filteredOrgs = PROVIDER_ORGS.filter((org) => {
    const matchesSearch =
      search === "" ||
      org.displayName.toLowerCase().includes(search.toLowerCase()) ||
      org.connections.some((c) => c.label.toLowerCase().includes(search.toLowerCase()));

    const matchesFilter = (() => {
      if (filter === "all") return true;
      if (filter === "connected") return org.connections.some((c) => detectedMap[c.id]?.detected);
      return org.category === filter;
    })();

    return matchesSearch && matchesFilter;
  });

  return (
    <div className="flex flex-col h-full" style={{ background: "#000000" }}>
      {/* Header */}
      <div
        className="flex-shrink-0 flex items-center justify-between px-5"
        style={{ height: 44, borderBottom: "1px solid rgba(255,255,255,0.05)" }}
      >
        <div className="flex items-center gap-3">
          <span className="text-sm font-medium text-platinum">Provider Network</span>
          <div className="w-px h-3.5" style={{ background: "rgba(255,255,255,0.08)" }} />
          {isLoading ? (
            <span className="label-industrial" style={{ color: "rgba(234,179,8,0.7)" }}>SCANNING…</span>
          ) : (
            <span className="label-industrial" style={{ color: "rgba(120,36,216,0.7)" }}>
              {connectedCount} CONNECTED
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => refresh()}
            disabled={refreshing}
            className="flex items-center gap-1.5 h-7 px-2.5 rounded text-xs text-muted hover:text-chrome transition-colors hover:bg-white/[0.04]"
            style={{ border: "1px solid rgba(255,255,255,0.06)" }}
          >
            <RefreshCw size={11} className={refreshing ? "animate-spin" : ""} />
            Refresh
          </button>
          <button
            className="flex items-center gap-1.5 h-7 px-2.5 rounded text-xs transition-colors"
            style={{
              background: "rgba(120,36,216,0.15)",
              border: "1px solid rgba(120,36,216,0.3)",
              color: "#C7C7C7",
            }}
          >
            <Plus size={11} />
            Add Account
          </button>
        </div>
      </div>

      {/* Filter + Search bar */}
      <div
        className="flex-shrink-0 flex items-center gap-3 px-5 py-3"
        style={{ borderBottom: "1px solid rgba(255,255,255,0.04)" }}
      >
        {/* Search */}
        <div className="relative flex-shrink-0">
          <Search size={11} className="absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search providers…"
            className="h-7 pl-8 pr-3 rounded text-xs text-platinum placeholder:text-muted outline-none w-48"
            style={{ background: "#0C0C0C", border: "1px solid rgba(255,255,255,0.06)" }}
          />
        </div>

        {/* Filter chips */}
        <div className="flex items-center gap-1.5">
          {(["all", "connected", "cloud", "local", "gateway"] as FilterTab[]).map((tab) => (
            <button
              key={tab}
              onClick={() => setFilter(tab)}
              className={cn(
                "h-6 px-2.5 rounded text-2xs capitalize transition-all font-mono tracking-wide",
                filter === tab
                  ? "text-platinum"
                  : "text-muted hover:text-chrome"
              )}
              style={{
                background: filter === tab ? "rgba(120,36,216,0.15)" : "transparent",
                border: filter === tab ? "1px solid rgba(120,36,216,0.3)" : "1px solid transparent",
              }}
            >
              {tab === "all" ? "ALL" : tab.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {/* Provider grid */}
      <ScrollArea className="flex-1">
        <div className="p-5 grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))" }}>
          {filteredOrgs.map((org, i) => (
            <motion.div
              key={org.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.03, duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            >
              <ProviderCard
                org={org}
                detectedMap={detectedMap}
              />
            </motion.div>
          ))}
        </div>

        {/* Footer note */}
        <div className="mx-5 mb-5 px-4 py-3 rounded" style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.04)" }}>
          <p className="text-2xs text-muted leading-relaxed">
            <span className="text-chrome font-medium">Credential security —</span>{" "}
            API keys are stored exclusively in macOS Keychain. Nexo Harness never writes
            secrets to disk. OAuth tokens for CLI tools are managed by their respective tools.
          </p>
        </div>
      </ScrollArea>
    </div>
  );
}

// ── Provider Card ──────────────────────────────────────────────────────────

function ProviderCard({
  org, detectedMap,
}: {
  org: ProviderOrg;
  detectedMap: Record<string, DetectedProvider>;
}) {
  const [expanded, setExpanded] = useState(false);

  const connectedConnections = org.connections.filter((c) => detectedMap[c.id]?.detected);
  const isAnyConnected = connectedConnections.length > 0;
  const categoryLabel = org.category === "local" ? "LOCAL" : org.category === "gateway" ? "GATEWAY" : "CLOUD";

  return (
    <div
      className="rounded-lg overflow-hidden transition-all duration-200"
      style={{
        background: "#080808",
        border: isAnyConnected
          ? `1px solid rgba(${hexToRgb(org.color)}, 0.2)`
          : "1px solid rgba(255,255,255,0.06)",
        boxShadow: isAnyConnected ? `0 0 20px rgba(${hexToRgb(org.color)}, 0.05)` : "none",
      }}
    >
      {/* Card header */}
      <div className="flex items-center justify-between p-4">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          {/* Status dot */}
          <div
            className={cn("status-dot flex-shrink-0", isAnyConnected ? "status-dot-connected" : "status-dot-inactive")}
          />

          {/* Provider info */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-platinum">{org.displayName}</span>
              <span
                className="font-mono text-2xs px-1.5 py-px rounded"
                style={{
                  background: `rgba(${hexToRgb(org.color)}, 0.1)`,
                  color: org.color,
                  border: `1px solid rgba(${hexToRgb(org.color)}, 0.2)`,
                }}
              >
                {categoryLabel}
              </span>
            </div>
            <p className="text-xs text-muted mt-0.5">
              {connectedConnections.length}/{org.connections.length} connection{org.connections.length !== 1 ? "s" : ""} active
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {isAnyConnected ? (
            <span
              className="text-2xs font-mono px-2 py-1 rounded"
              style={{
                background: "rgba(34,197,94,0.1)",
                color: "#22C55E",
                border: "1px solid rgba(34,197,94,0.2)",
              }}
            >
              Connected
            </span>
          ) : (
            <button
              className="text-xs px-2.5 py-1 rounded transition-colors"
              style={{
                background: `rgba(${hexToRgb(org.color)}, 0.12)`,
                border: `1px solid rgba(${hexToRgb(org.color)}, 0.25)`,
                color: "#C7C7C7",
              }}
            >
              Connect
            </button>
          )}
          <button
            onClick={() => setExpanded(!expanded)}
            className="w-6 h-6 flex items-center justify-center rounded text-muted hover:text-chrome transition-colors hover:bg-white/[0.04]"
          >
            {expanded ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
          </button>
        </div>
      </div>

      {/* Connections list (expandable) */}
      {expanded && (
        <div style={{ borderTop: "1px solid rgba(255,255,255,0.04)" }}>
          {org.connections.map((conn, i) => {
            const detection = detectedMap[conn.id];
            const isDetected = detection?.detected ?? false;
            return (
              <div
                key={conn.id}
                className="flex items-center justify-between px-4 py-3"
                style={{
                  borderTop: i > 0 ? "1px solid rgba(255,255,255,0.03)" : undefined,
                  background: isDetected ? "rgba(255,255,255,0.01)" : "transparent",
                }}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <span className="text-muted flex-shrink-0">{conn.icon}</span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-chrome">{conn.label}</span>
                      <ConnectionTypeBadge type={conn.type} />
                    </div>
                    {isDetected ? (
                      <p className="text-2xs mt-0.5 font-mono" style={{ color: "rgba(34,197,94,0.7)" }}>
                        {detection?.version ? `${detection.version}` : "Installed"}
                        {detection?.path ? ` · ${detection.path}` : ""}
                      </p>
                    ) : (
                      <p className="text-2xs mt-0.5 text-muted truncate">{conn.instructions}</p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-shrink-0 ml-2">
                  <ConnectionStatus detected={isDetected} type={conn.type} />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Bottom: connection type quick view */}
      {!expanded && (
        <div
          className="flex items-center gap-2 px-4 pb-3"
        >
          {org.connections.map((conn) => {
            const isDetected = detectedMap[conn.id]?.detected ?? false;
            return (
              <div key={conn.id} className="flex items-center gap-1">
                <span className={isDetected ? "text-success" : "text-muted"}>
                  {isDetected ? <CheckCircle2 size={9} /> : <Circle size={9} />}
                </span>
                <span className="text-2xs text-muted">{conn.label}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ConnectionTypeBadge({ type }: { type: ConnectionDef["type"] }) {
  const labels: Record<ConnectionDef["type"], string> = {
    oauth: "OAUTH",
    api_key: "API KEY",
    cli: "CLI",
    local: "LOCAL",
  };
  return (
    <span
      className="font-mono text-2xs px-1 py-px rounded"
      style={{ background: "rgba(255,255,255,0.05)", color: "#6B6B6B" }}
    >
      {labels[type]}
    </span>
  );
}

function ConnectionStatus({ detected, type }: { detected: boolean; type: ConnectionDef["type"] }) {
  if (type === "local") {
    return (
      <button
        className="w-6 h-6 flex items-center justify-center rounded text-muted hover:text-chrome transition-colors hover:bg-white/[0.04]"
        title="Check connection"
      >
        {detected ? <Wifi size={10} /> : <WifiOff size={10} />}
      </button>
    );
  }
  if (detected) {
    return (
      <button className="text-2xs px-2 py-px rounded text-muted hover:text-chrome transition-colors">
        Manage
      </button>
    );
  }
  return (
    <button
      className="text-2xs px-2 py-px rounded transition-colors"
      style={{ background: "rgba(255,255,255,0.04)", color: "#6B6B6B", border: "1px solid rgba(255,255,255,0.06)" }}
    >
      Connect
    </button>
  );
}

function hexToRgb(hex: string): string {
  const h = hex.replace("#", "");
  const r = parseInt(h.substring(0, 2), 16);
  const g = parseInt(h.substring(2, 4), 16);
  const b = parseInt(h.substring(4, 6), 16);
  return `${r},${g},${b}`;
}
