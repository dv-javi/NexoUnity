import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from "@tanstack/react-query";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { emitTo, listen } from "@tauri-apps/api/event";
import { sendTurn } from "@/lib/chat";
import { ArrowUp, ExternalLink, Loader2, ShieldAlert } from "lucide-react";
import { UsageBlock, useUsage } from "@/components/usage/UsageMeter";
import { dbSessions, type DbSession } from "@/lib/db";
import { ipc } from "@/lib/ipc";
import { cn, formatTokens } from "@/lib/utils";
import type { AgentDenial } from "@/types";
import { NotchPet, PetSprite } from "@/components/notch/NotchPet";

const qc = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } });
const PROVIDER_NAMES: Record<string, string> = { "claude-code": "Claude", codex: "ChatGPT", "gemini-cli": "Gemini" };
const nameOf = (id: string) => PROVIDER_NAMES[id] ?? id;

/** The notch window: a pill over the MacBook notch that opens into a small panel. */
export function NotchApp() {
  return (
    <QueryClientProvider client={qc}>
      <Notch />
    </QueryClientProvider>
  );
}

function denialsOf(s: DbSession): AgentDenial[] {
  try {
    return s.permission_request ? (JSON.parse(s.permission_request) as AgentDenial[]) : [];
  } catch {
    return [];
  }
}

/** Runs a prompt in an existing chat: Claude continues the same conversation. */
/** Same turn logic as the app, so the notch's messages land in the chat's history too. */
const send = (s: DbSession, prompt: string, allowedTools?: string[]) => sendTurn(s, prompt, { allowedTools });

/** Shows the chat in the main window and folds the notch away. */
async function openInApp(id: string) {
  await emitTo("main", "nexo:open-chat", id);
  await ipc.window.showMain();
  await ipc.notch.expand(false);
}

const SPRING = { type: "spring", stiffness: 420, damping: 34, mass: 0.8 } as const;
// Must match COLLAPSED / EXPANDED in src-tauri/src/commands/notch.rs.
const PILL = { width: 300, height: 37, borderBottomLeftRadius: 14, borderBottomRightRadius: 14 };
const PANEL = { width: 440, height: 210, borderBottomLeftRadius: 20, borderBottomRightRadius: 20 };

