import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Bot, Trash2, ChevronRight } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import Database from "@tauri-apps/plugin-sql";
import { useQuery } from "@tanstack/react-query";
import type { AgentRole } from "@/types";

// ── Types ─────────────────────────────────────────────────────────────────────

interface AgentDef {
  id: string;
  name: string;
  role: AgentRole;
  provider_id: string | null;
  model_id: string | null;
  system_prompt: string | null;
  created_at: string;
}

// ── DB ─────────────────────────────────────────────────────────────────────────

async function listAgents(): Promise<AgentDef[]> {
  const db = await Database.load("sqlite:nexo_harness.db");
  // Agents stored in memory_entries with scope='agent'
  const rows = await db.select<{ id: string; key: string; value: string; created_at: string }[]>(
    "SELECT id, key, value, created_at FROM memory_entries WHERE scope = 'agent' ORDER BY created_at DESC",
  );
  return rows.map((r) => {
    try {
      const parsed = JSON.parse(r.value) as Omit<AgentDef, "id" | "created_at">;
      return { id: r.id, created_at: r.created_at, ...parsed };
    } catch {
      return { id: r.id, name: r.key, role: "developer", provider_id: null, model_id: null, system_prompt: null, created_at: r.created_at };
    }
  });
}

async function createAgent(a: Omit<AgentDef, "id" | "created_at">): Promise<void> {
  const db = await Database.load("sqlite:nexo_harness.db");
  await db.execute(
    "INSERT INTO memory_entries (id, scope, key, value, type) VALUES (?, 'agent', ?, ?, 'agent')",
    [crypto.randomUUID(), a.name, JSON.stringify(a)],
  );
}

async function deleteAgent(id: string): Promise<void> {
  const db = await Database.load("sqlite:nexo_harness.db");
  await db.execute("DELETE FROM memory_entries WHERE id = ? AND scope = 'agent'", [id]);
}

// ── ROLE definitions ───────────────────────────────────────────────────────────

const ROLES: { id: AgentRole; label: string; desc: string }[] = [
  { id: "architect",     label: "Architect",     desc: "System design, ADRs, tech decisions" },
  { id: "developer",     label: "Developer",     desc: "Feature implementation, refactoring" },
  { id: "reviewer",      label: "Reviewer",      desc: "Code review, PR analysis" },
  { id: "debugger",      label: "Debugger",      desc: "Root cause analysis, stack traces" },
  { id: "researcher",    label: "Researcher",    desc: "Information gathering, synthesis" },
  { id: "security",      label: "Security",      desc: "Vulnerability scanning, threat modeling" },
  { id: "qa",            label: "QA",            desc: "Test planning, test generation" },
  { id: "devops",        label: "DevOps",        desc: "CI/CD, infrastructure, deployments" },
  { id: "documentation", label: "Docs",          desc: "Technical writing, API documentation" },
];

// ── Component ─────────────────────────────────────────────────────────────────

export function AgentsPage() {
  const [showNew, setShowNew] = useState(false);
  const qc = useQueryClient();

  const { data: agents = [], isLoading } = useQuery({
    queryKey: ["agents"],
    queryFn: listAgents,
  });

  const deleteMut = useMutation({
    mutationFn: deleteAgent,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["agents"] }),
  });

  return (
    <div className="flex flex-col h-full" style={{ background: "#000000" }}>
      {/* Header */}
      <div
        className="flex-shrink-0 flex items-center justify-between px-5"
        style={{ height: 44, borderBottom: "1px solid rgba(255,255,255,0.05)" }}
      >
        <div className="flex items-center gap-3">
          <span className="text-sm font-medium text-platinum">Agents</span>
          <span className="module-id">MODULE 03</span>
          {agents.length > 0 && (
            <span
              className="font-mono text-2xs px-1.5 py-0.5 rounded"
              style={{ background: "rgba(255,255,255,0.05)", color: "rgba(255,255,255,0.3)" }}
            >
              {agents.length}
            </span>
          )}
        </div>
        <button
          onClick={() => setShowNew(true)}
          className="flex items-center gap-1.5 h-7 px-3 rounded text-xs text-muted hover:text-platinum transition-colors"
          style={{ border: "1px solid rgba(255,255,255,0.08)" }}
        >
          <Plus size={11} />
          New Agent
        </button>
      </div>

      {showNew && (
        <NewAgentForm
          onDone={() => { qc.invalidateQueries({ queryKey: ["agents"] }); setShowNew(false); }}
          onCancel={() => setShowNew(false)}
        />
      )}

      {isLoading ? (
        <div className="flex-1 flex items-center justify-center">
          <span className="label-industrial">LOADING AGENTS</span>
        </div>
      ) : agents.length === 0 ? (
        <EmptyAgents onNew={() => setShowNew(true)} />
      ) : (
        <ScrollArea className="flex-1">
          <div className="p-4 flex flex-col gap-2">
            {agents.map((a) => (
              <AgentCard
                key={a.id}
                agent={a}
                onDelete={() => deleteMut.mutate(a.id)}
              />
            ))}
          </div>
        </ScrollArea>
      )}
    </div>
  );
}

