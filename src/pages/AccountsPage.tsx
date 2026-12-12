import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import { Search, RefreshCw, Plus, X, Loader2, Star, KeyRound, Server } from "lucide-react";
import { dbAccounts } from "@/lib/db";
import { useAuthStore, activeAccountId } from "@/stores/auth";
import { PROVIDER_ORGS, type ConnectionDef, type ProviderOrg } from "@/lib/providerCatalog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useUsage } from "@/components/usage/UsageMeter";
import { ipc } from "@/lib/ipc";
import { open as openUrl } from "@tauri-apps/plugin-shell";
import { cn } from "@/lib/utils";
import type { DetectedProvider, ProviderAccount, ProviderUsage } from "@/types";

const MAX = 5;
/** Cuentas = sign in with your account; API keys = paste a key; Local = servers on this Mac. */
type Mode = "mine" | "accounts" | "keys" | "local";
const MODES: { id: Mode; label: string; hint: string }[] = [
  { id: "mine", label: "Mis cuentas", hint: "Todo lo que ya tienes conectado: cuentas, API keys y servidores locales. Desde aquí puedes añadir más." },
  { id: "accounts", label: "OAuth", hint: "Inicia sesión con tu cuenta y usa tu plan (Plus, Pro…). Hasta 5 cuentas por proveedor." },
  { id: "keys", label: "API key", hint: "Pago por uso con una clave de la consola del proveedor. Se guardan solo en el Llavero. Hasta 5 por proveedor." },
  { id: "local", label: "Local", hint: "Modelos que corren en este Mac, sin internet ni cuenta." },
];

const accountConnOf = (org: ProviderOrg) => org.connections.find((c) => c.type === "oauth" || c.type === "cli");
const keyConnOf = (org: ProviderOrg) => org.connections.find((c) => c.type === "api_key");
const localConnOf = (org: ProviderOrg) => org.connections.find((c) => c.type === "local");
function inMode(org: ProviderOrg, mode: Mode) {
  if (mode === "mine") return true;
  if (mode === "accounts") return !!accountConnOf(org) || !!keyConnOf(org)?.signIn;
  if (mode === "keys") return !!keyConnOf(org);
  return !!localConnOf(org);
}
const ACCOUNT_BRAND: Record<string, string> = {
  "claude-code": "Claude", codex: "ChatGPT", "gemini-cli": "Google", openrouter: "OpenRouter", "qwen-code": "Qwen", augment: "Augment",
};
const LOCAL_STATUS_ID: Record<string, string> = { ollama: "ollama", "omni-route": "omni-route" };

/** Next Keychain slot for a key: the bare id first, then "<id>:<random>". */
function nextKeyId(base: string, keyIds: string[]) {
  return keyIds.includes(base) ? `${base}:${crypto.randomUUID().replace(/-/g, "").slice(0, 8)}` : base;
}

// ── Page ───────────────────────────────────────────────────────────────────

