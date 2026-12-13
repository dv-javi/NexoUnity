import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { listen } from "@tauri-apps/api/event";
import { FolderOpen, Loader2, ShieldAlert } from "lucide-react";
import { ChatComposer } from "@/components/chat/ChatComposer";
import { sendTurn } from "@/lib/chat";
import { dbMessages, dbSessions, type DbMessage, type DbSession } from "@/lib/db";
import { ipc } from "@/lib/ipc";
import { cn } from "@/lib/utils";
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
    <div className="text-sm text-chrome leading-relaxed [overflow-wrap:anywhere] select-text">
      {text.split("\n").map((line, i) => (
        // "› Tool" lines are the agent's tool calls: quieter, like Claude's tool rows.
        <span key={i} className={cn("block whitespace-pre-wrap", line.startsWith("› ") && "text-2xs text-muted font-mono")}>
          {line || " "}
        </span>
      ))}
    </div>
  );
}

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
  const tools = [...new Set(denials.map((d) => d.tool))];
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
