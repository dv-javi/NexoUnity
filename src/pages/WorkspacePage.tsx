import { useState, useRef, useEffect, useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { listen } from "@tauri-apps/api/event";
import { motion, AnimatePresence } from "motion/react";
import {
  FolderOpen, ArrowUp, Square, ChevronDown,
  Terminal as TerminalIcon, Layers,
} from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ipc } from "@/lib/ipc";
import { dbSessions } from "@/lib/db";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/stores/app";
import type { AgentResult } from "@/types";
const uuidv4 = () => crypto.randomUUID();

// ── Types ──────────────────────────────────────────────────────────────────────

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  streaming?: boolean;
}

// ── WorkspacePage ─────────────────────────────────────────────────────────────

export function WorkspacePage() {
  const [workspacePath, setWorkspacePath] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState("claude-code");
  const unlistenRef = useRef<(() => void) | null>(null);
  const qc = useQueryClient();
  const chat = useAppStore((s) => s.chat);
  // Claude Code's id for this conversation; set, follow-ups continue it with --resume.
  const [agentId, setAgentId] = useState<string | null>(null);

  // Opening a chat from the sidebar: its folder and its history.
  useEffect(() => {
    if (!chat.nonce) return;
    unlistenRef.current?.();
    setIsRunning(false);
    setWorkspacePath(chat.cwd);
    setAgentId(chat.id);
    setMessages([]);
    if (chat.id) {
      void ipc.chats.messages(chat.id).then((lines) =>
        setMessages(lines.map((l) => ({ id: uuidv4(), role: l.role, content: l.text }))),
      );
    }
  }, [chat]);

  const { data: providers = [] } = useQuery({
    queryKey: ["providers", "detected"],
    queryFn: () => ipc.providers.detect(),
    staleTime: 60_000,
  });

  const detectedClis = providers.filter(
    (p) => p.detected && (p.providerType === "cli" || p.providerType === "local"),
  );

  const openFolder = useCallback(async () => {
    try {
      const path = await ipc.dialog.pickFolder("Abrir carpeta del proyecto");
      if (path) {
        setWorkspacePath(path);
        setAgentId(null); // a new chat in that folder
        setMessages([]);
      }
    } catch (e) {
      console.error("No se pudo abrir el selector de carpetas", e);
    }
  }, []);

  const sendMessage = useCallback(async (prompt: string) => {
    if (!prompt.trim() || isRunning) return;

    // Abort previous listener
    unlistenRef.current?.();

    const sessionId = uuidv4();
    setCurrentSessionId(sessionId);
    setIsRunning(true);

    const userMsg: ChatMessage = { id: uuidv4(), role: "user", content: prompt };
    const assistantMsg: ChatMessage = { id: uuidv4(), role: "assistant", content: "", streaming: true };

    setMessages((prev) => [...prev, userMsg, assistantMsg]);

    // Persist session to DB
    await dbSessions.create({
      id: sessionId,
      provider_id: selectedProvider,
      model_id: null,
      title: prompt.slice(0, 60),
      workspace_path: workspacePath,
      status: "running",
      token_input: 0,
      token_output: 0,
    }).catch(() => {}); // non-fatal

    // Stream agent output
    const unlisten = await listen<string>(`agent:data:${sessionId}`, (ev) => {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsg.id
            ? { ...m, content: m.content + ev.payload }
            : m,
        ),
      );
    });
    unlistenRef.current = unlisten;

    const unlistenResult = await listen<AgentResult>("agent:result", (ev) => {
      if (ev.payload.sessionId !== sessionId) return;
      if (ev.payload.agentSessionId) setAgentId(ev.payload.agentSessionId);
      // The reply is complete here; the process may linger a moment before it exits.
      setMessages((prev) => prev.map((m) => (m.id === assistantMsg.id ? { ...m, streaming: false } : m)));
      setIsRunning(false);
      unlistenResult();
    });

    // Also listen for exit
    const unlistenExit = await listen(`agent:exit:${sessionId}`, async () => {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsg.id ? { ...m, streaming: false } : m,
        ),
      );
      setIsRunning(false);
      await dbSessions.updateStatus(sessionId, "completed").catch(() => {});
      void qc.invalidateQueries({ queryKey: ["chats"] });
      unlistenExit();
    });

    // Start the agent session
    try {
      await ipc.agents.start({
        providerId: selectedProvider,
        sessionId,
        cwd: workspacePath ?? undefined,
        prompt,
        resume: selectedProvider === "claude-code" ? agentId ?? undefined : undefined,
      });
    } catch (err) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsg.id
            ? { ...m, content: `Error: ${String(err)}`, streaming: false }
            : m,
        ),
      );
      setIsRunning(false);
      await dbSessions.updateStatus(sessionId, "error").catch(() => {});
    }
  }, [isRunning, selectedProvider, workspacePath, agentId, qc]);

  const stopSession = useCallback(async () => {
    if (currentSessionId) {
      const ptyId = `agent-${currentSessionId}`;
      await ipc.pty.close(ptyId).catch(() => {});
      await dbSessions.updateStatus(currentSessionId, "completed").catch(() => {});
    }
    unlistenRef.current?.();
    setIsRunning(false);
    setMessages((prev) =>
      prev.map((m) => (m.streaming ? { ...m, streaming: false } : m)),
    );
  }, [currentSessionId]);

  // Cleanup on unmount
  useEffect(() => () => { unlistenRef.current?.(); }, []);

  return (
    <div className="flex flex-col h-full" style={{ background: "#000000" }}>
      <WorkspaceHeader
        path={workspacePath}
        isRunning={isRunning}
        selectedProvider={selectedProvider}
        providers={detectedClis.map((p) => ({ id: p.id, name: p.name }))}
        onOpenFolder={openFolder}
        onSelectProvider={setSelectedProvider}
        onStop={stopSession}
      />

      <div className="flex-1 min-h-0">
        {messages.length === 0 ? (
          <EmptyWorkspace onOpenFolder={openFolder} workspacePath={workspacePath} />
        ) : (
          <ScrollArea className="h-full">
            <ChatThread messages={messages} />
          </ScrollArea>
        )}
      </div>

      <Composer
        disabled={false}
        isRunning={isRunning}
        onSend={sendMessage}
        onStop={stopSession}
      />
    </div>
  );
}

