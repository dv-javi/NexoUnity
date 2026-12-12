import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, ExternalLink, Clock, Zap, MessageSquare } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { dbSessions } from "@/lib/db";
import { useAppStore } from "@/stores/app";
import { cn } from "@/lib/utils";
import { formatTokens } from "@/lib/utils";
import type { DbSession } from "@/lib/db";

function timeAgo(iso: string): string {
  const secs = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (secs < 60) return "just now";
  if (secs < 3600) return `${Math.floor(secs / 60)}m ago`;
  if (secs < 86400) return `${Math.floor(secs / 3600)}h ago`;
  return `${Math.floor(secs / 86400)}d ago`;
}

const STATUS_DOT: Record<string, string> = {
  running:   "#22C55E",
  streaming: "#3B82F6",
  error:     "#EF4444",
  completed: "rgba(255,255,255,0.3)",
  idle:      "rgba(255,255,255,0.15)",
};

const PROVIDER_LABEL: Record<string, string> = {
  "claude-code":   "Claude Code",
  "anthropic-api": "Anthropic API",
  "ollama":        "Ollama",
  "openai-api":    "OpenAI",
  "gemini-cli":    "Gemini CLI",
  "codex":         "Codex CLI",
};

export function SessionsPage() {
  const { setActiveSection } = useAppStore();
  const [selected, setSelected] = useState<string | null>(null);
  const qc = useQueryClient();

  const { data: sessions = [], isLoading } = useQuery({
    queryKey: ["sessions"],
    queryFn: () => dbSessions.list(100),
    refetchInterval: 5000,
  });

  const deleteMut = useMutation({
    mutationFn: dbSessions.delete,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["sessions"] }),
  });

  return (
    <div className="flex flex-col h-full" style={{ background: "#000000" }}>
      {/* Header */}
      <div
        className="flex-shrink-0 flex items-center justify-between px-5"
        style={{ height: 44, borderBottom: "1px solid rgba(255,255,255,0.05)" }}
      >
        <div className="flex items-center gap-3">
          <span className="text-sm font-medium text-platinum">Sessions</span>
          <span className="module-id">MODULE 02</span>
          {sessions.length > 0 && (
            <span
              className="font-mono text-2xs px-1.5 py-0.5 rounded"
              style={{ background: "rgba(255,255,255,0.05)", color: "rgba(255,255,255,0.3)" }}
            >
              {sessions.length}
            </span>
          )}
        </div>

        <button
          onClick={() => setActiveSection("workspace")}
          className="flex items-center gap-1.5 h-7 px-3 rounded text-xs text-muted hover:text-platinum transition-colors"
          style={{ border: "1px solid rgba(255,255,255,0.08)" }}
        >
          <Plus size={11} />
          New Session
        </button>
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="flex-1 flex items-center justify-center">
          <span className="label-industrial">LOADING SESSIONS</span>
        </div>
      ) : sessions.length === 0 ? (
        <EmptyState onNew={() => setActiveSection("workspace")} />
      ) : (
        <ScrollArea className="flex-1">
          <div className="p-4 flex flex-col gap-1">
            {sessions.map((s) => (
              <SessionRow
                key={s.id}
                session={s}
                selected={selected === s.id}
                onSelect={() => setSelected(s.id === selected ? null : s.id)}
                onOpen={() => setActiveSection("workspace")}
                onDelete={() => deleteMut.mutate(s.id)}
              />
            ))}
          </div>
        </ScrollArea>
      )}
    </div>
  );
}