export function AccountsPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<Mode | null>(null);
  const [addingKey, setAddingKey] = useState<ConnectionDef | null>(null);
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

  const { data: detected = [] } = useQuery({ queryKey: ["providers", "detected"], queryFn: ipc.providers.detect, staleTime: 15_000 });
  const { data: keyIds = [] } = useQuery({ queryKey: ["providers", "keys"], queryFn: ipc.providers.connectedKeys });
  const { data: accounts = [], isFetching } = useQuery({ queryKey: ["providers", "accounts"], queryFn: ipc.providers.accounts });
  const { data: usage = [] } = useUsage();
  const detectedMap: Record<string, DetectedProvider> = Object.fromEntries(detected.map((p) => [p.id, p]));

  /** Whether the provider has something connected of this kind ("mine": of any kind). */
  const liveIn = (org: ProviderOrg, m: Mode): boolean => {
    if (m === "mine") return (["accounts", "keys", "local"] as Mode[]).some((k) => inMode(org, k) && liveIn(org, k));
    if (m === "local") return !!detectedMap[localConnOf(org)?.id ?? ""]?.detected;
    const acc = accountConnOf(org);
    const key = keyConnOf(org);
    const keys = !!key && keyIds.some((k) => k.split(":")[0] === key.id);
    if (m === "accounts") return accounts.some((a) => a.providerId === acc?.id) || (!!key?.signIn && keys);
    return keys;
  };
  // A provider already in use leaves its section and lives in "Mis cuentas".
  const used = PROVIDER_ORGS.filter((o) => liveIn(o, "mine"));
  const inTab = (o: ProviderOrg, m: Mode) => (m === "mine" ? liveIn(o, "mine") : inMode(o, m) && !used.includes(o));
  const counts = Object.fromEntries(MODES.map(({ id }) => [id, PROVIDER_ORGS.filter((o) => inTab(o, id)).length])) as Record<Mode, number>;
  const mode: Mode = picked ?? (used.length ? "mine" : "accounts");
  const setMode = setPicked;
  const q = search.toLowerCase();
  const visible = PROVIDER_ORGS.filter((o) => inTab(o, mode) && (!q || o.displayName.toLowerCase().includes(q)))
    // starred first
    .sort((x, y) => Number(mine.includes(y.id)) - Number(mine.includes(x.id)));
  const card = (org: ProviderOrg, i: number) => (
    <motion.div
      key={org.id}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: i * 0.02, duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
    >
      <ProviderCard
        org={org}
        mode={mode}
        accounts={accounts}
        keyIds={keyIds}
        usage={usage}
        detectedMap={detectedMap}
        mine={mine.includes(org.id)}
        onToggleMine={accountId ? () => toggleMine.mutate(org.id) : undefined}
        onAddKey={setAddingKey}
      />
    </motion.div>
  );

  return (
    <div className="flex flex-col h-full bg-black">
      <div className="flex-shrink-0 px-8 pt-6 border-b border-white/[0.06]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-lg font-semibold text-platinum tracking-tight">Proveedores</h1>
            <p className="text-xs text-muted mt-0.5">Conecta los modelos que usarán tus agentes.</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search size={12} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar…"
                className="h-8 w-48 pl-8 pr-3 rounded-lg text-xs text-platinum placeholder:text-muted outline-none bg-white/[0.03] border border-white/[0.07] focus:border-white/20"
              />
            </div>
            <button
              onClick={() => qc.invalidateQueries({ queryKey: ["providers"] })}
              title="Actualizar"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-muted hover:text-chrome hover:bg-white/[0.04] border border-white/[0.07]"
            >
              <RefreshCw size={12} className={isFetching ? "animate-spin" : ""} />
            </button>
          </div>
        </div>

        <div className="flex items-end gap-6 mt-5">
          {MODES.map((m) => (
            <button
              key={m.id}
              onClick={() => setMode(m.id)}
              className={cn(
                "relative pb-3 text-sm transition-colors flex items-center gap-2",
                mode === m.id ? "text-platinum" : "text-muted hover:text-chrome",
              )}
            >
              {m.label}
              {counts[m.id] > 0 && (
                <span className={cn("text-[10px] px-1.5 rounded-full tabular-nums", mode === m.id ? "bg-white text-black" : "bg-white/[0.08] text-muted")}>
                  {counts[m.id]}
                </span>
              )}
              {mode === m.id && <span className="absolute left-0 right-0 -bottom-px h-0.5 rounded-full bg-platinum" />}
            </button>
          ))}
        </div>
      </div>

      <ScrollArea className="flex-1">
        <div className="px-8 py-6 space-y-8">
          <p className="text-xs text-muted -mt-1">{MODES.find((m) => m.id === mode)!.hint}</p>
          <div className="grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))" }}>
            {visible.map(card)}
          </div>
          {visible.length === 0 && (
            <p className="text-xs text-muted">
              {q ? `Ningún proveedor coincide con «${search}».` : mode === "mine" ? "Aún no has conectado nada. Empieza en OAuth o API key." : "Ya usas todos los de esta sección: están en Mis cuentas."}
            </p>
          )}
        </div>
      </ScrollArea>

      <AddKeyDialog conn={addingKey} keyIds={keyIds} onClose={() => setAddingKey(null)} />
    </div>
  );
}

// ── Card ───────────────────────────────────────────────────────────────────

