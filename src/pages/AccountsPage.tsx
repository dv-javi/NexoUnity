import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import {
  Search, Plus, RefreshCw, ChevronDown, ChevronRight,
  CheckCircle2, Circle, Wifi, WifiOff,
  Terminal, X, Loader2, Star,
} from "lucide-react";
import { dbAccounts } from "@/lib/db";
import { useAuthStore, activeAccountId } from "@/stores/auth";
import { PROVIDER_ORGS, type ConnectionDef, type ProviderOrg } from "@/lib/providerCatalog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ipc } from "@/lib/ipc";
import { cn } from "@/lib/utils";
import type { DetectedProvider } from "@/types";

type FilterTab = "mine" | "all" | "connected" | "cloud" | "local" | "gateway";

// ── AccountsPage ───────────────────────────────────────────────────────────

export function AccountsPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterTab>("mine");
  const accountId = useAuthStore((s) => activeAccountId(s));
  const { data: mine = [] } = useQuery({
    queryKey: ["account", accountId, "providers"],
    queryFn: () => dbAccounts.providers(accountId!),
    enabled: !!accountId,
  });
  const toggleMine = useMutation({
    mutationFn: (orgId: string) =>
      dbAccounts.setProviders(accountId!, mine.includes(orgId) ? mine.filter((x) => x !== orgId) : [...mine, orgId]),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["account", accountId] }),
  });
  // undefined = closed, null = provider picker, ConnectionDef = that connection
  const [connecting, setConnecting] = useState<ConnectionDef | ProviderOrg | null | undefined>(undefined);

  const { data: detected = [], isLoading } = useQuery({
    queryKey: ["providers", "detected"],
    queryFn: () => ipc.providers.detect(),
    staleTime: 15_000,
  });

  const { mutate: refresh, isPending: refreshing } = useMutation({
    mutationFn: async () => ipc.providers.detect(),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["providers"] }),
  });

  const { data: keyIds = [] } = useQuery({
    queryKey: ["providers", "keys"],
    queryFn: () => ipc.providers.connectedKeys(),
  });

  const detectedMap: Record<string, DetectedProvider> = Object.fromEntries(detected.map((p) => [p.id, p]));
  for (const id of keyIds) {
    detectedMap[id] = { id, name: id, providerType: "api", detected: true, authMethod: "api_key" };
  }
  const connectedCount = Object.values(detectedMap).filter((d) => d.detected).length;

  const filteredOrgs = PROVIDER_ORGS.filter((org) => {
    const matchesSearch =
      search === "" ||
      org.displayName.toLowerCase().includes(search.toLowerCase()) ||
      org.connections.some((c) => c.label.toLowerCase().includes(search.toLowerCase()));

    const matchesFilter = (() => {
      if (filter === "all") return true;
      if (filter === "mine") return mine.length === 0 || mine.includes(org.id);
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
            <span className="label-industrial">{connectedCount} CONNECTED</span>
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
            onClick={() => setConnecting(null)}
            className="flex items-center gap-1.5 h-7 px-2.5 rounded text-xs transition-colors text-chrome hover:text-platinum hover:bg-white/[0.06]"
            style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)" }}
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

        <div className="flex items-center gap-1.5">
          {(["mine", "all", "connected", "cloud", "local", "gateway"] as FilterTab[]).map((tab) => (
            <button
              key={tab}
              onClick={() => setFilter(tab)}
              className={cn(
                "h-6 px-2.5 rounded text-2xs capitalize transition-all font-mono tracking-wide",
                filter === tab ? "text-platinum" : "text-muted hover:text-chrome"
              )}
              style={{
                background: filter === tab ? "rgba(255,255,255,0.08)" : "transparent",
                border: filter === tab ? "1px solid rgba(255,255,255,0.15)" : "1px solid transparent",
              }}
            >
              {tab === "mine" ? "MIS PROVEEDORES" : tab.toUpperCase()}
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
                onConnect={setConnecting}
                mine={mine.includes(org.id)}
                onToggleMine={accountId ? () => toggleMine.mutate(org.id) : undefined}
              />
            </motion.div>
          ))}
        </div>

        <div className="mx-5 mb-5 px-4 py-3 rounded" style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.04)" }}>
          <p className="text-2xs text-muted leading-relaxed">
            <span className="text-chrome font-medium">Credential security —</span>{" "}
            API keys are stored exclusively in macOS Keychain. Nexo Unity never writes
            secrets to disk. OAuth tokens for CLI tools are managed by their respective tools.
          </p>
        </div>
      </ScrollArea>

      <ConnectDialog
        target={connecting}
        detectedMap={detectedMap}
        onPick={setConnecting}
        onClose={() => setConnecting(undefined)}
      />
    </div>
  );
}

