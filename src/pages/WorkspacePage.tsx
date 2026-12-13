import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { listen } from "@tauri-apps/api/event";
import { ChevronRight, FolderOpen, Loader2, ShieldAlert } from "lucide-react";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { open as openUrl } from "@tauri-apps/plugin-shell";
import { ChatComposer } from "@/components/chat/ChatComposer";
import { sendTurn } from "@/lib/chat";
import { dbMessages, dbSessions, type DbMessage, type DbSession } from "@/lib/db";
import { ipc } from "@/lib/ipc";
import { useAppStore } from "@/stores/app";
import { HomePage } from "@/pages/HomePage";
import type { AgentDenial } from "@/types";

const AGENT_NAMES: Record<string, string> = { "claude-code": "Claude", codex: "ChatGPT", "gemini-cli": "Gemini" };

/** One chat, as in the Claude app: the conversation, then the box to continue it. */
export function WorkspacePage() {
  const chatId = useAppStore((s) => s.chatId);
  const qc = useQueryClient();
  const { data: chat } = useQuery({
    queryKey: ["sessions", "chat", chatId],
    queryFn: () => (chatId ? dbSessions.get(chatId) : null),
    enabled: !!chatId,
    refetchInterval: 1500,
  });
  const running = chat?.status === "running";
  const { data: messages = [] } = useQuery({
    queryKey: ["messages", chatId],
    queryFn: () => dbMessages.list(chatId!),
    enabled: !!chatId,
    refetchInterval: running ? 1500 : false,
  });
  const live = useLiveReply(chatId, running);

  if (!chatId) return <HomePage />;
  if (!chat) return <div className="h-full flex items-center justify-center text-xs text-muted">Cargando chat…</div>;

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["sessions"] });
    void qc.invalidateQueries({ queryKey: ["messages", chat.id] });
  };
  const send = async (text: string, opts?: Parameters<typeof sendTurn>[2]) => {
    await dbSessions.clearPermission(chat.id);
    await sendTurn(chat, text, opts);
    refresh();
  };
  const stop = async () => {
    await ipc.pty.close(`agent-${chat.id}`).catch(() => {});
    await dbSessions.markDone(chat.id);
    refresh();
  };

  return (
    <div className="flex flex-col h-full bg-black">
      <header className="flex-shrink-0 flex items-center gap-3 h-11 px-5 border-b border-white/[0.05]">
        <span className="text-sm text-platinum truncate">{chat.title || "Chat"}</span>
        {chat.workspace_path && (
          <span className="flex items-center gap-1.5 text-2xs text-muted truncate" title={chat.workspace_path}>
            <FolderOpen size={11} /> {chat.workspace_path.split("/").pop()}
          </span>
        )}
        <span className="ml-auto text-2xs text-muted">{AGENT_NAMES[chat.provider_id] ?? chat.provider_id}</span>
      </header>

      <Thread messages={messages} live={running ? live : null} agent={AGENT_NAMES[chat.provider_id] ?? "El agente"} />

      <div className="flex-shrink-0 px-5 pb-5">
        <div className="mx-auto w-full max-w-[760px] space-y-2">
          {!running && chat.permission_request && <PermissionNotice chat={chat} onSend={send} onDismiss={refresh} />}
          <ChatComposer onSend={(t) => void send(t)} running={running} onStop={() => void stop()} />
        </div>
      </div>
    </div>
  );
}

/** What the agent is writing right now (gone once the reply is saved). */
function useLiveReply(chatId: string | null, running: boolean) {
  const [text, setText] = useState("");
  useEffect(() => {
    setText("");
    if (!chatId || !running) return;
    const off = listen<string>(`agent:data:${chatId}`, (e) => setText((t) => t + e.payload));
    return () => void off.then((f) => f());
  }, [chatId, running]);
  return text;
}

function Thread({ messages, live, agent }: { messages: DbMessage[]; live: string | null; agent: string }) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => end.current?.scrollIntoView({ behavior: "smooth" }), [messages.length, live]);
  return (
    <div className="flex-1 min-h-0 overflow-y-auto">
      <div className="mx-auto w-full max-w-[760px] px-5 py-8 space-y-7">
        {messages.map((m) => <Message key={m.id} role={m.role} text={m.content} />)}
        {live !== null &&
          (live ? (
            <Message role="assistant" text={live} />
          ) : (
            <p className="flex items-center gap-2 text-xs text-muted">
              <Loader2 size={12} className="animate-spin" /> {agent} está trabajando…
            </p>
          ))}
        <div ref={end} />
      </div>
    </div>
  );
}

function Message({ role, text }: { role: "user" | "assistant"; text: string }) {
  if (role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl bg-white/[0.07] px-4 py-2.5 text-sm text-platinum leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere] select-text">
          {text}
        </div>
      </div>
    );
  }
  return (
    <div className="text-sm text-chrome leading-relaxed [overflow-wrap:anywhere] select-text space-y-3">
      {segments(text).map((seg, i) =>
        seg.tools ? <ToolGroup key={i} tools={seg.tools} /> : <Markdown key={i} remarkPlugins={[remarkGfm]} components={MD}>{seg.md}</Markdown>,
      )}
    </div>
  );
}

