import { useState, useRef, useEffect, useCallback } from "react";
import { motion } from "motion/react";
import { useQuery } from "@tanstack/react-query";
import { ArrowUp, Paperclip, FolderOpen, ChevronDown, History, Zap, Plug } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/stores/app";
import { ipc } from "@/lib/ipc";
import { useAuthStore } from "@/stores/auth";
import { useUsage, UsageBlock } from "@/components/usage/UsageMeter";
import type { NavSection } from "@/types";

function greeting(): string {
  const h = new Date().getHours();
  if (h < 6) return "Buenas noches";
  if (h < 13) return "Buenos días";
  if (h < 20) return "Buenas tardes";
  return "Buenas noches";
}

// ── HomePage ───────────────────────────────────────────────────────────────

export function HomePage() {
  return (
    <div className="relative flex flex-col h-full overflow-hidden bg-black">
      {/* soft top glow so the page has depth without decoration */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[420px]"
        style={{ background: "radial-gradient(60% 100% at 50% 0%, rgba(255,255,255,0.06) 0%, rgba(255,255,255,0) 70%)" }}
      />
      <div className="relative flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-[680px] px-6 pt-[12vh] pb-10 flex flex-col gap-9">
          <Hero />
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}>
            <Composer />
          </motion.div>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4, delay: 0.25 }} className="flex flex-col gap-9">
            <QuickAccess />
            <UsageOverview />
          </motion.div>
        </div>
      </div>
      <BottomStatusBar />
    </div>
  );
}

function Hero() {
  const user = useAuthStore((s) => s.user);
  const first = user?.name?.split(" ")[0];
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      className="flex flex-col items-center text-center gap-4"
    >
      <img src="/assets/nexo-n-mark.png" alt="" className="w-11 h-11 object-contain select-none" draggable={false} />
      <div className="space-y-1.5">
        <h1 className="text-[26px] leading-tight font-semibold tracking-tight text-platinum">
          {greeting()}{first ? `, ${first}` : ""}
        </h1>
        <p className="text-sm text-muted">¿En qué trabajamos hoy?</p>
      </div>
    </motion.div>
  );
}

// ── Composer ───────────────────────────────────────────────────────────────

