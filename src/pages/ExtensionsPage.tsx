import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { TerminalPanel } from "@/components/terminal/TerminalPanel";
import { cn } from "@/lib/utils";
import { Package, Terminal } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ipc } from "@/lib/ipc";

// ── Types ─────────────────────────────────────────────────────────────────────

interface InstalledTool {
  name: string;
  version: string | null;
  available: boolean;
  path: string | null;
}

// ── Queries ───────────────────────────────────────────────────────────────────

const TOOLS_TO_CHECK = [
  "repomix", "aider", "continue", "cody",
  "cursor", "sourcegraph", "codeium",
];

async function checkInstalledTools(): Promise<InstalledTool[]> {
  const results = await Promise.all(
    TOOLS_TO_CHECK.map(async (name) => {
      const status = await ipc.system.checkTool(name);
      return {
        name,
        version: status.version ?? null,
        available: status.available,
        path: status.path ?? null,
      };
    }),
  );
  return results;
}

// ── Component ─────────────────────────────────────────────────────────────────

export function ExtensionsPage() {
  const [tab, setTab] = useState<"terminal" | "tools">("terminal");
  const { data: tools = [], isLoading } = useQuery({
    queryKey: ["extensions", "tools"],
    queryFn: checkInstalledTools,
    staleTime: 60_000,
  });

  const installed = tools.filter((t) => t.available);
  const notInstalled = tools.filter((t) => !t.available);

  return (
    <div className="flex flex-col h-full" style={{ background: "#000000" }}>
      {/* Header */}
      <div
        className="flex-shrink-0 flex items-center justify-between px-5"
        style={{ height: 44, borderBottom: "1px solid rgba(255,255,255,0.05)" }}
      >
        <div className="flex items-center gap-3">
          <span className="text-sm font-medium text-platinum">Extensiones</span>
          <div className="flex items-center p-0.5 rounded-lg bg-white/[0.04] border border-white/[0.07]">
            {([["terminal", "Terminal"], ["tools", "Herramientas"]] as const).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={cn("h-7 px-3 rounded-md text-xs", tab === id ? "bg-white/[0.1] text-platinum" : "text-muted hover:text-chrome")}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {tab === "terminal" ? (
        <div className="flex-1 min-h-0 p-5">
          <TerminalPanel />
        </div>
      ) : (
      <ScrollArea className="flex-1">
        <div className="p-5 flex flex-col gap-6">

          {/* Installed tools */}
          <Section label="DETECTED TOOLS">
            {isLoading ? (
              <Scanning />
            ) : installed.length === 0 ? (
              <Empty label="No compatible tools detected on this system" />
            ) : (
              <div className="flex flex-col gap-2">
                {installed.map((t) => <ToolCard key={t.name} tool={t} />)}
              </div>
            )}
          </Section>

          {/* Not installed */}
          {!isLoading && notInstalled.length > 0 && (
            <Section label="NOT INSTALLED">
              <div className="flex flex-col gap-1.5">
                {notInstalled.map((t) => (
                  <div
                    key={t.name}
                    className="flex items-center justify-between px-4 py-2.5 rounded opacity-40"
                    style={{ background: "#080808", border: "1px solid rgba(255,255,255,0.04)" }}
                  >
                    <div className="flex items-center gap-2.5">
                      <Package size={12} className="text-muted" />
                      <span className="text-sm text-chrome">{t.name}</span>
                    </div>
                    <span className="font-mono text-2xs text-muted">NOT FOUND</span>
                  </div>
                ))}
              </div>
            </Section>
          )}

          {/* Extension engine preview */}
          <Section label="NEXO EXTENSION ENGINE">
            <div
              className="px-4 py-4 rounded-lg flex flex-col gap-3"
              style={{ background: "#080808", border: "1px solid rgba(255,255,255,0.05)" }}
            >
              <div className="flex items-center gap-3">
                <div
                  className="w-8 h-8 rounded flex items-center justify-center flex-shrink-0"
                  style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)" }}
                >
                  <Package size={14} className="text-muted" />
                </div>
                <div>
                  <span className="text-sm font-medium text-platinum">Extension Manifest System</span>
                  <p className="text-xs text-muted mt-0.5">
                    Versioned manifest format · sandboxed execution · capabilities API
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                {[
                  "Install extensions from npm or local paths",
                  "Per-extension permission scoping and sandboxing",
                  "Extension marketplace with verified packages",
                  "Live reload and hot-swap without restart",
                ].map((f) => (
                  <div key={f} className="flex items-center gap-2">
                    <div className="w-1 h-1 rounded-full flex-shrink-0" style={{ background: "rgba(255,255,255,0.15)" }} />
                    <span className="text-xs text-muted">{f}</span>
                  </div>
                ))}
              </div>
            </div>
          </Section>

        </div>
      </ScrollArea>
      )}
    </div>
  );
}

function ToolCard({ tool: t }: { tool: InstalledTool }) {
  return (
    <div
      className="flex items-center justify-between px-4 py-3 rounded-lg"
      style={{ background: "#080808", border: "1px solid rgba(255,255,255,0.1)" }}
    >
      <div className="flex items-center gap-3">
        <Terminal size={12} className="text-muted flex-shrink-0" />
        <div>
          <div className="flex items-center gap-2">
            <span className="text-sm text-platinum">{t.name}</span>
            {t.version && (
              <span className="font-mono text-2xs text-muted">{t.version}</span>
            )}
          </div>
          {t.path && (
            <span className="font-mono text-2xs mt-0.5 truncate max-w-[260px]" style={{ color: "rgba(255,255,255,0.2)" }}>
              {t.path}
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        <div className="status-dot status-dot-connected" />
        <span className="font-mono text-2xs" style={{ color: "#22C55E" }}>AVAILABLE</span>
      </div>
    </div>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <span className="label-industrial">{label}</span>
        <div className="flex-1 h-px" style={{ background: "rgba(255,255,255,0.04)" }} />
      </div>
      {children}
    </div>
  );
}

function Scanning() {
  return (
    <div className="flex items-center justify-center py-6">
      <span className="label-industrial">SCANNING SYSTEM…</span>
    </div>
  );
}

function Empty({ label }: { label: string }) {
  return (
    <div
      className="flex items-center justify-center py-6 rounded"
      style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.04)" }}
    >
      <span className="label-industrial" style={{ color: "rgba(255,255,255,0.15)" }}>
        {label.toUpperCase()}
      </span>
    </div>
  );
}