// ── Header ────────────────────────────────────────────────────────────────────

function WorkspaceHeader({
  path,
  isRunning,
  selectedProvider,
  providers,
  onOpenFolder,
  onSelectProvider,
  onStop,
}: {
  path: string | null;
  isRunning: boolean;
  selectedProvider: string;
  providers: { id: string; name: string }[];
  onOpenFolder: () => void;
  onSelectProvider: (id: string) => void;
  onStop: () => void;
}) {
  const folderName = path ? path.split("/").pop() : null;

  return (
    <div
      className="flex-shrink-0 flex items-center gap-3 px-4"
      style={{ height: 44, borderBottom: "1px solid rgba(255,255,255,0.05)" }}
    >
      <div className="flex items-center gap-2">
        <span className="text-sm font-medium text-platinum">Espacio de trabajo</span>
      </div>

      <div className="flex-1 flex items-center gap-2 min-w-0">
        <button
          onClick={onOpenFolder}
          className="flex items-center gap-1.5 h-6 px-2 rounded text-xs text-muted hover:text-chrome transition-colors hover:bg-white/[0.03]"
          style={{ border: "1px solid rgba(255,255,255,0.06)" }}
        >
          <FolderOpen size={10} />
          <span className="truncate max-w-[180px]">
            {folderName ?? "Abrir carpeta…"}
          </span>
        </button>
      </div>

      <div className="flex items-center gap-2">
        {isRunning && (
          <button
            onClick={onStop}
            className="flex items-center gap-1.5 h-6 px-2 rounded text-xs transition-colors"
            style={{
              background: "rgba(239,68,68,0.08)",
              border: "1px solid rgba(239,68,68,0.2)",
              color: "#EF4444",
            }}
          >
            <Square size={9} />
            Stop
          </button>
        )}

        <div className="relative flex items-center">
          <select
            value={selectedProvider}
            onChange={(e) => onSelectProvider(e.target.value)}
            disabled={isRunning}
            className="appearance-none h-7 pl-2.5 pr-7 rounded text-xs cursor-pointer bg-transparent outline-none transition-colors disabled:opacity-40"
            style={{ border: "1px solid rgba(255,255,255,0.08)", color: "#6B6B6B" }}
          >
            {providers.length === 0 && <option value="claude-code">Claude Code</option>}
            {providers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <ChevronDown size={9} className="absolute right-2 pointer-events-none" style={{ color: "#3A3A3A" }} />
        </div>
      </div>
    </div>
  );
}

// ── Empty state ───────────────────────────────────────────────────────────────

function EmptyWorkspace({
  onOpenFolder,
  workspacePath,
}: {
  onOpenFolder: () => void;
  workspacePath: string | null;
}) {
  return (
    <div className="h-full flex items-center justify-center p-6">
      <div className="flex flex-col items-center gap-5 max-w-xs text-center">
        <div
          className="w-12 h-12 rounded-xl flex items-center justify-center"
          style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)" }}
        >
          {workspacePath ? <TerminalIcon size={18} className="text-muted" /> : <Layers size={18} className="text-muted" />}
        </div>

        <div className="flex flex-col gap-1.5">
          <h2 className="text-sm font-medium text-platinum">
            {workspacePath ? "Listo para empezar" : "Ninguna carpeta abierta"}
          </h2>
          <p className="text-xs text-muted leading-relaxed">
            {workspacePath
              ? "Escribe un mensaje abajo para empezar una sesión con un agente en esta carpeta."
              : "Abre la carpeta de un proyecto y empieza a hablar con un agente."}
          </p>
        </div>

        {!workspacePath && (
          <button
            onClick={onOpenFolder}
            className="flex items-center gap-2 px-3 py-1.5 rounded text-xs transition-all hover:opacity-80"
            style={{
              background: "rgba(255,255,255,0.05)",
              border: "1px solid rgba(255,255,255,0.08)",
              color: "#C7C7C7",
            }}
          >
            <FolderOpen size={11} />
            Abrir carpeta
          </button>
        )}
      </div>
    </div>
  );
}