function Composer() {
  const { setActiveSection } = useAppStore();
  const [value, setValue] = useState("");
  const [focused, setFocused] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState<string>("auto");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const { data: providers = [] } = useQuery({
    queryKey: ["providers", "detected"],
    queryFn: () => ipc.providers.detect(),
    staleTime: 60_000,
  });

  const detectedProviders = providers.filter((p) => p.detected);

  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(ta.scrollHeight, 200)}px`;
  }, [value]);

  const handleSubmit = useCallback((e?: React.FormEvent) => {
    e?.preventDefault();
    if (!value.trim()) return;
    setActiveSection("workspace");
  }, [value, setActiveSection]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      handleSubmit();
    }
  }, [handleSubmit]);

  return (
    <form onSubmit={handleSubmit}>
      <div
        className="relative rounded-xl transition-all duration-200"
        style={{
          background: "#0C0C0C",
          border: focused
            ? "1px solid rgba(255,255,255,0.2)"
            : "1px solid rgba(255,255,255,0.07)",
          boxShadow: focused
            ? "0 0 0 3px rgba(255,255,255,0.03)"
            : "none",
        }}
      >
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={handleKeyDown}
          placeholder="Describe una tarea, pregunta algo o inicia una sesión…"
          rows={3}
          className="w-full resize-none bg-transparent px-4 pt-4 pb-3 text-sm text-platinum placeholder:text-muted outline-none leading-relaxed min-h-[80px] max-h-[200px]"
        />

        <div
          className="flex items-center px-3 pb-3 gap-2"
          style={{ borderTop: "1px solid rgba(255,255,255,0.04)" }}
        >
          <div className="flex items-center gap-1 flex-1 min-w-0">
            <ComposerButton icon={<Paperclip size={12} />} label="Adjuntar" />
            <ComposerButton icon={<FolderOpen size={12} />} label="Sin workspace" chevron onClick={() => setActiveSection("workspace")} />
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <div className="relative flex items-center">
              <select
                value={selectedProvider}
                onChange={(e) => setSelectedProvider(e.target.value)}
                className="appearance-none h-7 pl-2.5 pr-7 rounded text-xs cursor-pointer bg-transparent outline-none transition-colors"
                style={{ border: "1px solid rgba(255,255,255,0.08)", color: "#6B6B6B" }}
              >
                <option value="auto">Auto</option>
                {detectedProviders.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
              <ChevronDown size={9} className="absolute right-2 pointer-events-none" style={{ color: "#3A3A3A" }} />
            </div>

            <button
              type="submit"
              disabled={!value.trim()}
              className={cn(
                "w-8 h-8 rounded flex items-center justify-center transition-all duration-150",
                !value.trim()
                  ? "cursor-not-allowed"
                  : "hover:opacity-80 active:scale-95"
              )}
              style={{
                background: value.trim() ? "rgba(255,255,255,0.12)" : "rgba(255,255,255,0.05)",
                color: value.trim() ? "#E8E8E8" : "rgba(255,255,255,0.2)",
              }}
            >
              <ArrowUp size={13} />
            </button>
          </div>
        </div>
      </div>

      <div className="mt-1.5 flex justify-end pr-1">
        <span className="text-2xs text-white/20">⌘↵ para enviar</span>
      </div>
    </form>
  );
}

function ComposerButton({
  icon, label, chevron, onClick,
}: {
  icon: React.ReactNode;
  label: string;
  chevron?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-1.5 h-7 px-2 rounded text-xs text-muted hover:text-chrome transition-colors hover:bg-white/[0.03]"
    >
      {icon}
      <span className="truncate max-w-[100px]">{label}</span>
      {chevron && <ChevronDown size={9} className="opacity-40 flex-shrink-0" />}
    </button>
  );
}

// ── Quick Access ───────────────────────────────────────────────────────────

function QuickAccess() {
  const setActiveSection = useAppStore((s) => s.setActiveSection);
  const actions: { label: string; hint: string; icon: React.ReactNode; to: NavSection }[] = [
    { label: "Nueva sesión", hint: "Habla con un agente", icon: <Zap size={14} />, to: "workspace" },
    { label: "Sesiones", hint: "Retoma donde lo dejaste", icon: <History size={14} />, to: "sessions" },
    { label: "Proveedores", hint: "Cuentas y API keys", icon: <Plug size={14} />, to: "accounts" },
  ];
  return (
    <div className="grid grid-cols-3 gap-2.5">
      {actions.map((a) => (
        <button
          key={a.label}
          onClick={() => setActiveSection(a.to)}
          className="group text-left rounded-xl px-3.5 py-3 border border-white/[0.06] bg-white/[0.02] hover:bg-white/[0.045] hover:border-white/[0.12] transition-colors"
        >
          <span className="text-white/45 group-hover:text-white/80 transition-colors">{a.icon}</span>
          <p className="mt-2.5 text-xs font-medium text-chrome">{a.label}</p>
          <p className="text-2xs text-muted mt-0.5">{a.hint}</p>
        </button>
      ))}
    </div>
  );
}

// ── Usage ──────────────────────────────────────────────────────────────────

function UsageOverview() {
  const { data = [], isLoading } = useUsage();
  const setActiveSection = useAppStore((s) => s.setActiveSection);
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="text-xs text-muted">Uso de tus planes</span>
        <button onClick={() => setActiveSection("accounts")} className="text-2xs text-muted hover:text-chrome">
          Gestionar →
        </button>
      </div>
      {data.length ? (
        <div className="grid gap-2.5" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))" }}>
          {data.map((u) => (
            <div key={u.providerId} className="rounded-xl p-4 border border-white/[0.06] bg-white/[0.02]">
              <UsageBlock u={u} />
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-xl px-4 py-4 border border-dashed border-white/[0.08] text-xs text-muted">
          {isLoading ? "Leyendo tu uso…" : "Inicia sesión con ChatGPT o conecta OpenRouter en Proveedores para ver tus límites de 5 horas, semanales y el gasto diario."}
        </div>
      )}
    </section>
  );
}

// ── Bottom Status Bar ──────────────────────────────────────────────────────

function BottomStatusBar() {
  const { data: providers = [] } = useQuery({
    queryKey: ["providers", "detected"],
    queryFn: () => ipc.providers.detect(),
    staleTime: 60_000,
  });
  const { data: keys = [] } = useQuery({ queryKey: ["providers", "keys"], queryFn: ipc.providers.connectedKeys });
  const connected = providers.filter((p) => p.detected).length + keys.length;

  return (
    <div className="relative flex-shrink-0 flex items-center justify-between px-5 h-8 border-t border-white/[0.05]">
      <span className="flex items-center gap-2 text-2xs text-muted">
        <span className={cn("w-1.5 h-1.5 rounded-full", connected ? "bg-success" : "bg-white/20")} />
        {connected} {connected === 1 ? "proveedor conectado" : "proveedores conectados"}
      </span>
      <span className="text-2xs text-white/25">One interface. Every intelligence.</span>
    </div>
  );
}