// ── Provider Card ──────────────────────────────────────────────────────────

function ProviderCard({
  org, detectedMap, onConnect, mine, onToggleMine,
}: {
  org: ProviderOrg;
  detectedMap: Record<string, DetectedProvider>;
  onConnect: (c: ConnectionDef | ProviderOrg) => void;
  mine: boolean;
  onToggleMine?: () => void;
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
          ? "1px solid rgba(255,255,255,0.14)"
          : "1px solid rgba(255,255,255,0.06)",
      }}
    >
      {/* Card header */}
      <div className="flex items-center justify-between p-4">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div
            className={cn("status-dot flex-shrink-0", isAnyConnected ? "status-dot-connected" : "status-dot-inactive")}
          />

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-platinum">{org.displayName}</span>
              <span
                className="font-mono text-2xs px-1.5 py-px rounded"
                style={{
                  background: "rgba(255,255,255,0.05)",
                  color: "#6B6B6B",
                  border: "1px solid rgba(255,255,255,0.08)",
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

        <div className="flex items-center gap-1.5 flex-shrink-0">
          {onToggleMine && (
            <button
              onClick={onToggleMine}
              title={mine ? "Quitar de mi cuenta" : "Añadir a mi cuenta"}
              className="w-6 h-6 flex items-center justify-center rounded transition-colors hover:bg-white/[0.04]"
            >
              <Star size={11} className={mine ? "text-platinum fill-current" : "text-muted"} />
            </button>
          )}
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
              onClick={() => onConnect(org)}
              className="text-xs px-2.5 py-1 rounded transition-colors text-muted hover:text-chrome hover:bg-white/[0.04]"
              style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}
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
                  <ConnectionStatus detected={isDetected} type={conn.type} onClick={() => onConnect(conn)} />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Connection type quick view */}
      {!expanded && (
        <div className="flex items-center gap-2 px-4 pb-3">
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
    oauth: "OAUTH", api_key: "API KEY", cli: "CLI", local: "LOCAL",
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

function ConnectionStatus({ detected, type, onClick }: { detected: boolean; type: ConnectionDef["type"]; onClick: () => void }) {
  if (type === "local") {
    return (
      <button
        onClick={onClick}
        className="w-6 h-6 flex items-center justify-center rounded text-muted hover:text-chrome transition-colors hover:bg-white/[0.04]"
        title="Check connection"
      >
        {detected ? <Wifi size={10} /> : <WifiOff size={10} />}
      </button>
    );
  }
  if (detected) {
    return (
      <button onClick={onClick} className="text-2xs px-2 py-px rounded text-muted hover:text-chrome transition-colors">
        Manage
      </button>
    );
  }
  return (
    <button
      onClick={onClick}
      className="text-2xs px-2 py-px rounded transition-colors"
      style={{ background: "rgba(255,255,255,0.04)", color: "#6B6B6B", border: "1px solid rgba(255,255,255,0.06)" }}
    >
      Connect
    </button>
  );
}

// ── Connect dialog ─────────────────────────────────────────────────────────

const LOCAL_STATUS_ID: Record<string, string> = { ollama: "ollama", "omni-route": "omni-route" };

function ConnectDialog({
  target, detectedMap, onPick, onClose,
}: {
  target: ConnectionDef | ProviderOrg | null | undefined;
  detectedMap: Record<string, DetectedProvider>;
  onPick: (c: ConnectionDef) => void;
  onClose: () => void;
}) {
  return (
    <Dialog.Root open={target !== undefined} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/70" />
        <Dialog.Content
          className="fixed left-1/2 top-1/2 z-50 w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-lg p-5 outline-none"
          style={{ background: "#0A0A0A", border: "1px solid rgba(255,255,255,0.1)" }}
        >
          <div className="flex items-center justify-between mb-4">
            <Dialog.Title className="text-sm font-medium text-platinum">
              {target ? ("connections" in target ? `Conectar ${target.displayName}` : target.label) : "Conectar proveedor"}
            </Dialog.Title>
            <Dialog.Close className="text-muted hover:text-chrome" aria-label="Cerrar">
              <X size={13} />
            </Dialog.Close>
          </div>
          <Dialog.Description className="sr-only">Conectar un proveedor de IA</Dialog.Description>
          {target === null ? (
            <div className="flex flex-col gap-1 max-h-[360px] overflow-y-auto">
              {PROVIDER_ORGS.flatMap((org) => org.connections.map((c) => ({ org, c }))).map(({ org, c }) => (
                <button
                  key={c.id}
                  onClick={() => onPick(c)}
                  className="flex items-center justify-between px-3 py-2 rounded text-left hover:bg-white/[0.04]"
                >
                  <span className="flex items-center gap-2 text-xs text-chrome">
                    <span className="text-muted">{c.icon}</span>
                    {org.displayName} · {c.label}
                  </span>
                  {detectedMap[c.id]?.detected && <CheckCircle2 size={11} className="text-success" />}
                </button>
              ))}
            </div>
          ) : target && "connections" in target ? (
            <div className="flex flex-col">
              {target.connections.map((c, i) => (
                <div key={c.id}>
                  {i > 0 && (
                    <div className="flex items-center gap-3 my-4">
                      <div className="flex-1 h-px bg-white/[0.08]" />
                      <span className="text-2xs text-muted">o con {c.label}</span>
                      <div className="flex-1 h-px bg-white/[0.08]" />
                    </div>
                  )}
                  <ConnectBody conn={c} detected={detectedMap[c.id]} onDone={onClose} />
                </div>
              ))}
            </div>
          ) : target ? (
            <ConnectBody key={target.id} conn={target} detected={detectedMap[target.id]} onDone={onClose} />
          ) : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function ConnectBody({
  conn, detected, onDone,
}: {
  conn: ConnectionDef;
  detected?: DetectedProvider;
  onDone: () => void;
}) {
  const qc = useQueryClient();
  const [key, setKey] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const isConnected = detected?.detected ?? false;
  const isCli = conn.type === "cli" || conn.type === "oauth";
  const installed = isCli ? !!detected?.path : true;
  const refresh = () => qc.invalidateQueries({ queryKey: ["providers"] });

  const action = useMutation({
    mutationFn: async (kind: "save" | "remove" | "login" | "check" | "signin") => {
      if (kind === "signin") return ipc.providers.connectOpenRouter();
      if (kind === "save") return ipc.providers.connectApiKey(conn.id, key);
      if (kind === "remove") return ipc.providers.disconnect(conn.id);
      if (kind === "login") return ipc.providers.openCliLogin(conn.id);
      const st = await ipc.providers.getStatus(LOCAL_STATUS_ID[conn.id] ?? conn.id);
      return { ok: st.reachable, error: st.reachable ? null : (st.error ?? "No responde") };
    },
    onSuccess: (r, kind) => {
      setKey("");
      if (!r.ok) return setMessage({ ok: false, text: r.error ?? "Error desconocido" });
      refresh();
      if (kind === "save" || kind === "remove" || kind === "signin") return onDone();
      setMessage({
        ok: true,
        text: kind === "login"
          ? "Se abrió Terminal: inicia sesión con tu cuenta en el navegador que aparece y pulsa Refresh."
          : "Servidor local encontrado.",
      });
    },
    onError: (e) => setMessage({ ok: false, text: String(e) }),
  });
  const busy = action.isPending;

  const btn = "h-8 px-3 rounded text-xs transition-colors disabled:opacity-40 flex items-center gap-1.5";
  const primary = { background: "#F2F2F2", color: "#000" };
  const ghost = { border: "1px solid rgba(255,255,255,0.1)", color: "#B8B8B8" };

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-muted leading-relaxed">
        {conn.type === "api_key" && !conn.signIn && "La clave se comprueba con el proveedor y se guarda solo en el Llavero de macOS."}
        {isCli && (!installed
          ? "Para iniciar sesión con tu cuenta, primero instala la herramienta oficial en Terminal y pulsa Refresh:"
          : isConnected
            ? "Sesión iniciada con tu cuenta (OAuth). Puedes volver a iniciar sesión con otra."
            : "Inicia sesión con tu cuenta (OAuth). Se usa tu plan, sin API key.")}
        {conn.signIn && "Inicia sesión con tu cuenta y autoriza a Nexo Unity; la clave se crea sola y se guarda en el Llavero."}
        {conn.type === "local" && "Nexo comprueba si el servidor local está en marcha."}
      </p>

      {conn.signIn && (
        <button
          className="h-9 rounded text-xs flex items-center justify-center gap-1.5 disabled:opacity-40"
          style={{ background: "#F2F2F2", color: "#000" }}
          disabled={busy}
          onClick={() => action.mutate("signin")}
        >
          {busy && <Loader2 size={11} className="animate-spin" />} Iniciar sesión con OpenRouter
        </button>
      )}
      {conn.signIn && <p className="text-2xs text-muted text-center">o pega una API key</p>}
      {isCli && !installed && (
        <code className="block font-mono text-2xs px-3 py-2 rounded text-chrome select-all" style={{ background: "#050505", border: "1px solid rgba(255,255,255,0.06)" }}>
          {conn.instructions}
        </code>
      )}
      {conn.type === "api_key" && (
        <>
          <input
            type="password"
            autoFocus
            value={key}
            onChange={(e) => setKey(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && key && action.mutate("save")}
            placeholder={isConnected ? "Nueva API key para reemplazar la actual" : "Pega tu API key"}
            className="h-8 px-3 rounded text-xs text-platinum placeholder:text-muted outline-none font-mono"
            style={{ background: "#050505", border: "1px solid rgba(255,255,255,0.1)" }}
          />
          <p className="text-2xs text-muted">{conn.instructions}</p>
        </>
      )}
      {conn.type === "local" && <p className="text-2xs text-muted">{conn.instructions}</p>}

      {message && (
        <p className="text-2xs" style={{ color: message.ok ? "#22C55E" : "#EF4444" }}>{message.text}</p>
      )}

      <div className="flex items-center justify-end gap-2 pt-1">
        {conn.type === "api_key" && isConnected && (
          <button className={btn} style={ghost} disabled={busy} onClick={() => action.mutate("remove")}>
            Desconectar
          </button>
        )}
        {conn.type === "api_key" && (
          <button className={btn} style={primary} disabled={busy || !key.trim()} onClick={() => action.mutate("save")}>
            {busy && <Loader2 size={11} className="animate-spin" />} Verificar y guardar
          </button>
        )}
        {isCli && installed && (
          <button className={btn} style={primary} disabled={busy} onClick={() => action.mutate("login")}>
            <Terminal size={11} /> Iniciar sesión con tu cuenta
          </button>
        )}
        {conn.type === "local" && (
          <button className={btn} style={primary} disabled={busy} onClick={() => action.mutate("check")}>
            {busy && <Loader2 size={11} className="animate-spin" />} Comprobar conexión
          </button>
        )}
      </div>
    </div>
  );
}