function AgentCard({ agent: a, onDelete }: { agent: AgentDef; onDelete: () => void }) {
  const roleInfo = ROLES.find((r) => r.id === a.role);

  return (
    <div
      className="group flex items-center gap-3 px-4 py-3 rounded-lg transition-all hover:bg-white/[0.02]"
      style={{ background: "#080808", border: "1px solid rgba(255,255,255,0.05)" }}
    >
      <div
        className="flex-shrink-0 w-9 h-9 rounded-lg flex items-center justify-center"
        style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.07)" }}
      >
        <Bot size={15} className="text-muted" />
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-platinum">{a.name}</span>
          <span
            className="font-mono text-2xs px-1.5 py-px rounded"
            style={{ background: "rgba(255,255,255,0.05)", color: "#6B6B6B" }}
          >
            {(roleInfo?.label ?? a.role).toUpperCase()}
          </span>
        </div>
        {roleInfo && <p className="text-xs text-muted mt-0.5">{roleInfo.desc}</p>}
        {a.provider_id && (
          <p className="font-mono text-2xs text-muted mt-0.5">{a.provider_id}{a.model_id ? ` / ${a.model_id}` : ""}</p>
        )}
      </div>

      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
        <button className="p-1.5 rounded text-muted hover:text-chrome transition-colors hover:bg-white/[0.04]">
          <ChevronRight size={11} />
        </button>
        <button
          onClick={onDelete}
          className="p-1.5 rounded text-muted hover:text-red-400 transition-colors hover:bg-red-500/[0.08]"
        >
          <Trash2 size={11} />
        </button>
      </div>
    </div>
  );
}

function NewAgentForm({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const [name, setName] = useState("");
  const [role, setRole] = useState<AgentRole>("developer");

  const handleCreate = async () => {
    if (!name.trim()) return;
    await createAgent({ name: name.trim(), role, provider_id: null, model_id: null, system_prompt: null });
    onDone();
  };

  return (
    <div
      className="flex-shrink-0 flex items-center gap-3 px-4 py-3"
      style={{ borderBottom: "1px solid rgba(255,255,255,0.04)", background: "rgba(255,255,255,0.02)" }}
    >
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") handleCreate(); if (e.key === "Escape") onCancel(); }}
        placeholder="Agent name…"
        className="flex-1 bg-transparent text-sm text-platinum placeholder:text-muted outline-none"
      />
      <select
        value={role}
        onChange={(e) => setRole(e.target.value as AgentRole)}
        className="h-7 px-2 rounded text-xs bg-transparent outline-none text-muted"
        style={{ border: "1px solid rgba(255,255,255,0.08)" }}
      >
        {ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
      </select>
      <button
        onClick={handleCreate}
        disabled={!name.trim()}
        className="h-7 px-3 rounded text-xs disabled:opacity-30 hover:opacity-80 transition-opacity"
        style={{ background: "rgba(255,255,255,0.08)", color: "#C7C7C7" }}
      >
        Create
      </button>
      <button onClick={onCancel} className="text-muted hover:text-chrome text-xs transition-colors px-1">Cancel</button>
    </div>
  );
}

function EmptyAgents({ onNew }: { onNew: () => void }) {
  return (
    <div className="flex-1 flex items-center justify-center p-6">
      <div className="flex flex-col items-center gap-5 max-w-xs text-center">
        <div
          className="font-mono text-6xl font-bold select-none"
          style={{ color: "rgba(255,255,255,0.04)", letterSpacing: "-0.02em" }}
        >
          03
        </div>
        <div className="flex flex-col gap-1.5">
          <h2 className="text-sm font-medium text-platinum">No agents defined</h2>
          <p className="text-xs text-muted leading-relaxed">
            Create specialized agents with predefined roles, providers, and system prompts.
          </p>
        </div>
        <button
          onClick={onNew}
          className="flex items-center gap-2 px-3 py-1.5 rounded text-xs hover:opacity-80 transition-opacity"
          style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.08)", color: "#C7C7C7" }}
        >
          <Plus size={11} />
          Create first agent
        </button>
      </div>
    </div>
  );
}
