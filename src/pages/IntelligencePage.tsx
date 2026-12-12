import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Brain, Zap, DollarSign, Shield, ChevronRight } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ipc } from "@/lib/ipc";
import { cn } from "@/lib/utils";
import Database from "@tauri-apps/plugin-sql";

// ── Routing modes ─────────────────────────────────────────────────────────────

type RoutingMode = "manual" | "auto" | "cost" | "capability" | "privacy";

const MODES: { id: RoutingMode; label: string; icon: React.ReactNode; desc: string }[] = [
  {
    id: "manual",
    label: "Manual",
    icon: <ChevronRight size={13} />,
    desc: "You pick the provider and model for every session.",
  },
  {
    id: "auto",
    label: "Auto",
    icon: <Brain size={13} />,
    desc: "Nexo selects the best available provider based on task type.",
  },
  {
    id: "cost",
    label: "Cost-Aware",
    icon: <DollarSign size={13} />,
    desc: "Prefer the lowest-cost capable provider for each request.",
  },
  {
    id: "capability",
    label: "Capability-First",
    icon: <Zap size={13} />,
    desc: "Always route to the most capable model available.",
  },
  {
    id: "privacy",
    label: "Privacy-First",
    icon: <Shield size={13} />,
    desc: "Prefer local providers (Ollama, etc.) and avoid cloud APIs.",
  },
];

async function getRoutingMode(): Promise<RoutingMode> {
  const db = await Database.load("sqlite:nexo_harness.db");
  const rows = await db.select<{ value: string }[]>(
    "SELECT value FROM settings WHERE key = 'routing_mode'",
  );
  return (rows[0]?.value ?? "manual") as RoutingMode;
}

async function setRoutingMode(mode: RoutingMode): Promise<void> {
  const db = await Database.load("sqlite:nexo_harness.db");
  await db.execute(
    "UPDATE settings SET value = ?, updated_at = datetime('now') WHERE key = 'routing_mode'",
    [mode],
  );
}

// ── Component ─────────────────────────────────────────────────────────────────

export function IntelligencePage() {
  const qc = useQueryClient();

  const { data: mode = "manual" } = useQuery({
    queryKey: ["settings", "routing_mode"],
    queryFn: getRoutingMode,
    staleTime: 10_000,
  });

  const { mutate: updateMode } = useMutation({
    mutationFn: setRoutingMode,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["settings"] }),
  });

  const { data: providers = [] } = useQuery({
    queryKey: ["providers", "detected"],
    queryFn: () => ipc.providers.detect(),
    staleTime: 60_000,
  });

  const detectedProviders = providers.filter((p) => p.detected);

  return (
    <div className="flex flex-col h-full" style={{ background: "#000000" }}>
      {/* Header */}
      <div
        className="flex-shrink-0 flex items-center justify-between px-5"
        style={{ height: 44, borderBottom: "1px solid rgba(255,255,255,0.05)" }}
      >
        <div className="flex items-center gap-3">
          <span className="text-sm font-medium text-platinum">Model Routing</span>
          <span className="module-id">MODULE 07</span>
        </div>
        <span className="label-industrial">PHASE 05</span>
      </div>

      <ScrollArea className="flex-1">
        <div className="p-5 flex flex-col gap-6 max-w-xl">

          {/* Routing mode selector */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <span className="label-industrial">ROUTING MODE</span>
              <div className="flex-1 h-px" style={{ background: "rgba(255,255,255,0.04)" }} />
            </div>
            <div className="flex flex-col gap-2">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  onClick={() => updateMode(m.id)}
                  className={cn(
                    "flex items-center gap-3 px-4 py-3 rounded-lg text-left transition-all",
                    mode === m.id ? "" : "hover:bg-white/[0.02]",
                  )}
                  style={{
                    background: mode === m.id ? "rgba(255,255,255,0.05)" : "#080808",
                    border: mode === m.id
                      ? "1px solid rgba(255,255,255,0.14)"
                      : "1px solid rgba(255,255,255,0.05)",
                  }}
                >
                  <span className={mode === m.id ? "text-platinum" : "text-muted"}>{m.icon}</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={cn("text-sm font-medium", mode === m.id ? "text-platinum" : "text-chrome")}>
                        {m.label}
                      </span>
                      {mode === m.id && (
                        <span
                          className="font-mono text-2xs px-1.5 py-px rounded"
                          style={{ background: "rgba(255,255,255,0.08)", color: "#C7C7C7" }}
                        >
                          ACTIVE
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted mt-0.5">{m.desc}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Available providers */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <span className="label-industrial">AVAILABLE PROVIDERS</span>
              <div className="flex-1 h-px" style={{ background: "rgba(255,255,255,0.04)" }} />
              <span className="label-industrial">{detectedProviders.length} DETECTED</span>
            </div>

            {detectedProviders.length === 0 ? (
              <div
                className="flex items-center justify-center py-6 rounded"
                style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.04)" }}
              >
                <span className="label-industrial" style={{ color: "rgba(255,255,255,0.15)" }}>
                  NO PROVIDERS DETECTED — ADD ACCOUNTS IN PROVIDER NETWORK
                </span>
              </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                {detectedProviders.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between px-4 py-2.5 rounded"
                    style={{ background: "#080808", border: "1px solid rgba(255,255,255,0.05)" }}
                  >
                    <div className="flex items-center gap-3">
                      <div className="status-dot status-dot-connected" />
                      <div>
                        <span className="text-sm text-platinum">{p.name}</span>
                        {p.version && (
                          <span className="font-mono text-2xs text-muted ml-2">{p.version}</span>
                        )}
                      </div>
                    </div>
                    <span
                      className="font-mono text-2xs px-1.5 py-px rounded"
                      style={{ background: "rgba(255,255,255,0.04)", color: "#6B6B6B" }}
                    >
                      {p.providerType.toUpperCase()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Future features note */}
          <div
            className="px-4 py-3 rounded"
            style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.04)" }}
          >
            <p className="text-xs text-muted leading-relaxed">
              <span className="text-chrome font-medium">Phase 05 —</span>{" "}
              Full intelligent routing with cost tracking, capability scoring, and
              per-workspace provider bindings is in active development.
            </p>
          </div>

        </div>
      </ScrollArea>
    </div>
  );
}
