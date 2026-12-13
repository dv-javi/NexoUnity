import { useState } from "react";
import { motion } from "motion/react";
import { useQuery } from "@tanstack/react-query";
import { ChatComposer } from "@/components/chat/ChatComposer";
import { cn } from "@/lib/utils";
import { startChat } from "@/lib/chat";
import { dbSessions } from "@/lib/db";
import { useAppStore } from "@/stores/app";
import { ipc } from "@/lib/ipc";
import { useAuthStore } from "@/stores/auth";
import { useUsage, UsageBlock } from "@/components/usage/UsageMeter";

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

/** Starts a chat: the first message, the folder it works in and the agent. */
function Composer() {
  const openChat = useAppStore((s) => s.openChat);
  const { data: recent = [] } = useQuery({ queryKey: ["sessions", "chats"], queryFn: () => dbSessions.list(300) });
  const [folder, setFolder] = useState<string | null | undefined>(undefined);
  const [agent, setAgent] = useState("claude-code");
  // Until one is picked, the folder of the latest chat, like the Claude app.
  const cwd = folder === undefined ? (recent[0]?.workspace_path ?? null) : folder;

  return (
    <ChatComposer
      autoFocus
      placeholder="¿Qué hacemos hoy?"
      folder={cwd}
      onPickFolder={() => void ipc.dialog.pickFolder("Carpeta del chat").then((p) => p && setFolder(p))}
      agent={agent}
      onAgent={setAgent}
      onSend={async (text) => openChat(await startChat(text, cwd, agent))}
    />
  );
}

// ── Quick Access ───────────────────────────────────────────────────────────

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
