import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { RefreshCw, Terminal, CheckCircle2, XCircle, FolderOpen, Plus, Trash2, Globe } from "lucide-react";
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
  const [adding, setAdding] = useState(false);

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
        <div className="flex items-center gap-2">
        <button
          onClick={() => refetch()}
          disabled={isFetching}
          className="flex items-center gap-1.5 h-7 px-2.5 rounded text-xs text-muted hover:text-chrome transition-colors hover:bg-white/[0.04]"
          style={{ border: "1px solid rgba(255,255,255,0.06)" }}
        >
          <RefreshCw size={11} className={isFetching ? "animate-spin" : ""} />
          Scan
        </button>
        <button
          onClick={() => setAdding((a) => !a)}
          className="flex items-center gap-1.5 h-7 px-2.5 rounded text-xs text-chrome hover:text-platinum transition-colors hover:bg-white/[0.06]"
          style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)" }}
        >
          <Plus size={11} />
          Add Server
        </button>
        </div>
      </div>

      {adding && <AddServerForm onDone={() => setAdding(false)} />}

      {isLoading ? (
        <div className="flex-1 flex items-center justify-center">
          <span className="label-industrial">SCANNING FOR MCP SERVERS…</span>
        </div>
      ) : servers.length === 0 ? (
        <EmptyState onAdd={() => setAdding(true)} />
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
  const qc = useQueryClient();
  const remove = useMutation({
    mutationFn: () => ipc.mcp.remove(s.name),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["mcp"] }),
  });
  const isUrl = /^https?:\/\//.test(s.command);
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
        {isUrl ? <Globe size={13} className="flex-shrink-0 text-muted" /> : <Terminal size={13} className="flex-shrink-0 text-muted" />}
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
        {s.editable && (
          <button
            onClick={() => remove.mutate()}
            disabled={remove.isPending}
            title="Quitar servidor"
            className="w-6 h-6 flex items-center justify-center rounded text-muted hover:text-chrome hover:bg-white/[0.04]"
          >
            <Trash2 size={11} />
          </button>
        )}
      </div>
    </div>
  );
}

function EmptyState({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="flex-1 flex items-center justify-center p-6">
      <div className="flex flex-col items-center gap-4 max-w-sm text-center">
        <h2 className="text-base font-semibold text-platinum">Sin servidores MCP</h2>
        <p className="text-sm text-muted leading-relaxed">
          Añade uno aquí. Nexo también muestra los que tengas en Claude Desktop y Claude Code.
        </p>
        <button
          onClick={onAdd}
          className="flex items-center gap-1.5 h-8 px-3 rounded text-xs"
          style={{ background: "#F2F2F2", color: "#000" }}
        >
          <Plus size={11} /> Añadir servidor MCP
        </button>
      </div>
    </div>
  );
}

function AddServerForm({ onDone }: { onDone: () => void }) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const add = useMutation({
    mutationFn: () => ipc.mcp.add(name, target),
    onSuccess: (r) => {
      if (!r.ok) return;
      qc.invalidateQueries({ queryKey: ["mcp"] });
      onDone();
    },
  });
  const field = "h-8 px-3 rounded text-xs text-platinum placeholder:text-muted outline-none font-mono";
  const fieldStyle = { background: "#050505", border: "1px solid rgba(255,255,255,0.1)" };
  const error = add.data && !add.data.ok ? add.data.error : add.error ? String(add.error) : null;
  return (
    <form
      onSubmit={(e) => { e.preventDefault(); add.mutate(); }}
      className="flex-shrink-0 flex flex-col gap-2 px-5 py-4"
      style={{ borderBottom: "1px solid rgba(255,255,255,0.05)" }}
    >
      <div className="flex items-center gap-2">
        <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="nombre" className={field + " w-40"} style={fieldStyle} />
        <input value={target} onChange={(e) => setTarget(e.target.value)} placeholder="npx -y @modelcontextprotocol/server-filesystem ~/Documents  ·  o  https://…/mcp" className={field + " flex-1"} style={fieldStyle} />
        <button
          type="submit"
          disabled={!name.trim() || !target.trim() || add.isPending}
          className="h-8 px-3 rounded text-xs disabled:opacity-40"
          style={{ background: "#F2F2F2", color: "#000" }}
        >
          Guardar
        </button>
      </div>
      {error && <p className="text-2xs" style={{ color: "#EF4444" }}>{error}</p>}
    </form>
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
