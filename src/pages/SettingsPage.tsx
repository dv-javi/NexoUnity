import { Avatar } from "@/components/auth/Avatar";
import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getVersion } from "@tauri-apps/api/app";
import { arch } from "@tauri-apps/plugin-os";
import { Download, Loader2, RefreshCw, CheckCircle2 } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { useBootStore, type BootMode } from "@/stores/bootStore";
import { useAuthStore, activeAccountId } from "@/stores/auth";
import { useAppStore } from "@/stores/app";
import { useSignOut } from "@/components/auth/useSignOut";
import { BrandWordmark } from "@/components/ui/brand-wordmark";
import { PROVIDER_ORGS } from "@/lib/providerCatalog";
import { dbAccounts } from "@/lib/db";
import { cn } from "@/lib/utils";
import { ipc } from "@/lib/ipc";

const SECTIONS = [
  { id: "general", label: "General" },
  { id: "updates", label: "Actualizaciones" },
  { id: "account", label: "Cuenta" },
  { id: "security", label: "Seguridad" },
  { id: "about", label: "Acerca de" },
] as const;

const BOOT_LABELS: Record<BootMode, string> = { cinematic: "Completa", fast: "Rápida", instant: "Sin animación" };

export function SettingsPage() {
  const [active, setActive] = useState<string>("general");
  const jump = (id: string) => {
    setActive(id);
    document.getElementById(`settings-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="flex h-full">
      <div className="w-44 flex flex-col flex-shrink-0" style={{ borderRight: "1px solid rgba(255,255,255,0.05)" }}>
        <div className="px-4 h-11 flex items-center border-b border-white/[0.05]">
          <span className="text-xs font-semibold text-white/35 tracking-wider uppercase">Ajustes</span>
        </div>
        <nav className="p-1.5 space-y-0.5">
          {SECTIONS.map((s) => (
            <button
              key={s.id}
              onClick={() => jump(s.id)}
              className={cn(
                "w-full flex items-center h-7 px-2.5 rounded text-sm transition-colors text-left",
                active === s.id ? "text-platinum bg-white/[0.06]" : "text-muted hover:text-silver hover:bg-white/[0.04]",
              )}
            >
              {s.label}
            </button>
          ))}
        </nav>
      </div>

      <div className="flex-1 flex flex-col overflow-hidden">
        <ScrollArea className="flex-1">
          <div className="p-6 max-w-xl space-y-8 pb-24">
            <GeneralSection />
            <UpdatesSection />
            <AccountSection />
            <SecuritySection />
            <AboutSection />
          </div>
        </ScrollArea>
      </div>
    </div>
  );
}

// ── Layout helpers ─────────────────────────────────────────────────────────

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={`settings-${id}`} className="space-y-4 scroll-mt-6">
      <h2 className="text-xs font-semibold text-muted uppercase tracking-wider">{title}</h2>
      <div className="rounded-xl p-5 space-y-5" style={{ background: "rgba(255,255,255,0.025)", border: "1px solid rgba(255,255,255,0.055)" }}>
        {children}
      </div>
    </section>
  );
}

function Row({ title, hint, children }: { title: string; hint?: string; children?: ReactNode }) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-silver">{title}</p>
      {hint && <p className="text-2xs text-muted">{hint}</p>}
      {children}
    </div>
  );
}

function Btn({ onClick, disabled, children, primary }: { onClick: () => void; disabled?: boolean; children: ReactNode; primary?: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "mt-1.5 h-7 px-3 rounded text-xs transition-all inline-flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed",
        primary ? "text-black" : "bg-white/[0.06] text-silver border border-white/[0.1] hover:bg-white/[0.1]",
      )}
      style={primary ? { background: "#F2F2F2" } : undefined}
    >
      {children}
    </button>
  );
}

// ── Sections ───────────────────────────────────────────────────────────────

function GeneralSection() {
  const { mode, setMode, notch, setNotch } = useBootStore();
  const [replaying, setReplaying] = useState(false);

  return (
    <Section id="general" title="General">
      <Row title="Animación de inicio" hint="Lo que ves al abrir Nexo Unity.">
        <div className="flex gap-2 mt-2">
          {(["cinematic", "fast", "instant"] as BootMode[]).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={cn(
                "flex-1 py-1.5 px-2 rounded-lg text-xs transition-all",
                mode === m
                  ? "bg-white/[0.1] text-platinum border border-white/[0.15]"
                  : "bg-white/[0.03] text-muted border border-white/[0.06] hover:bg-white/[0.06]",
              )}
            >
              {BOOT_LABELS[m]}
            </button>
          ))}
        </div>
      </Row>
      <Separator />
      <Row title="Notch" hint="Arriba en el centro de la pantalla: uso de tus planes, permisos que piden tus agentes y tus chats.">
        <Btn onClick={() => setNotch(!notch)}>{notch ? "Ocultar" : "Mostrar"}</Btn>
      </Row>
      <Separator />
      <Row title="Ver la animación otra vez">
        <Btn
          onClick={() => {
            setReplaying(true);
            ipc.window.replaySplash().finally(() => setReplaying(false));
          }}
          disabled={mode === "instant" || replaying}
        >
          Reproducir
        </Btn>
      </Row>
    </Section>
  );
}

function UpdatesSection() {
  const qc = useQueryClient();
  const { data: version } = useQuery({ queryKey: ["app", "version"], queryFn: getVersion, staleTime: Infinity });
  // Same query as the update banner, so both stay in sync.
  const check = useQuery({
    queryKey: ["updater", "check"],
    queryFn: () => ipc.updater.check(),
    retry: false,
  });
  const [checkedNow, setCheckedNow] = useState(false);
  const install = useMutation({ mutationFn: () => ipc.updater.install() });

  const update = check.data;
  const status = check.isFetching
    ? "Buscando actualizaciones…"
    : check.error
      ? `No se pudo comprobar: ${String(check.error)}`
      : update
        ? `Nexo Unity ${update.version} está disponible.`
        : checkedNow
          ? "Tienes la última versión."
          : "Nexo Unity busca actualizaciones al abrirse y cada 6 horas.";

  return (
    <Section id="updates" title="Actualizaciones">
      <Row title={`Versión instalada: ${version ?? "…"}`} hint={status}>
        <div className="flex items-center gap-2">
          <Btn
            onClick={() => {
              setCheckedNow(true);
              void qc.invalidateQueries({ queryKey: ["updater", "check"] });
            }}
            disabled={check.isFetching || install.isPending}
          >
            {check.isFetching ? <Loader2 size={11} className="animate-spin" /> : <RefreshCw size={11} />}
            Buscar actualizaciones
          </Btn>
          {update && (
            <Btn primary onClick={() => install.mutate()} disabled={install.isPending}>
              {install.isPending ? <Loader2 size={11} className="animate-spin" /> : <Download size={11} />}
              {install.isPending ? "Instalando…" : "Actualizar y reiniciar"}
            </Btn>
          )}
          {!update && checkedNow && !check.isFetching && !check.error && (
            <CheckCircle2 size={13} className="mt-1.5 text-success" />
          )}
        </div>
        {update?.notes && <p className="text-2xs text-muted whitespace-pre-line mt-2">{update.notes}</p>}
        {install.error && <p className="text-2xs mt-2" style={{ color: "#EF4444" }}>{String(install.error)}</p>}
      </Row>
    </Section>
  );
}

function AccountSection() {
  const qc = useQueryClient();
  const { user, guest } = useAuthStore();
  const accountId = useAuthStore((s) => activeAccountId(s));
  const setActiveSection = useAppStore((s) => s.setActiveSection);
  const signOut = useSignOut();
  const { data: mine = [] } = useQuery({
    queryKey: ["account", accountId, "providers"],
    queryFn: () => dbAccounts.providers(accountId!),
    enabled: !!accountId,
  });
  const names = PROVIDER_ORGS.filter((o) => mine.includes(o.id)).map((o) => o.displayName);
  const repick = useMutation({
    mutationFn: () => dbAccounts.setProviders(accountId!, []),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["account", accountId] }),
  });

  return (
    <Section id="account" title="Cuenta">
      {user && <Avatar user={user} className="w-12 h-12 text-[28px] mb-3" />}
      <Row
        title={user ? (user.name ?? user.email ?? "Tu cuenta") : guest ? "Invitado" : "Sin sesión"}
        hint={user ? (user.name ? user.email ?? undefined : undefined) : guest ? "Tus datos se guardan solo en este Mac." : undefined}
      >
        <Btn onClick={() => void signOut()}>{guest ? "Iniciar sesión con una cuenta" : "Cerrar sesión"}</Btn>
      </Row>
      <Separator />
      <Row title="Mis proveedores" hint={names.length ? names.join(" · ") : "Ninguno seleccionado"}>
        <div className="flex gap-2">
          <Btn onClick={() => setActiveSection("accounts")}>Conectar proveedores</Btn>
          <Btn onClick={() => repick.mutate()} disabled={!accountId}>Volver a elegir</Btn>
        </div>
      </Row>
    </Section>
  );
}

function SecuritySection() {
  const qc = useQueryClient();
  const { data: keys = [] } = useQuery({ queryKey: ["providers", "keys"], queryFn: ipc.providers.connectedKeys });
  const remove = useMutation({
    mutationFn: (id: string) => ipc.providers.disconnect(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["providers"] }),
  });
  const label = (id: string) => {
    for (const o of PROVIDER_ORGS) {
      const c = o.connections.find((c) => c.id === id.split(":")[0]);
      if (c) return `${o.displayName} · ${c.label}`;
    }
    return id;
  };

  return (
    <Section id="security" title="Seguridad">
      <Row
        title="API keys guardadas"
        hint="Se guardan solo en el Llavero de macOS; Nexo nunca las escribe en disco ni las muestra."
      >
        {keys.length === 0 ? (
          <p className="text-2xs text-muted">No hay ninguna.</p>
        ) : (
          <div className="flex flex-col gap-1.5 mt-1">
            {keys.map((id) => (
              <div key={id} className="flex items-center justify-between text-xs text-silver">
                <span>{label(id)}</span>
                <button
                  onClick={() => remove.mutate(id)}
                  disabled={remove.isPending}
                  className="text-2xs text-muted hover:text-chrome disabled:opacity-40"
                >
                  Borrar
                </button>
              </div>
            ))}
          </div>
        )}
      </Row>
    </Section>
  );
}

function AboutSection() {
  const { data: version } = useQuery({ queryKey: ["app", "version"], queryFn: getVersion, staleTime: Infinity });
  const cpu = (() => {
    try {
      return arch();
    } catch {
      return "";
    }
  })();

  return (
    <Section id="about" title="Acerca de Nexo Unity">
      <div className="flex items-start gap-4">
        <img src="/assets/nexo-n-mark.png" alt="Nexo" width={40} height={40} className="flex-shrink-0 object-contain" draggable={false} />
        <div className="space-y-2">
          <BrandWordmark width={160} variant="gradient" />
          <p className="text-xs text-muted">Universal AI Agent Orchestration Platform</p>
          <div className="flex items-center gap-2 mt-1.5">
            {version && <Badge variant="outline">v{version}</Badge>}
            {cpu && <Badge variant="outline">{cpu === "aarch64" ? "Apple Silicon" : "Intel"}</Badge>}
          </div>
        </div>
      </div>
      <Separator />
      <div className="grid grid-cols-2 gap-4 text-xs">
        <InfoRow label="Ecosistema" value="Nexo Environment" />
        <InfoRow label="macOS mínimo" value="13.0 Ventura" />
      </div>
    </Section>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-0.5">
      <p className="text-muted">{label}</p>
      <p className="text-silver font-medium">{value}</p>
    </div>
  );
}