/** Splits a reply into Markdown and runs of "› Tool · detail" lines (the agent's tool calls). */
export function segments(text: string): { md?: string; tools?: string[] }[] {
  const out: { md?: string; tools?: string[] }[] = [];
  for (const line of text.split("\n")) {
    const last = out[out.length - 1];
    if (line.startsWith("› ")) {
      if (last?.tools) last.tools.push(line.slice(2));
      else out.push({ tools: [line.slice(2)] });
    } else if (last?.tools && !line.trim()) {
      continue;
    } else if (last?.md !== undefined) {
      last.md += "\n" + line;
    } else {
      out.push({ md: line });
    }
  }
  return out.filter((s) => s.tools || s.md?.trim());
}

/** "Ejecutó 4 comandos ›", folded like Claude's tool rows. */
function ToolGroup({ tools }: { tools: string[] }) {
  const n = tools.length;
  const label = tools.every((t) => t.startsWith("Bash"))
    ? `Ejecutó ${n} ${n === 1 ? "comando" : "comandos"}`
    : `Usó ${n} ${n === 1 ? "herramienta" : "herramientas"}`;
  return (
    <details className="group text-xs text-muted">
      <summary className="cursor-pointer list-none inline-flex items-center gap-1 hover:text-chrome">
        {label} <ChevronRight size={12} className="transition-transform group-open:rotate-90" />
      </summary>
      <ul className="mt-1.5 ml-1 pl-3 border-l border-white/[0.08] space-y-1 font-mono text-2xs">
        {tools.map((t, i) => <li key={i} className="truncate" title={t}>{t}</li>)}
      </ul>
    </details>
  );
}

const MD: Components = {
  p: ({ children }) => <p className="whitespace-pre-wrap">{children}</p>,
  strong: ({ children }) => <strong className="font-semibold text-platinum">{children}</strong>,
  ul: ({ children }) => <ul className="list-disc pl-5 space-y-1.5">{children}</ul>,
  ol: ({ children }) => <ol className="list-decimal pl-5 space-y-1.5">{children}</ol>,
  h1: ({ children }) => <h3 className="text-base font-semibold text-platinum">{children}</h3>,
  h2: ({ children }) => <h3 className="text-base font-semibold text-platinum">{children}</h3>,
  h3: ({ children }) => <h4 className="text-sm font-semibold text-platinum">{children}</h4>,
  a: ({ href, children }) => (
    <a href={href} onClick={(e) => { e.preventDefault(); if (href?.startsWith("http")) void openUrl(href); }} className="text-sky-400 hover:underline cursor-pointer">
      {children}
    </a>
  ),
  code: ({ className, children }) =>
    className ? (
      <code className="block">{children}</code>
    ) : (
      <code className="px-1.5 py-0.5 rounded bg-white/[0.07] text-[12px] font-mono text-platinum">{children}</code>
    ),
  pre: ({ children }) => <pre className="rounded-lg bg-white/[0.04] border border-white/[0.06] p-3 overflow-x-auto text-[12px] font-mono">{children}</pre>,
  table: ({ children }) => <div className="overflow-x-auto"><table className="text-xs border-collapse">{children}</table></div>,
  th: ({ children }) => <th className="text-left font-medium px-2 py-1 border-b border-white/[0.1]">{children}</th>,
  td: ({ children }) => <td className="px-2 py-1 border-b border-white/[0.05]">{children}</td>,
};

/** The agent stopped for lack of a permission: allow those tools, or lift limits for this one step. */
function PermissionNotice({
  chat, onSend, onDismiss,
}: {
  chat: DbSession;
  onSend: (text: string, opts?: Parameters<typeof sendTurn>[2]) => Promise<void>;
  onDismiss: () => void;
}) {
  let denials: AgentDenial[] = [];
  try {
    denials = JSON.parse(chat.permission_request ?? "[]");
  } catch {
    /* an old or broken record: show nothing */
  }
  const tools = [...new Set(denials.map((d) => d.tool))].filter((t) => t !== "AskUserQuestion");
  if (!tools.length) return null;
  return (
    <div className="rounded-xl border border-amber-400/25 bg-amber-400/[0.06] px-4 py-3 space-y-2">
      <p className="flex items-center gap-2 text-xs text-platinum">
        <ShieldAlert size={13} className="text-amber-400" /> Necesita permiso para usar <b>{tools.join(", ")}</b>
      </p>
      {denials.slice(0, 3).map((d, i) => (
        <p key={i} className="text-2xs text-muted font-mono truncate select-text">{d.detail}</p>
      ))}
      <div className="flex flex-wrap gap-2 pt-1">
        <button
          onClick={() => void onSend(`Permiso concedido para ${tools.join(", ")}. Continúa donde lo dejaste.`, { allowedTools: tools })}
          className="h-8 px-3.5 rounded-full text-xs font-medium bg-[#F2F2F2] text-black"
        >
          Permitir y continuar
        </button>
        <button
          onClick={() => void onSend("Continúa donde lo dejaste, ya sin restricciones.", { permissionMode: "bypassPermissions" })}
          title="Solo para este paso: hará lo que necesite sin preguntar"
          className="h-8 px-3.5 rounded-full text-xs text-amber-300 border border-amber-300/30 hover:bg-amber-300/10"
        >
          Continuar sin restricciones
        </button>
        <button onClick={() => void dbSessions.clearPermission(chat.id).then(onDismiss)} className="h-8 px-3 text-xs text-muted hover:text-chrome">
          Ignorar
        </button>
      </div>
    </div>
  );
}