function ProviderCard({
  org, mode, accounts, keyIds, usage, detectedMap, mine, onToggleMine, onAddKey,
}: {
  org: ProviderOrg;
  mode: Mode;
  accounts: ProviderAccount[];
  keyIds: string[];
  usage: ProviderUsage[];
  detectedMap: Record<string, DetectedProvider>;
  mine: boolean;
  onToggleMine?: () => void;
  onAddKey: (c: ConnectionDef) => void;
}) {
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["providers"] });

  // Each mode shows only its own kind of connection.
  const all = mode === "mine";
  const accountConn = mode === "accounts" || all ? accountConnOf(org) : undefined;
  const keyConn = keyConnOf(org);
  const localConn = mode === "local" || all ? localConnOf(org) : undefined;
  const orgAccounts = accounts.filter((a) => a.providerId === accountConn?.id);
  const allKeys = keyConn ? keyIds.filter((k) => k.split(":")[0] === keyConn.id) : [];
  // OpenRouter sign-in creates keys, so they are its accounts.
  const orgKeys = all || mode === "keys" || (mode === "accounts" && keyConn?.signIn) ? allKeys : [];
  const brand = ACCOUNT_BRAND[accountConn?.id ?? keyConn?.id ?? ""] ?? org.displayName;

  const act = useMutation({
    mutationFn: async (op: { kind: "login" | "orLogin" | "logout" | "removeKey" | "check"; id?: string; slot?: string }) => {
      if (op.kind === "login") return ipc.providers.accountLogin(accountConn!.id);
      if (op.kind === "orLogin") return ipc.providers.connectOpenRouter(nextKeyId("openrouter", keyIds));
      if (op.kind === "logout") return ipc.providers.accountLogout(accountConn!.id, op.slot!);
      if (op.kind === "removeKey") return ipc.providers.disconnect(op.id!);
      const st = await ipc.providers.getStatus(LOCAL_STATUS_ID[localConn!.id] ?? localConn!.id);
      return { ok: st.reachable, error: st.reachable ? null : (st.error ?? "No responde") };
    },
    onMutate: () => setError(null),
    onSuccess: (r) => (r.ok ? refresh() : setError(r.error ?? "Error desconocido")),
    onError: (e) => setError(String(e)),
  });
  const pending = act.isPending ? act.variables?.kind : undefined;

  const total = orgAccounts.length + orgKeys.length;
  const live = total > 0 || (!!localConn && !!detectedMap[localConn.id]?.detected);
  const summary = localConn
    ? detectedMap[localConn.id]?.detected ? "Servidor local activo" : "Servidor local apagado"
    : total === 0
      ? "Sin conectar"
      : [orgAccounts.length && `${orgAccounts.length} ${orgAccounts.length === 1 ? "cuenta" : "cuentas"}`,
         orgKeys.length && `${orgKeys.length} ${orgKeys.length === 1 ? "API key" : "API keys"}`].filter(Boolean).join(" · ");

  return (
    <div
      className={cn(
        "h-full flex flex-col rounded-2xl border transition-colors",
        live ? "border-white/[0.12] bg-gradient-to-b from-white/[0.045] to-white/[0.015]" : "border-white/[0.06] bg-white/[0.015]",
      )}
    >
      {/* Header */}
      <div className="flex items-center gap-3 px-4 pt-4 pb-3">
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center text-sm font-semibold text-platinum flex-shrink-0"
          style={{ background: "linear-gradient(145deg, rgba(255,255,255,0.14), rgba(255,255,255,0.03))", border: "1px solid rgba(255,255,255,0.1)" }}
        >
          {org.displayName[0]}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-platinum truncate">{org.displayName}</span>
            {live && <span className="w-1.5 h-1.5 rounded-full bg-success flex-shrink-0" />}
          </div>
          <p className="text-2xs text-muted">{summary}</p>
        </div>
        <span className="text-[10px] uppercase tracking-wider text-muted px-1.5 py-0.5 rounded border border-white/[0.07]">
          {org.category === "local" ? "Local" : org.category === "gateway" ? "Gateway" : "Nube"}
        </span>
        {onToggleMine && (
          <button
            onClick={onToggleMine}
            title={mine ? "Quitar de mis proveedores" : "Añadir a mis proveedores"}
            className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-white/[0.05]"
          >
            <Star size={13} className={mine ? "text-platinum fill-current" : "text-muted"} />
          </button>
        )}
      </div>

      {/* Rows */}
      <div className="flex-1 px-2 space-y-0.5">
        {orgAccounts.map((a, i) => {
          const u = a.usage ?? (a.isDefault ? usage.find((x) => x.providerId === a.providerId) : undefined);
          const top = u?.windows.slice().sort((x, y) => y.usedPercent - x.usedPercent)[0];
          return (
            <Row
              key={a.slot}
              icon={<Initial text={a.email ?? brand} />}
              title={a.email ?? `Cuenta ${i + 1}`}
              subtitle={[a.isDefault ? "Principal" : `Cuenta ${i + 1}`, a.plan ?? u?.plan].filter(Boolean).join(" · ")}
              meter={top ? { pct: top.usedPercent, label: top.label } : undefined}
              busy={pending === "logout" && act.variables?.slot === a.slot}
              onRemove={() => act.mutate({ kind: "logout", slot: a.slot })}
              removeLabel="Cerrar sesión"
            />
          );
        })}
        {orgKeys.map((k, i) => {
          const u = k === "openrouter" ? usage.find((x) => x.providerId === "openrouter") : undefined;
          const top = u?.windows[0];
          return (
            <Row
              key={k}
              icon={<span className="w-7 h-7 rounded-full flex items-center justify-center bg-white/[0.05] text-muted"><KeyRound size={12} /></span>}
              title={`API key ${i + 1}`}
              subtitle={u?.spend ?? keyConn!.label}
              meter={top ? { pct: top.usedPercent, label: top.label } : undefined}
              busy={pending === "removeKey" && act.variables?.id === k}
              onRemove={() => act.mutate({ kind: "removeKey", id: k })}
              removeLabel="Borrar del Llavero"
            />
          );
        })}
        {localConn && (
          <Row
            icon={<span className="w-7 h-7 rounded-full flex items-center justify-center bg-white/[0.05] text-muted"><Server size={12} /></span>}
            title={localConn.label}
            subtitle={localConn.instructions}
          />
        )}
        {total === 0 && !localConn && (
          <p className="px-2 py-3 text-2xs text-muted">
            {mode === "accounts"
              ? `Inicia sesión con tu cuenta de ${brand}. Puedes añadir hasta ${MAX}.`
              : `Entra en la consola de ${org.displayName}, crea una clave y pégala aquí. Hasta ${MAX}.`}
          </p>
        )}
      </div>

      {error && <p className="px-4 pt-2 text-2xs" style={{ color: "#EF4444" }}>{error}</p>}
      {pending === "login" || pending === "orLogin" ? (
        <p className="px-4 pt-2 text-2xs text-muted">Termina el inicio de sesión en la página que se abrió…</p>
      ) : null}

      {/* Actions */}
      <div className="flex gap-2 p-4 pt-3">
        {accountConn && (
          <CardButton
            primary
            busy={pending === "login"}
            disabled={act.isPending || orgAccounts.length >= MAX}
            onClick={() => act.mutate({ kind: "login" })}
          >
            {orgAccounts.length ? `Otra cuenta de ${brand}` : `Continuar con ${brand}`}
          </CardButton>
        )}
        {keyConn?.signIn && (mode === "accounts" || all) && (
          <CardButton
            primary
            busy={pending === "orLogin"}
            disabled={act.isPending || orgKeys.length >= MAX}
            onClick={() => act.mutate({ kind: "orLogin" })}
          >
            {orgKeys.length ? "Otra cuenta" : `Continuar con ${brand}`}
          </CardButton>
        )}
        {keyConn && mode === "keys" && keyConn.keysUrl && (
          <CardButton primary onClick={() => void openUrl(keyConn.keysUrl!)}>
            Obtener API key
          </CardButton>
        )}
        {keyConn && (mode === "keys" || all) && (
          <CardButton disabled={act.isPending || orgKeys.length >= MAX} onClick={() => onAddKey(keyConn)}>
            <KeyRound size={12} /> Pegar API key
          </CardButton>
        )}
        {localConn && (
          <CardButton primary busy={pending === "check"} disabled={act.isPending} onClick={() => act.mutate({ kind: "check" })}>
            Comprobar conexión
          </CardButton>
        )}
      </div>
    </div>
  );
}