function SessionRow({
  session: s,
  selected,
  onSelect,
  onOpen,
  onDelete,
}: {
  session: DbSession;
  selected: boolean;
  onSelect: () => void;
  onOpen: () => void;
  onDelete: () => void;
}) {
  const dotColor = STATUS_DOT[s.status] ?? STATUS_DOT.idle;
  const title = s.title ?? (s.model_id ? `${s.model_id} session` : "Untitled session");
  const providerLabel = PROVIDER_LABEL[s.provider_id] ?? s.provider_id;
  const totalTokens = s.token_input + s.token_output;
  const age = timeAgo(s.created_at);

  return (
    <div
      className={cn(
        "group relative flex items-center gap-3 px-3 py-2.5 rounded cursor-pointer transition-colors",
        selected
          ? "bg-white/[0.05]"
          : "hover:bg-white/[0.03]",
      )}
      style={selected ? { border: "1px solid rgba(255,255,255,0.08)" } : { border: "1px solid transparent" }}
      onClick={onSelect}
    >
      {/* Status dot */}
      <div
        className="flex-shrink-0 w-1.5 h-1.5 rounded-full"
        style={{ background: dotColor }}
      />

      {/* Main info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-sm text-platinum truncate">{title}</span>
          {s.status === "running" || s.status === "streaming" ? (
            <span
              className="font-mono text-2xs px-1 rounded flex-shrink-0"
              style={{ background: "rgba(34,197,94,0.1)", color: "#22C55E" }}
            >
              LIVE
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-3 mt-0.5">
          <span className="label-industrial">{providerLabel}</span>
          {s.model_id && (
            <>
              <span style={{ color: "rgba(255,255,255,0.08)" }}>·</span>
              <span className="label-industrial">{s.model_id}</span>
            </>
          )}
          {s.workspace_path && (
            <>
              <span style={{ color: "rgba(255,255,255,0.08)" }}>·</span>
              <span className="label-industrial truncate max-w-[120px]">
                {s.workspace_path.split("/").pop()}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Stats */}
      <div className="flex-shrink-0 flex items-center gap-3 text-muted">
        {totalTokens > 0 && (
          <div className="flex items-center gap-1">
            <Zap size={9} />
            <span className="font-mono text-2xs">{formatTokens(totalTokens)}</span>
          </div>
        )}
        <div className="flex items-center gap-1">
          <Clock size={9} />
          <span className="font-mono text-2xs">{age}</span>
        </div>
      </div>

      {/* Hover actions */}
      <div
        className={cn(
          "flex-shrink-0 flex items-center gap-1 transition-opacity",
          selected ? "opacity-100" : "opacity-0 group-hover:opacity-100",
        )}
      >
        <button
          className="p-1.5 rounded hover:bg-white/[0.06] text-muted hover:text-platinum transition-colors"
          onClick={(e) => { e.stopPropagation(); onOpen(); }}
          title="Open"
        >
          <ExternalLink size={11} />
        </button>
        <button
          className="p-1.5 rounded hover:bg-red-500/[0.1] text-muted hover:text-red-400 transition-colors"
          onClick={(e) => { e.stopPropagation(); onDelete(); }}
          title="Delete"
        >
          <Trash2 size={11} />
        </button>
      </div>
    </div>
  );
}

function EmptyState({ onNew }: { onNew: () => void }) {
  return (
    <div className="flex-1 flex items-center justify-center p-6">
      <div className="flex flex-col items-center gap-6 max-w-xs text-center">
        <div
          className="font-mono text-6xl font-bold select-none"
          style={{ color: "rgba(255,255,255,0.04)", letterSpacing: "-0.02em" }}
        >
          02
        </div>

        <div className="flex flex-col gap-2">
          <h2 className="text-base font-semibold text-platinum">No sessions yet</h2>
          <p className="text-sm text-muted leading-relaxed">
            Start a conversation in the workspace and it will appear here.
          </p>
        </div>

        <button
          onClick={onNew}
          className="flex items-center gap-2 px-4 py-2 rounded text-sm transition-all hover:opacity-80"
          style={{
            background: "rgba(255,255,255,0.06)",
            border: "1px solid rgba(255,255,255,0.1)",
            color: "#C7C7C7",
          }}
        >
          <MessageSquare size={13} />
          Start a session
        </button>
      </div>
    </div>
  );
}
