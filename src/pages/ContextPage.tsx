import { useState, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import Database from "@tauri-apps/plugin-sql";
import { Search, Layers, Tag } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";

// ── DB ────────────────────────────────────────────────────────────────────────

interface MemoryEntry {
  id: string;
  scope: string;
  scope_id: string | null;
  key: string;
  value: string;
  type: string;
  tags: string | null;
  created_at: string;
}

async function searchMemory(q: string): Promise<MemoryEntry[]> {
  const db = await Database.load("sqlite:nexo_harness.db");
  if (!q.trim()) {
    return db.select<MemoryEntry[]>(
      "SELECT * FROM memory_entries ORDER BY updated_at DESC LIMIT 50",
    );
  }
  // FTS5 search
  return db.select<MemoryEntry[]>(
    `SELECT me.* FROM memory_entries me
     JOIN memory_fts fts ON me.rowid = fts.rowid
     WHERE memory_fts MATCH ?
     ORDER BY rank LIMIT 50`,
    [q],
  );
}

async function fetchScopes(): Promise<{ scope: string; count: number }[]> {
  const db = await Database.load("sqlite:nexo_harness.db");
  return db.select<{ scope: string; count: number }[]>(
    "SELECT scope, COUNT(*) as count FROM memory_entries GROUP BY scope ORDER BY count DESC",
  );
}

// ── Component ─────────────────────────────────────────────────────────────────

export function ContextPage() {
  const [query, setQuery] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [selectedScope, setSelectedScope] = useState<string | null>(null);

  const handleSearch = useCallback((v: string) => {
    setQuery(v);
    // Simple debounce via timeout ref
    clearTimeout((window as Window & { _ctxTimer?: ReturnType<typeof setTimeout> })._ctxTimer);
    (window as Window & { _ctxTimer?: ReturnType<typeof setTimeout> })._ctxTimer = setTimeout(
      () => setDebouncedQ(v),
      250,
    );
  }, []);

  const { data: entries = [], isLoading } = useQuery({
    queryKey: ["context", "search", debouncedQ],
    queryFn: () => searchMemory(debouncedQ),
    staleTime: 10_000,
  });

  const { data: scopes = [] } = useQuery({
    queryKey: ["context", "scopes"],
    queryFn: fetchScopes,
    staleTime: 30_000,
  });

  const filtered = selectedScope
    ? entries.filter((e) => e.scope === selectedScope)
    : entries;

  return (
    <div className="flex flex-col h-full" style={{ background: "#000000" }}>
      {/* Header */}
      <div
        className="flex-shrink-0 flex items-center justify-between px-5"
        style={{ height: 44, borderBottom: "1px solid rgba(255,255,255,0.05)" }}
      >
        <div className="flex items-center gap-3">
          <span className="text-sm font-medium text-platinum">Context Engine</span>
          <span className="module-id">MODULE 06</span>
          <span className="label-industrial">FTS5</span>
        </div>
      </div>

      {/* Search bar */}
      <div
        className="flex-shrink-0 flex items-center gap-3 px-4 py-2.5"
        style={{ borderBottom: "1px solid rgba(255,255,255,0.04)" }}
      >
        <div className="relative flex-1">
          <Search size={11} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none" />
          <input
            value={query}
            onChange={(e) => handleSearch(e.target.value)}
            placeholder="Search context memory…"
            className="w-full h-8 pl-8 pr-3 rounded text-sm text-platinum placeholder:text-muted outline-none"
            style={{ background: "#0A0A0A", border: "1px solid rgba(255,255,255,0.07)" }}
          />
        </div>

        {/* Scope filter chips */}
        {scopes.length > 0 && (
          <div className="flex items-center gap-1 flex-shrink-0">
            <button
              onClick={() => setSelectedScope(null)}
              className={cn(
                "h-6 px-2 rounded text-2xs font-mono transition-all",
                !selectedScope ? "text-platinum" : "text-muted hover:text-chrome",
              )}
              style={{
                background: !selectedScope ? "rgba(255,255,255,0.08)" : "transparent",
                border: !selectedScope ? "1px solid rgba(255,255,255,0.12)" : "1px solid transparent",
              }}
            >
              ALL
            </button>
            {scopes.slice(0, 4).map((s) => (
              <button
                key={s.scope}
                onClick={() => setSelectedScope(s.scope === selectedScope ? null : s.scope)}
                className={cn(
                  "h-6 px-2 rounded text-2xs font-mono transition-all",
                  selectedScope === s.scope ? "text-platinum" : "text-muted hover:text-chrome",
                )}
                style={{
                  background: selectedScope === s.scope ? "rgba(255,255,255,0.08)" : "transparent",
                  border: selectedScope === s.scope ? "1px solid rgba(255,255,255,0.12)" : "1px solid transparent",
                }}
              >
                {s.scope.toUpperCase()} {s.count}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Results */}
      {isLoading ? (
        <div className="flex-1 flex items-center justify-center">
          <span className="label-industrial">SEARCHING…</span>
        </div>
      ) : filtered.length === 0 ? (
        <EmptyContext hasQuery={!!query} />
      ) : (
        <ScrollArea className="flex-1">
          <div className="p-4 flex flex-col gap-2">
            {filtered.map((e) => <MemoryCard key={e.id} entry={e} />)}
          </div>
        </ScrollArea>
      )}
    </div>
  );
}

function MemoryCard({ entry: e }: { entry: MemoryEntry }) {
  const tags = e.tags ? e.tags.split(",").filter(Boolean) : [];

  return (
    <div
      className="flex flex-col gap-2 px-4 py-3 rounded-lg"
      style={{ background: "#080808", border: "1px solid rgba(255,255,255,0.05)" }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-sm font-medium text-platinum truncate">{e.key}</span>
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          <span
            className="font-mono text-2xs px-1.5 py-px rounded"
            style={{ background: "rgba(255,255,255,0.04)", color: "#6B6B6B" }}
          >
            {e.scope}
          </span>
          <span
            className="font-mono text-2xs px-1.5 py-px rounded"
            style={{ background: "rgba(255,255,255,0.03)", color: "#6B6B6B" }}
          >
            {e.type}
          </span>
        </div>
      </div>

      <p className="text-xs text-muted leading-relaxed whitespace-pre-wrap break-words">
        {e.value.length > 300 ? e.value.slice(0, 300) + "…" : e.value}
      </p>

      {tags.length > 0 && (
        <div className="flex items-center gap-1.5">
          <Tag size={9} className="text-muted" />
          {tags.map((t) => (
            <span
              key={t}
              className="font-mono text-2xs px-1.5 py-px rounded"
              style={{ background: "rgba(255,255,255,0.03)", color: "rgba(255,255,255,0.3)" }}
            >
              {t}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function EmptyContext({ hasQuery }: { hasQuery: boolean }) {
  return (
    <div className="flex-1 flex items-center justify-center p-6">
      <div className="flex flex-col items-center gap-5 max-w-xs text-center">
        <div
          className="font-mono text-6xl font-bold select-none"
          style={{ color: "rgba(255,255,255,0.04)", letterSpacing: "-0.02em" }}
        >
          06
        </div>
        <div className="flex flex-col gap-1.5">
          <h2 className="text-sm font-medium text-platinum">
            {hasQuery ? "No results found" : "Context memory is empty"}
          </h2>
          <p className="text-xs text-muted leading-relaxed">
            {hasQuery
              ? "Try different search terms or clear the filter."
              : "Memory entries will appear here as agent sessions accumulate context."}
          </p>
        </div>
        <div className="flex items-center gap-2 text-muted">
          <Layers size={12} />
          <span className="label-industrial">SQLITE FTS5 POWERED</span>
        </div>
      </div>
    </div>
  );
}
