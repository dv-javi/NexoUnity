import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, CheckCircle2, Circle, AlertCircle, Clock, Zap } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { dbTasks } from "@/lib/db";
import { cn } from "@/lib/utils";
import type { DbTask } from "@/lib/db";

type PriorityFilter = "all" | "critical" | "high" | "medium" | "low";

const PRIORITY_COLOR: Record<string, string> = {
  critical: "#EF4444",
  high:     "#F97316",
  medium:   "rgba(255,255,255,0.4)",
  low:      "rgba(255,255,255,0.15)",
};

const STATUS_ICON: Record<string, React.ReactNode> = {
  pending:   <Circle size={12} style={{ color: "rgba(255,255,255,0.2)" }} />,
  running:   <Zap size={12} style={{ color: "#3B82F6" }} />,
  completed: <CheckCircle2 size={12} style={{ color: "#22C55E" }} />,
  failed:    <AlertCircle size={12} style={{ color: "#EF4444" }} />,
  cancelled: <Circle size={12} style={{ color: "rgba(255,255,255,0.1)" }} />,
};

export function TasksPage() {
  const [filter, setFilter] = useState<PriorityFilter>("all");
  const [showNew, setShowNew] = useState(false);
  const qc = useQueryClient();

  const { data: tasks = [], isLoading } = useQuery({
    queryKey: ["tasks"],
    queryFn: () => dbTasks.list(200),
    refetchInterval: 5000,
  });

  const deleteMut = useMutation({
    mutationFn: dbTasks.delete,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tasks"] }),
  });

  const statusMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      dbTasks.updateStatus(id, status),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tasks"] }),
  });

  const filtered = tasks.filter((t) =>
    filter === "all" ? true : t.priority === filter,
  );

  const counts = {
    pending:   tasks.filter((t) => t.status === "pending").length,
    running:   tasks.filter((t) => t.status === "running").length,
    completed: tasks.filter((t) => t.status === "completed").length,
  };

  return (
    <div className="flex flex-col h-full" style={{ background: "#000000" }}>
      {/* Header */}
      <div
        className="flex-shrink-0 flex items-center justify-between px-5"
        style={{ height: 44, borderBottom: "1px solid rgba(255,255,255,0.05)" }}
      >
        <div className="flex items-center gap-3">
          <span className="text-sm font-medium text-platinum">Tasks</span>
          <span className="module-id">MODULE 08</span>
          {counts.running > 0 && (
            <span
              className="font-mono text-2xs px-1.5 py-0.5 rounded"
              style={{ background: "rgba(59,130,246,0.1)", color: "#3B82F6", border: "1px solid rgba(59,130,246,0.2)" }}
            >
              {counts.running} RUNNING
            </span>
          )}
        </div>
        <button
          onClick={() => setShowNew(true)}
          className="flex items-center gap-1.5 h-7 px-3 rounded text-xs text-muted hover:text-platinum transition-colors"
          style={{ border: "1px solid rgba(255,255,255,0.08)" }}
        >
          <Plus size={11} />
          New Task
        </button>
      </div>

      {/* Stats strip */}
      <div
        className="flex-shrink-0 flex items-center gap-6 px-5 py-2.5"
        style={{ borderBottom: "1px solid rgba(255,255,255,0.04)" }}
      >
        <StatChip label="PENDING" value={counts.pending} />
        <StatChip label="RUNNING" value={counts.running} accent="#3B82F6" />
        <StatChip label="DONE"    value={counts.completed} accent="#22C55E" />

        <div className="flex-1" />

        {/* Priority filter */}
        <div className="flex items-center gap-1">
          {(["all", "critical", "high", "medium", "low"] as PriorityFilter[]).map((p) => (
            <button
              key={p}
              onClick={() => setFilter(p)}
              className={cn(
                "h-5 px-2 rounded text-2xs capitalize font-mono transition-all",
                filter === p ? "text-platinum" : "text-muted hover:text-chrome",
              )}
              style={{
                background: filter === p ? "rgba(255,255,255,0.08)" : "transparent",
                border: filter === p ? "1px solid rgba(255,255,255,0.12)" : "1px solid transparent",
              }}
            >
              {p.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {/* New task form */}
      {showNew && (
        <NewTaskForm
          onDone={() => {
            qc.invalidateQueries({ queryKey: ["tasks"] });
            setShowNew(false);
          }}
          onCancel={() => setShowNew(false)}
        />
      )}

      {/* Task list */}
      {isLoading ? (
        <div className="flex-1 flex items-center justify-center">
          <span className="label-industrial">LOADING TASKS</span>
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState onNew={() => setShowNew(true)} />
      ) : (
        <ScrollArea className="flex-1">
          <div className="p-4 flex flex-col gap-1">
            {filtered.map((t) => (
              <TaskRow
                key={t.id}
                task={t}
                onComplete={() => statusMut.mutate({ id: t.id, status: "completed" })}
                onDelete={() => deleteMut.mutate(t.id)}
              />
            ))}
          </div>
        </ScrollArea>
      )}
    </div>
  );
}

function StatChip({ label, value, accent }: { label: string; value: number; accent?: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="font-mono text-lg font-semibold" style={{ color: accent ?? "rgba(255,255,255,0.3)" }}>
        {value}
      </span>
      <span className="label-industrial">{label}</span>
    </div>
  );
}

function TaskRow({
  task: t,
  onComplete,
  onDelete,
}: {
  task: DbTask;
  onComplete: () => void;
  onDelete: () => void;
}) {
  const isCompleted = t.status === "completed" || t.status === "cancelled";

  return (
    <div
      className="group flex items-center gap-3 px-3 py-2.5 rounded transition-colors hover:bg-white/[0.02]"
      style={{ border: "1px solid transparent" }}
    >
      {/* Status */}
      <button
        onClick={!isCompleted ? onComplete : undefined}
        className={cn("flex-shrink-0 transition-opacity", isCompleted ? "opacity-40" : "hover:opacity-70")}
        title={!isCompleted ? "Mark complete" : undefined}
      >
        {STATUS_ICON[t.status] ?? STATUS_ICON.pending}
      </button>

      {/* Priority bar */}
      <div
        className="flex-shrink-0 w-0.5 h-5 rounded-full"
        style={{ background: PRIORITY_COLOR[t.priority] ?? "rgba(255,255,255,0.1)" }}
      />

      {/* Content */}
      <div className="flex-1 min-w-0">
        <span
          className={cn("text-sm", isCompleted ? "text-muted line-through" : "text-platinum")}
        >
          {t.title}
        </span>
        {t.description && (
          <p className="text-xs text-muted mt-0.5 truncate">{t.description}</p>
        )}
      </div>

      {/* Meta */}
      <div className="flex-shrink-0 flex items-center gap-2 text-muted">
        <span
          className="font-mono text-2xs px-1.5 py-px rounded capitalize"
          style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.05)" }}
        >
          {t.priority}
        </span>
        <Clock size={9} />
        <span className="font-mono text-2xs">{timeAgo(t.created_at)}</span>
      </div>

      {/* Delete */}
      <button
        onClick={onDelete}
        className="opacity-0 group-hover:opacity-100 p-1.5 rounded hover:bg-red-500/[0.08] text-muted hover:text-red-400 transition-all"
      >
        <Trash2 size={11} />
      </button>
    </div>
  );
}

function NewTaskForm({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState("medium");

  const handleCreate = async () => {
    if (!title.trim()) return;
    await dbTasks.create({
      id: crypto.randomUUID(),
      title: title.trim(),
      description: null,
      priority,
      provider_id: null,
    });
    onDone();
  };

  return (
    <div
      className="flex-shrink-0 flex items-center gap-3 px-4 py-3"
      style={{ borderBottom: "1px solid rgba(255,255,255,0.04)", background: "rgba(255,255,255,0.02)" }}
    >
      <input
        autoFocus
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") handleCreate();
          if (e.key === "Escape") onCancel();
        }}
        placeholder="Task title…"
        className="flex-1 bg-transparent text-sm text-platinum placeholder:text-muted outline-none"
      />
      <select
        value={priority}
        onChange={(e) => setPriority(e.target.value)}
        className="h-7 px-2 rounded text-xs bg-transparent outline-none text-muted"
        style={{ border: "1px solid rgba(255,255,255,0.08)" }}
      >
        <option value="low">Low</option>
        <option value="medium">Medium</option>
        <option value="high">High</option>
        <option value="critical">Critical</option>
      </select>
      <button
        onClick={handleCreate}
        disabled={!title.trim()}
        className="h-7 px-3 rounded text-xs disabled:opacity-30 hover:opacity-80 transition-opacity"
        style={{ background: "rgba(255,255,255,0.08)", color: "#C7C7C7" }}
      >
        Add
      </button>
      <button onClick={onCancel} className="text-muted hover:text-chrome text-xs transition-colors px-1">
        Cancel
      </button>
    </div>
  );
}

function EmptyState({ onNew }: { onNew: () => void }) {
  return (
    <div className="flex-1 flex items-center justify-center p-6">
      <div className="flex flex-col items-center gap-5 max-w-xs text-center">
        <div
          className="font-mono text-6xl font-bold select-none"
          style={{ color: "rgba(255,255,255,0.04)", letterSpacing: "-0.02em" }}
        >
          08
        </div>
        <div className="flex flex-col gap-1.5">
          <h2 className="text-sm font-medium text-platinum">No tasks</h2>
          <p className="text-xs text-muted leading-relaxed">
            Create tasks to track background work, agent jobs, and scheduled operations.
          </p>
        </div>
        <button
          onClick={onNew}
          className="flex items-center gap-2 px-3 py-1.5 rounded text-xs hover:opacity-80 transition-opacity"
          style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.08)", color: "#C7C7C7" }}
        >
          <Plus size={11} />
          Create first task
        </button>
      </div>
    </div>
  );
}

function timeAgo(iso: string): string {
  const secs = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (secs < 60) return "just now";
  if (secs < 3600) return `${Math.floor(secs / 60)}m ago`;
  if (secs < 86400) return `${Math.floor(secs / 3600)}h ago`;
  return `${Math.floor(secs / 86400)}d ago`;
}