// ── Chat Thread ───────────────────────────────────────────────────────────────

function ChatThread({ messages }: { messages: ChatMessage[] }) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  return (
    <div className="p-4 flex flex-col gap-4">
      <AnimatePresence initial={false}>
        {messages.map((m) => (
          <motion.div
            key={m.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
          >
            <ChatBubble message={m} />
          </motion.div>
        ))}
      </AnimatePresence>
      <div ref={bottomRef} />
    </div>
  );
}

function ChatBubble({ message: m }: { message: ChatMessage }) {
  const isUser = m.role === "user";

  return (
    <div className={cn("flex", isUser ? "justify-end" : "justify-start")}>
      <div
        className="max-w-[80%] min-w-0 px-3.5 py-2.5 rounded-lg text-sm leading-relaxed select-text whitespace-pre-wrap [overflow-wrap:anywhere]"
        style={
          isUser
            ? {
                background: "rgba(255,255,255,0.07)",
                border: "1px solid rgba(255,255,255,0.1)",
                color: "#E8E8E8",
              }
            : {
                background: "rgba(255,255,255,0.03)",
                border: "1px solid rgba(255,255,255,0.05)",
                color: "#C7C7C7",
              }
        }
      >
        {m.content || (m.streaming ? <StreamingCursor /> : null)}
        {m.streaming && m.content && <StreamingCursor inline />}
      </div>
    </div>
  );
}

function StreamingCursor({ inline }: { inline?: boolean }) {
  return (
    <span
      className={cn("inline-block w-1.5 h-3.5 align-middle", inline && "ml-0.5")}
      style={{
        background: "rgba(255,255,255,0.4)",
        animation: "blink 1s step-end infinite",
      }}
    />
  );
}

// ── Composer ──────────────────────────────────────────────────────────────────

function Composer({
  disabled,
  isRunning,
  onSend,
  onStop,
}: {
  disabled: boolean;
  isRunning: boolean;
  onSend: (text: string) => void;
  onStop: () => void;
}) {
  const [value, setValue] = useState("");
  const [focused, setFocused] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(ta.scrollHeight, 160)}px`;
  }, [value]);

  const submit = useCallback(() => {
    const v = value.trim();
    if (!v || disabled) return;
    onSend(v);
    setValue("");
  }, [value, disabled, onSend]);

  const handleKey = useCallback((e: React.KeyboardEvent) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      submit();
    }
  }, [submit]);

  return (
    <div
      className="flex-shrink-0 p-3"
      style={{ borderTop: "1px solid rgba(255,255,255,0.05)" }}
    >
      <div
        className="relative rounded-lg transition-all duration-150"
        style={{
          background: "#0A0A0A",
          border: focused
            ? "1px solid rgba(255,255,255,0.18)"
            : "1px solid rgba(255,255,255,0.07)",
        }}
      >
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={handleKey}
          disabled={disabled}
          placeholder={isRunning ? "El agente está trabajando…" : "Pregunta lo que quieras o describe una tarea…"}
          rows={2}
          className="w-full resize-none bg-transparent px-4 pt-3 pb-2 text-sm text-platinum placeholder:text-muted outline-none leading-relaxed min-h-[60px] max-h-[160px] disabled:opacity-40"
        />
        <div
          className="flex items-center justify-end px-3 pb-2.5 gap-2"
        >
          <span className="font-mono text-2xs" style={{ color: "rgba(255,255,255,0.12)" }}>⌘↵</span>
          <button
            type="button"
            onClick={isRunning ? onStop : submit}
            disabled={!isRunning && (!value.trim() || disabled)}
            className={cn(
              "w-7 h-7 rounded flex items-center justify-center transition-all duration-150",
              isRunning
                ? "hover:opacity-80"
                : !value.trim() || disabled
                ? "cursor-not-allowed opacity-30"
                : "hover:opacity-80 active:scale-95",
            )}
            style={{
              background: isRunning
                ? "rgba(239,68,68,0.15)"
                : value.trim()
                ? "rgba(255,255,255,0.1)"
                : "rgba(255,255,255,0.04)",
              color: isRunning ? "#EF4444" : "#E8E8E8",
            }}
          >
            {isRunning ? <Square size={11} /> : <ArrowUp size={12} />}
          </button>
        </div>
      </div>
    </div>
  );
}