function Initial({ text }: { text: string }) {
  return (
    <span className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-medium text-platinum bg-white/[0.08] uppercase">
      {text[0]}
    </span>
  );
}

function Row({
  icon, title, subtitle, meter, busy, onRemove, removeLabel,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  meter?: { pct: number; label: string };
  busy?: boolean;
  onRemove?: () => void;
  removeLabel?: string;
}) {
  const pct = Math.round(meter?.pct ?? 0);
  return (
    <div className="group flex items-center gap-3 px-2 py-2 rounded-xl hover:bg-white/[0.03]">
      {icon}
      <div className="min-w-0 flex-1">
        <p className="text-xs text-chrome truncate">{title}</p>
        {subtitle && <p className="text-2xs text-muted truncate">{subtitle}</p>}
      </div>
      {meter && (
        <div className="w-20 flex-shrink-0" title={`${meter.label}: ${pct}%`}>
          <div className="flex justify-end text-[10px] text-muted tabular-nums mb-1">{pct}%</div>
          <div className="h-1 rounded-full bg-white/[0.08] overflow-hidden">
            <div
              className="h-full rounded-full"
              style={{ width: `${pct}%`, background: pct >= 90 ? "#EF4444" : pct >= 70 ? "#F59E0B" : "#E8E8E8" }}
            />
          </div>
        </div>
      )}
      {onRemove && (
        <button
          onClick={onRemove}
          disabled={busy}
          title={removeLabel}
          className="w-6 h-6 rounded-md flex items-center justify-center text-muted hover:text-chrome hover:bg-white/[0.06] opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
        >
          {busy ? <Loader2 size={11} className="animate-spin" /> : <X size={12} />}
        </button>
      )}
    </div>
  );
}