function Notch() {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"chats" | "usage">("chats");
  const { data: sessions = [] } = useQuery({
    queryKey: ["sessions", "notch"],
    queryFn: () => dbSessions.list(8),
    refetchInterval: 2500,
  });
  const { data: usage = [] } = useUsage();
  const pending = sessions.find((s) => denialsOf(s).length > 0);
  const running = sessions.some((s) => s.status === "running");
  const top = usage.flatMap((u) => u.windows).sort((a, b) => b.usedPercent - a.usedPercent)[0];

  // Clicked open (keyboard focus) stays open until a click elsewhere; hovered open closes when the cursor leaves.
  const focused = useRef(false);
  const leaveTimer = useRef<number | undefined>(undefined);
  const openNotch = async (focus: boolean) => {
    window.clearTimeout(leaveTimer.current);
    await ipc.notch.expand(true, focus); // grow the window first, then animate into it
    setOpen(true);
  };
  const close = () => setOpen(false); // the window shrinks once the animation ends

  useEffect(() => {
    const win = getCurrentWindow();
    const offFocus = win.onFocusChanged(({ payload }) => {
      focused.current = payload;
      if (!payload) close();
    });
    const offHover = listen<boolean>("notch:hover", ({ payload: inside }) => {
      window.clearTimeout(leaveTimer.current);
      if (inside) void openNotch(false);
      else if (!focused.current) leaveTimer.current = window.setTimeout(close, 350);
    });
    const esc = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", esc);
    return () => {
      void offFocus.then((f) => f());
      void offHover.then((f) => f());
      window.removeEventListener("keydown", esc);
    };
  }, []);

  return (
    <div className="w-full h-screen flex justify-center items-start">
      <motion.div
        initial={false}
        animate={open ? PANEL : PILL}
        transition={SPRING}
        onAnimationComplete={() => !open && void ipc.notch.expand(false)}
        onClick={() => !open && void openNotch(true)}
        className={cn("bg-[#000] overflow-hidden text-platinum", !open && "cursor-pointer")}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          {open ? (
            <motion.div
              key="panel"
              initial={{ opacity: 0, y: -6, filter: "blur(4px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, transition: { duration: 0.08 } }}
              transition={{ delay: 0.06, duration: 0.22 }}
              onMouseDown={() => void ipc.notch.expand(true, true)}
              className="flex flex-col px-4 pt-2 pb-3"
              style={{ width: PANEL.width, height: PANEL.height }}
            >
              <div className="flex items-center gap-2 h-7 flex-shrink-0">
                {/* the pet leaps up from the pill (shared layoutId) and waves hello */}
                <motion.span layoutId="notch-pet" transition={SPRING} className="flex">
                  <motion.span initial={{ rotate: 0 }} animate={{ rotate: [0, -14, 10, -6, 0] }} transition={{ delay: 0.25, duration: 0.6 }} className="flex">
                    <PetSprite walking={false} mood={pending ? "alert" : running ? "busy" : "idle"} size={18} />
                  </motion.span>
                </motion.span>
                <span className="text-xs text-muted">Nexo Unity</span>
                <div className="flex gap-1 ml-auto">
                  {(["chats", "usage"] as const).map((t) => (
                    <button
                      key={t}
                      onClick={() => setTab(t)}
                      className={cn("relative h-6 px-2.5 rounded-full text-2xs transition-colors", tab === t ? "text-platinum" : "text-muted hover:text-chrome")}
                    >
                      {tab === t && <motion.span layoutId="notch-tab" transition={SPRING} className="absolute inset-0 rounded-full bg-white/[0.12]" />}
                      <span className="relative">{t === "chats" ? "Chats" : "Uso"}</span>
                    </button>
                  ))}
                </div>
              </div>
              {pending && <PermissionBanner s={pending} />}
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={tab}
                  initial={{ opacity: 0, x: tab === "chats" ? -8 : 8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  className="flex-1 min-h-0 mt-2"
                >
                  {tab === "chats" ? <Chats sessions={sessions} /> : <Usage />}
                </motion.div>
              </AnimatePresence>
            </motion.div>
          ) : (
            <motion.div
              key="pill"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.06 } }}
              className="relative flex items-center justify-between px-3.5"
              style={{ width: PILL.width, height: PILL.height }}
              title="Nexo Unity"
            >
              <NotchPet width={PILL.width} mood={pending ? "alert" : running ? "busy" : "idle"} />
              <span className="w-12 flex items-center">
                {pending ? (
                  <ShieldAlert size={14} className="text-amber-400 animate-pulse" />
                ) : running ? (
                  <Loader2 size={13} className="text-silver animate-spin" />
                ) : null}
              </span>
              <span className="w-12 flex items-center justify-end gap-1.5">
                {top && (
                  <>
                    <span className="w-6 h-1 rounded-full overflow-hidden bg-white/[0.15]">
                      <motion.span className="block h-full bg-white/80" animate={{ width: `${top.usedPercent}%` }} />
                    </span>
                    <span className="text-[10px] text-silver tabular-nums">{Math.round(top.usedPercent)}%</span>
                  </>
                )}
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}

function PermissionBanner({ s }: { s: DbSession }) {
  const qc = useQueryClient();
  const denials = denialsOf(s);
  const tools = [...new Set(denials.map((d) => d.tool))];
  const clear = async () => {
    await dbSessions.clearPermission(s.id);
    void qc.invalidateQueries({ queryKey: ["sessions"] });
  };
  // Claude Code guards its own folder (~/.claude) whatever Nexo allows, so "allow" would only loop.
  const guarded = denials.some((d) => d.detail?.includes("/.claude/"));
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(denials.map((d) => d.detail).filter(Boolean).join("\n"));
    setCopied(true);
  };
  return (
    <div className="mt-2 rounded-xl border border-amber-400/25 bg-amber-400/[0.07] px-3 py-2 flex items-center gap-3 flex-shrink-0">
      <ShieldAlert size={14} className="text-amber-400 flex-shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-xs truncate">
          {guarded
            ? `${nameOf(s.provider_id)} no puede tocar ~/.claude: hazlo tú en la terminal`
            : <>{nameOf(s.provider_id)} necesita permiso para usar <b>{tools.join(", ")}</b></>}
        </p>
        <p className="text-2xs text-muted truncate font-mono">{denials[0]?.detail || s.title}</p>
      </div>
      {guarded ? (
        <button onClick={copy} className="h-7 px-3 rounded-full text-2xs font-medium bg-[#F2F2F2] text-black flex-shrink-0">
          {copied ? "Copiado" : "Copiar comando"}
        </button>
      ) : (
        <button
          onClick={async () => {
            await clear();
            await send(s, `Ya tienes permiso para usar ${tools.join(", ")}. Continúa donde lo dejaste.`, tools);
          }}
          className="h-7 px-3 rounded-full text-2xs font-medium bg-[#F2F2F2] text-black flex-shrink-0"
        >
          Permitir y continuar
        </button>
      )}
      <button onClick={clear} className="h-7 px-2 text-2xs text-muted hover:text-chrome flex-shrink-0">
        {guarded ? "Cerrar" : "Ignorar"}
      </button>
    </div>
  );
}

function Chats({ sessions }: { sessions: DbSession[] }) {
  const [picked, setPicked] = useState<string | null>(null);
  const [text, setText] = useState("");
  const s = sessions.find((x) => x.id === picked) ?? sessions[0];

  if (!s) return <p className="text-xs text-muted pt-6 text-center">Aún no hay chats. Empieza uno en Nexo Unity.</p>;

  const busy = s.status === "running";
  const [tools, ...rest] = (s.summary ?? "").split("\n");
  const hasTools = tools.startsWith("Usó ");

  return (
    <div className="flex h-full gap-4">
      <div className="w-36 flex-shrink-0 space-y-0.5 overflow-y-auto">
        {sessions.map((x) => (
          <button
            key={x.id}
            onClick={() => setPicked(x.id)}
            className={cn("w-full text-left px-2.5 py-1.5 rounded-lg flex items-center gap-2", x.id === s.id ? "bg-white/[0.08]" : "hover:bg-white/[0.04]")}
          >
            <span
              className={cn(
                "w-1.5 h-1.5 rounded-full flex-shrink-0",
                denialsOf(x).length ? "bg-amber-400" : x.status === "running" ? "bg-white animate-pulse" : x.status === "error" ? "bg-red-500" : "bg-white/25",
              )}
            />
            <span className="text-xs truncate">{x.title || "Sin título"}</span>
          </button>
        ))}
      </div>

      <div className="flex-1 min-w-0 flex flex-col">
        <div className="flex items-center gap-2">
          <p className="text-2xs text-muted truncate">
            {nameOf(s.provider_id)} · {busy ? "trabajando…" : s.status === "error" ? "terminó con error" : "último resultado"}
          </p>
          <button
            onClick={() => void openInApp(s.id)}
            className="ml-auto flex-shrink-0 flex items-center gap-1 h-6 px-2 rounded-full text-2xs text-chrome bg-white/[0.06] hover:bg-white/[0.12]"
          >
            <ExternalLink size={10} /> Abrir en la app
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto mt-1.5 pr-1">
          {hasTools && <p className="text-2xs text-silver mb-1.5">{tools}</p>}
          <p className="text-xs text-chrome leading-relaxed whitespace-pre-wrap select-text">
            {(hasTools ? rest.join("\n") : s.summary) || (busy ? "" : "Sin resumen todavía.")}
          </p>
        </div>
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!text.trim() || busy) return;
            void send(s, text.trim());
            setText("");
          }}
        >
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            disabled={busy}
            placeholder={busy ? "Espera a que termine…" : `Pídele algo a ${nameOf(s.provider_id)}…`}
            className="flex-1 h-8 px-3 rounded-full text-xs bg-white/[0.06] border border-white/[0.08] outline-none placeholder:text-muted focus:border-white/20 disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={busy || !text.trim()}
            title="Enviar"
            className="w-8 h-8 rounded-full bg-[#F2F2F2] text-black flex items-center justify-center disabled:opacity-30"
          >
            {busy ? <Loader2 size={13} className="animate-spin" /> : <ArrowUp size={14} />}
          </button>
        </form>
      </div>
    </div>
  );
}

function Usage() {
  const { data: usage = [] } = useUsage();
  const { data: tokens = [] } = useQuery({ queryKey: ["sessions", "tokens-today"], queryFn: dbSessions.tokensToday, refetchInterval: 10_000 });
  return (
    <div className="grid grid-cols-2 gap-4 h-full overflow-y-auto pr-1">
      <div className="space-y-4">
        {usage.length ? usage.map((u) => <UsageBlock key={u.providerId} u={u} />) : <p className="text-xs text-muted">Conecta una cuenta en Proveedores para ver sus límites.</p>}
      </div>
      <div className="space-y-2">
        <p className="text-2xs uppercase tracking-wider text-muted">Tokens hoy en Nexo</p>
        {tokens.length ? (
          tokens.map((t) => (
            <div key={t.provider_id} className="flex items-baseline justify-between text-xs">
              <span className="text-chrome">{nameOf(t.provider_id)}</span>
              <span className="text-muted tabular-nums">
                {formatTokens(t.input)} entrada · {formatTokens(t.output)} salida
              </span>
            </div>
          ))
        ) : (
          <p className="text-xs text-muted">Aún no hay consumo hoy.</p>
        )}
      </div>
    </div>
  );
}
