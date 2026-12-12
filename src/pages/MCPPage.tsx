import { useQuery } from "@tanstack/react-query";
import { RefreshCw, Terminal, CheckCircle2, XCircle, FolderOpen } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ipc } from "@/lib/ipc";
import type { McpServer } from "@/lib/ipc";

export function MCPPage() {
  const { data: servers = [], isLoading, refetch, isFetching } = useQuery({
    queryKey: ["mcp", "servers"],
    queryFn: () => ipc.mcp.listServers(),
    staleTime: 15_000,
  });

  const reachable = servers.filter((s) => s.reachable).length;

  return (
    <div className="flex flex-col h-full" style={{ background: "#000000" }}>
      {/* Header */}
      <div
        className="flex-shrink-0 flex items-center justify-between px-5"
        style={{ height: 44, borderBottom: "1px solid rgba(255,255,255,0.05)" }}
      >
        <div className="flex items-center gap-3">
          <span className="text-sm font-medium text-platinum">MCP Manager</span>
          <span className="module-id">MODULE 09</span>
          {!isLoading && (
            <span className="label-industrial">
              {reachable}/{servers.length} REACHABLE
            </span>
          )}
        </div>
        <button
          onClick={() => refetch()}
          disabled={isFetching}
          className="flex items-center gap-1.5 h-7 px-2.5 rounded text-xs text-muted hover:text-chrome transition-colors hover:bg-white/[0.04]"
          style={{ border: "1px solid rgba(255,255,255,0.06)" }}
        >
          <RefreshCw size={11} className={isFetching ? "animate-spin" : ""} />
          Scan
        </button>
      </div>

      {isLoading ? (
        <div className="flex-1 flex items-center justify-center">
          <span className="label-industrial">SCANNING FOR MCP SERVERS…</span>
        </div>
      ) : servers.length === 0 ? (
        <EmptyState />
      ) : (
        <ScrollArea className="flex-1">
          <div className="p-5 flex flex-col gap-3">
            {/* Group by source file */}
            {groupBySource(servers).map(({ source, items }) => (
              <div key={source} className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <FolderOpen size={10} className="text-muted flex-shrink-0" />
                  <span
                    className="font-mono text-2xs truncate"
                    style={{ color: "rgba(255,255,255,0.25)" }}
                  >
                    {shortenPath(source)}
                  </span>
                  <div className="flex-1 h-px" style={{ background: "rgba(255,255,255,0.04)" }} />
                </div>
                {items.map((s) => <ServerCard key={s.id} server={s} />)}
              </div>
            ))}
          </div>
        </ScrollArea>
      )}
    </div>
  );
}

function ServerCard({ server: s }: { server: McpServer }) {
  return (
    <div
      className="flex items-center justify-between px-4 py-3 rounded-lg"
      style={{
        background: "#080808",
        border: s.reachable
          ? "1px solid rgba(255,255,255,0.1)"
          : "1px solid rgba(255,255,255,0.05)",
      }}
    >
      <div className="flex items-center gap-3 min-w-0">
        <Terminal size={13} className="flex-shrink-0 text-muted" />
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm text-platinum">{s.name}</span>
          </div>
          <div className="font-mono text-2xs mt-0.5 truncate" style={{ color: "rgba(255,255,255,0.25)" }}>
            {s.command}{s.args.length > 0 ? " " + s.args.join(" ") : ""}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 flex-shrink-0 ml-3">
        {s.reachable ? (
          <div className="flex items-center gap-1.5">
            <CheckCircle2 size={12} style={{ color: "#22C55E" }} />
            <span className="font-mono text-2xs" style={{ color: "#22C55E" }}>AVAILABLE</span>
          </div>
        ) : (
          <div className="flex items-center gap-1.5">
            <XCircle size={12} style={{ color: "rgba(239,68,68,0.6)" }} />
            <span className="font-mono text-2xs" style={{ color: "rgba(239,68,68,0.6)" }}>NOT FOUND</span>
          </div>
        )}
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex-1 flex items-center justify-center p-6">
      <div className="flex flex-col items-center gap-5 max-w-sm text-center">
        <div
          className="font-mono text-6xl font-bold select-none"
          style={{ color: "rgba(255,255,255,0.04)", letterSpacing: "-0.02em" }}
        >
          09
        </div>
        <div className="flex flex-col gap-2">
          <h2 className="text-base font-semibold text-platinum">No MCP servers found</h2>
          <p className="text-sm text-muted leading-relaxed">
            Configure MCP servers in Claude Desktop's config file at{" "}
            <span className="font-mono text-chrome">
              ~/Library/Application Support/Claude/claude_desktop_config.json
            </span>
          </p>
        </div>
        <div
          className="w-full px-4 py-3 rounded text-left"
          style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)" }}
        >
          <p className="font-mono text-2xs leading-relaxed" style={{ color: "rgba(255,255,255,0.3)" }}>
            {`{\n  "mcpServers": {\n    "my-server": {\n      "command": "node",\n      "args": ["path/to/server.js"]\n    }\n  }\n}`}
          </p>
        </div>
      </div>
    </div>
  );
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function groupBySource(servers: McpServer[]) {
  const map = new Map<string, McpServer[]>();
  for (const s of servers) {
    if (!map.has(s.source)) map.set(s.source, []);
    map.get(s.source)!.push(s);
  }
  return Array.from(map.entries()).map(([source, items]) => ({ source, items }));
}

function shortenPath(p: string): string {
  const home = p.match(/^\/Users\/([^/]+)/)?.[0];
  return home ? p.replace(home, "~") : p;
}