function CardButton({
  children, onClick, disabled, busy, primary,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  busy?: boolean;
  primary?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "h-9 px-3.5 rounded-full text-xs font-medium flex items-center justify-center gap-1.5 transition-all disabled:opacity-40 disabled:cursor-not-allowed",
        primary ? "flex-1 bg-[#F2F2F2] text-black hover:bg-white" : "text-chrome border border-white/[0.12] hover:bg-white/[0.06]",
      )}
    >
      {busy ? <Loader2 size={12} className="animate-spin" /> : primary && <Plus size={12} />}
      {children}
    </button>
  );
}

// ── Add API key ────────────────────────────────────────────────────────────

function AddKeyDialog({ conn, keyIds, onClose }: { conn: ConnectionDef | null; keyIds: string[]; onClose: () => void }) {
  const qc = useQueryClient();
  const [key, setKey] = useState("");
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: () => ipc.providers.connectApiKey(nextKeyId(conn!.id, keyIds), key),
    onSuccess: (r) => {
      if (!r.ok) return setError(r.error ?? "Error desconocido");
      void qc.invalidateQueries({ queryKey: ["providers"] });
      close();
    },
    onError: (e) => setError(String(e)),
  });
  const close = () => {
    setKey("");
    setError(null);
    onClose();
  };

  return (
    <Dialog.Root open={!!conn} onOpenChange={(o) => !o && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-2xl p-6 outline-none bg-[#0B0B0B] border border-white/[0.1]">
          <div className="flex items-center justify-between mb-1">
            <Dialog.Title className="text-sm font-medium text-platinum">Añadir API key · {conn?.label}</Dialog.Title>
            <Dialog.Close className="text-muted hover:text-chrome" aria-label="Cerrar"><X size={14} /></Dialog.Close>
          </div>
          <Dialog.Description className="text-2xs text-muted mb-4">
            Se comprueba con el proveedor y se guarda solo en el Llavero de macOS.
          </Dialog.Description>
          <input
            type="password"
            autoFocus
            value={key}
            onChange={(e) => setKey(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && key.trim() && save.mutate()}
            placeholder="Pega tu API key"
            className="w-full h-10 px-3 rounded-lg text-xs text-platinum placeholder:text-muted outline-none font-mono bg-black border border-white/[0.1] focus:border-white/25"
          />
          <p className="text-2xs text-muted mt-2">{conn?.instructions}</p>
          {error && <p className="text-2xs mt-2" style={{ color: "#EF4444" }}>{error}</p>}
          <button
            onClick={() => save.mutate()}
            disabled={save.isPending || !key.trim()}
            className="mt-5 w-full h-10 rounded-full text-xs font-medium flex items-center justify-center gap-1.5 bg-[#F2F2F2] text-black disabled:opacity-40"
          >
            {save.isPending && <Loader2 size={12} className="animate-spin" />} Verificar y guardar
          </button>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
