import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowUp, ChevronDown, FolderOpen, Shield, Square } from "lucide-react";
import { ipc } from "@/lib/ipc";
import { PERMISSION_MODES } from "@/lib/chat";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/stores/app";
import type { PermissionMode } from "@/types";

/** The agents a chat can run (CLIs Nexo drives in print mode). */
export const CHAT_AGENTS = ["claude-code", "codex", "gemini-cli"];

/**
 * The message box, as in Claude: Enter sends, Shift+Enter adds a line. Below it, the chat's
 * folder and agent (only while starting a chat) and how much the agent may do without asking.
 */
export function ChatComposer({
  onSend, running = false, onStop, folder, onPickFolder, agent, onAgent, placeholder, autoFocus,
}: {
  onSend: (text: string) => void;
  running?: boolean;
  onStop?: () => void;
  folder?: string | null;
  onPickFolder?: () => void;
  agent?: string;
  onAgent?: (id: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const [value, setValue] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);
  const { permissionMode, setPermissionMode } = useAppStore();
  const { data: providers = [] } = useQuery({ queryKey: ["providers", "detected"], queryFn: () => ipc.providers.detect(), staleTime: 60_000 });
  const agents = providers.filter((p) => p.detected && CHAT_AGENTS.includes(p.id));

  useEffect(() => {
    const ta = ref.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(ta.scrollHeight, 220)}px`;
  }, [value]);

  const submit = () => {
    const v = value.trim();
    if (!v || running) return;
    onSend(v);
    setValue("");
  };

  const pick = "appearance-none h-7 pl-2 pr-6 rounded-md text-2xs bg-transparent outline-none cursor-pointer text-muted hover:text-chrome hover:bg-white/[0.04]";

  return (
    <div className="rounded-2xl border border-white/[0.09] bg-[#0C0C0C] focus-within:border-white/[0.18] transition-colors">
      <textarea
        ref={ref}
        value={value}
        autoFocus={autoFocus}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            submit();
          }
        }}
        placeholder={running ? "Trabajando… puedes esperar o pararlo" : (placeholder ?? "Responde…")}
        rows={2}
        className="w-full resize-none bg-transparent px-4 pt-3.5 pb-1 text-sm text-platinum placeholder:text-muted outline-none leading-relaxed max-h-[220px]"
      />
      <div className="flex items-center gap-1 px-2.5 pb-2.5">
        {onPickFolder && (
          <button type="button" onClick={onPickFolder} className="flex items-center gap-1.5 h-7 px-2 rounded-md text-2xs text-muted hover:text-chrome hover:bg-white/[0.04]">
            <FolderOpen size={12} />
            <span className="truncate max-w-[180px]">{folder ? folder.split("/").pop() : "Elegir carpeta"}</span>
          </button>
        )}
        {onAgent && agents.length > 0 && (
          <span className="relative flex items-center">
            <select value={agent} onChange={(e) => onAgent(e.target.value)} className={pick}>
              {agents.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <ChevronDown size={9} className="absolute right-2 pointer-events-none text-muted" />
          </span>
        )}
        <span className="relative flex items-center" title={PERMISSION_MODES.find((m) => m.id === permissionMode)?.hint}>
          <Shield size={11} className={cn("absolute left-2 pointer-events-none", permissionMode === "bypassPermissions" ? "text-amber-400" : "text-muted")} />
          <select value={permissionMode} onChange={(e) => setPermissionMode(e.target.value as PermissionMode)} className={cn(pick, "pl-6")}>
            {PERMISSION_MODES.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
          <ChevronDown size={9} className="absolute right-2 pointer-events-none text-muted" />
        </span>
        <span className="flex-1" />
        {running ? (
          <button type="button" onClick={onStop} title="Parar" className="w-8 h-8 rounded-full flex items-center justify-center bg-white/[0.12] text-platinum hover:bg-white/[0.18]">
            <Square size={11} className="fill-current" />
          </button>
        ) : (
          <button
            type="button"
            onClick={submit}
            disabled={!value.trim()}
            title="Enviar (Enter)"
            className="w-8 h-8 rounded-full flex items-center justify-center bg-[#F2F2F2] text-black disabled:bg-white/[0.06] disabled:text-white/25 transition-colors"
          >
            <ArrowUp size={14} />
          </button>
        )}
      </div>
    </div>
  );
}
