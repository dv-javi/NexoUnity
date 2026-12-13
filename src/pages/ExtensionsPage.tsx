import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search, Loader2, Plus, Trash2, Sparkles, Puzzle, Store, Wand2, RefreshCw, AlertCircle, Star } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { TerminalPanel } from "@/components/terminal/TerminalPanel";
import { ipc } from "@/lib/ipc";
import { cn } from "@/lib/utils";
import type { LibraryAction, LibraryPlugin, LibrarySkill } from "@/types";

type Tab = "plugins" | "mods" | "skills" | "terminal";
const TABS: { id: Tab; label: string }[] = [
  { id: "plugins", label: "Plugins" },
  { id: "mods", label: "Mods" },
  { id: "skills", label: "Skills" },
  { id: "terminal", label: "Terminal" },
];

export function ExtensionsPage() {
  const [tab, setTab] = useState<Tab>("plugins");
  const [query, setQuery] = useState("");
  // Command typed into the terminal when it opens from a "use the terminal" button.
  const [seed, setSeed] = useState<string | undefined>();
  const qc = useQueryClient();
  const { data, isLoading, isFetching } = useQuery({ queryKey: ["library"], queryFn: ipc.library.list });

  const toTerminal = (cmd: string) => {
    setSeed(cmd);
    setTab("terminal");
  };

  return (
    <div className="flex flex-col h-full bg-black">
      <div className="flex-shrink-0 px-8 pt-6 border-b border-white/[0.06]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-lg font-semibold text-platinum tracking-tight">Extensiones</h1>
            <p className="text-xs text-muted mt-0.5">
              Plugins y skills en el formato de Claude Code: lo que instalas aquí también lo usan Claude Code y tus agentes.
            </p>
          </div>
          {tab !== "terminal" && (
            <div className="flex items-center gap-2">
            <button
              onClick={() => qc.invalidateQueries({ queryKey: ["library"] })}
              title="Actualizar"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-muted hover:text-chrome hover:bg-white/[0.04] border border-white/[0.07]"
            >
              <RefreshCw size={12} className={isFetching ? "animate-spin" : ""} />
            </button>
            <div className="relative">
              <Search size={12} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar…"
                className="h-8 w-48 pl-8 pr-3 rounded-lg text-xs text-platinum placeholder:text-muted outline-none bg-white/[0.03] border border-white/[0.07] focus:border-white/20"
              />
            </div>
            </div>
          )}
        </div>
        <div className="flex items-end gap-6 mt-5">
          {TABS.map((t) => {
            const n = t.id === "plugins" || t.id === "mods" ? data?.plugins.filter((p) => p.installed && p.isMod === (t.id === "mods")).length : t.id === "skills" ? data?.skills.length : undefined;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={cn("relative pb-3 text-sm flex items-center gap-2 transition-colors", tab === t.id ? "text-platinum" : "text-muted hover:text-chrome")}
              >
                {t.label}
                {!!n && (
                  <span className={cn("text-[10px] px-1.5 rounded-full tabular-nums", tab === t.id ? "bg-white text-black" : "bg-white/[0.08] text-muted")}>{n}</span>
                )}
                {tab === t.id && <span className="absolute left-0 right-0 -bottom-px h-0.5 rounded-full bg-platinum" />}
              </button>
            );
          })}
        </div>
      </div>

      {tab === "terminal" ? (
        <div className="flex-1 min-h-0 px-8 py-6">
          <TerminalPanel seed={seed} onSeeded={() => setSeed(undefined)} />
        </div>
      ) : (
        <ScrollArea className="flex-1">
          <div className="px-8 py-6">
            {isLoading ? (
              <p className="text-xs text-muted flex items-center gap-2"><Loader2 size={12} className="animate-spin" /> Leyendo tu biblioteca…</p>
            ) : !data?.claudeInstalled ? (
              <Notice>
                Los plugins y skills usan Claude Code. Conecta tu cuenta de Claude en Proveedores (se instala solo) y vuelve aquí.
              </Notice>
            ) : tab === "plugins" || tab === "mods" ? (
              <PluginsView
                key={tab}
                mods={tab === "mods"}
                plugins={data.plugins.filter((p) => p.isMod === (tab === "mods"))}
                marketplaces={data.marketplaces}
                query={query.toLowerCase()}
              />
            ) : (
              <SkillsView skills={data.skills} query={query.toLowerCase()} onInstall={(repo) => toTerminal(`npx skills add ${repo ?? ""}`)} />
            )}
          </div>
        </ScrollArea>
      )}
    </div>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-3 text-xs text-muted">
      <AlertCircle size={14} className="mt-px flex-shrink-0" />
      <span>{children}</span>
    </div>
  );
}

function useLibraryAction() {
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const m = useMutation({
    mutationFn: ({ action, target }: { action: LibraryAction; target: string }) => ipc.library.act(action, target),
    onMutate: () => setError(null),
    onSuccess: (r) => (r.ok ? qc.invalidateQueries({ queryKey: ["library"] }) : setError(r.error ?? "Error desconocido")),
    onError: (e) => setError(String(e)),
  });
  return { ...m, error };
}

// ── Plugins ────────────────────────────────────────────────────────────────

/** Hand-picked starting points, shown first with the reason. Names from claude-plugins-official. */
const RECOMMENDED: Record<string, string> = {
  "superpowers": "Planifica, depura y revisa con método",
  "frontend-design": "Interfaces con diseño cuidado",
  "code-review": "Revisa tus cambios antes de subirlos",
  "commit-commands": "Commits y PRs en un paso",
  "context7": "Documentación actual de cualquier librería",
  "github": "Issues y pull requests sin salir del chat",
  "playwright": "Prueba tu web en un navegador real",
  "security-guidance": "Avisa de fallos de seguridad al editar",
  "typescript-lsp": "Errores de TypeScript al momento",
  "code-modernization": "Mod: moderniza código antiguo paso a paso",
};

const RECOMMENDED_SKILLS = [
  { repo: "anthropics/skills", hint: "Las skills oficiales de Anthropic: documentos, PDF, hojas de cálculo" },
  { repo: "vercel-labs/agent-skills", hint: "Buenas prácticas de React, Next.js y despliegue" },
  { repo: "obra/superpowers", hint: "TDD, depuración sistemática y planes de trabajo" },
];

function PluginsView({ plugins, marketplaces, query, mods }: { plugins: LibraryPlugin[]; marketplaces: string[]; query: string; mods: boolean }) {
  const act = useLibraryAction();
  const [source, setSource] = useState("");
  const shown = plugins.filter((p) => !query || `${p.name} ${p.description} ${p.category ?? ""}`.toLowerCase().includes(query));
  const installed = shown.filter((p) => p.installed);
  const recommended = shown.filter((p) => !p.installed && p.name in RECOMMENDED);
  const available = shown.filter((p) => !p.installed && !(p.name in RECOMMENDED));
  const busyId = act.isPending ? act.variables?.target : undefined;

  const grid = (list: LibraryPlugin[]) => (
    <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))" }}>
      {list.map((p) => (
        <div key={p.id} className="flex flex-col rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4">
          <div className="flex items-start gap-3">
            <span className="w-8 h-8 rounded-lg flex items-center justify-center bg-white/[0.06] text-chrome flex-shrink-0">{p.isMod ? <Wand2 size={14} /> : <Puzzle size={14} />}</span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-platinum truncate">{p.name}</span>
                {p.version && <span className="text-[10px] text-muted">v{p.version}</span>}
              </div>
              <p className="text-2xs text-muted truncate">{p.marketplace}{p.category ? ` · ${p.category}` : ""}</p>
              {RECOMMENDED[p.name] && (
                <span className="inline-flex items-center gap-1 mt-1.5 px-1.5 py-0.5 rounded-md bg-amber-400/10 text-amber-300 text-[10px]">
                  <Star size={9} className="fill-current" /> Recomendado
                </span>
              )}
            </div>
            {p.installed && (
              <button
                onClick={() => act.mutate({ action: p.enabled ? "disable" : "enable", target: p.id })}
                disabled={act.isPending}
                title={p.enabled ? "Desactivar" : "Activar"}
                className={cn("relative w-8 h-[18px] rounded-full transition-colors flex-shrink-0", p.enabled ? "bg-success" : "bg-white/[0.15]")}
              >
                <span className={cn("absolute top-[2px] w-[14px] h-[14px] rounded-full bg-white transition-all", p.enabled ? "left-[16px]" : "left-[2px]")} />
              </button>
            )}
          </div>
          <p className="text-xs text-muted mt-3 line-clamp-2 flex-1">{(!p.installed && RECOMMENDED[p.name]) || p.description || "Sin descripción."}</p>
          <div className="flex items-center gap-2 mt-4">
            {p.installed ? (
              <button
                onClick={() => act.mutate({ action: "uninstall", target: p.id })}
                disabled={act.isPending}
                className="h-8 px-3 rounded-full text-xs text-muted hover:text-chrome border border-white/[0.1] flex items-center gap-1.5 disabled:opacity-40"
              >
                {busyId === p.id ? <Loader2 size={11} className="animate-spin" /> : <Trash2 size={11} />} Desinstalar
              </button>
            ) : (
              <button
                onClick={() => act.mutate({ action: "install", target: p.id })}
                disabled={act.isPending}
                className="h-8 px-4 rounded-full text-xs font-medium bg-[#F2F2F2] text-black flex items-center gap-1.5 disabled:opacity-40"
              >
                {busyId === p.id ? <Loader2 size={11} className="animate-spin" /> : <Plus size={11} />} Instalar
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="space-y-8">
      {mods && (
        <p className="text-xs text-muted -mt-2">
          Los mods cambian la propia interfaz o el comportamiento de Claude: temas, paneles, comandos, avisos. Llegan de los
          marketplaces que añadas abajo; al publicar mods nuevos, aparecen aquí tras pulsar Actualizar.
        </p>
      )}
      {act.error && <Notice>{act.error}</Notice>}
      {installed.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-2xs uppercase tracking-wider text-muted">Instalados · {installed.length}</h2>
          {grid(installed)}
        </section>
      )}
      {recommended.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-2xs uppercase tracking-wider text-amber-300/80 flex items-center gap-1.5"><Star size={11} /> Recomendados para empezar · {recommended.length}</h2>
          {grid(recommended)}
        </section>
      )}
      <section className="space-y-3">
        <h2 className="text-2xs uppercase tracking-wider text-muted">Disponibles · {available.length}</h2>
        {available.length ? grid(available) : <p className="text-xs text-muted">No hay más {mods ? "mods" : "plugins"} en tus marketplaces.</p>}
      </section>
      <section className="space-y-3">
        <h2 className="text-2xs uppercase tracking-wider text-muted flex items-center gap-2"><Store size={12} /> Marketplaces</h2>
        <p className="text-xs text-muted">{marketplaces.join(" · ") || "Ninguno todavía."}</p>
        <form
          className="flex gap-2 max-w-lg"
          onSubmit={(e) => {
            e.preventDefault();
            if (source.trim()) act.mutate({ action: "add-marketplace", target: source.trim() }, { onSuccess: (r) => r.ok && setSource("") });
          }}
        >
          <input
            value={source}
            onChange={(e) => setSource(e.target.value)}
            placeholder="usuario/repositorio de GitHub o URL"
            className="flex-1 h-9 px-3 rounded-lg text-xs text-platinum placeholder:text-muted outline-none bg-white/[0.03] border border-white/[0.08] focus:border-white/20"
          />
          <button
            type="submit"
            disabled={act.isPending || !source.trim()}
            className="h-9 px-4 rounded-full text-xs font-medium bg-[#F2F2F2] text-black disabled:opacity-40 flex items-center gap-1.5"
          >
            {act.isPending && act.variables?.action === "add-marketplace" ? <Loader2 size={11} className="animate-spin" /> : <Plus size={11} />} Añadir marketplace
          </button>
        </form>
      </section>
    </div>
  );
}

// ── Skills ─────────────────────────────────────────────────────────────────

function SkillsView({ skills, query, onInstall }: { skills: LibrarySkill[]; query: string; onInstall: (repo?: string) => void }) {
  const act = useLibraryAction();
  const shown = skills.filter((s) => !query || `${s.name} ${s.description}`.toLowerCase().includes(query));
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <p className="text-xs text-muted">Tus skills están en ~/.claude/skills; las de los plugins vienen con cada plugin.</p>
        <button onClick={() => onInstall()} className="h-8 px-4 rounded-full text-xs font-medium bg-[#F2F2F2] text-black flex items-center gap-1.5 flex-shrink-0">
          <Plus size={11} /> Añadir skill
        </button>
      </div>
      {act.error && <Notice>{act.error}</Notice>}
      {!query && (
        <section className="space-y-3">
          <h2 className="text-2xs uppercase tracking-wider text-amber-300/80 flex items-center gap-1.5"><Star size={11} /> Recomendadas</h2>
          <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))" }}>
            {RECOMMENDED_SKILLS.map((r) => (
              <div key={r.repo} className="flex items-center gap-3 rounded-2xl border border-amber-300/15 bg-amber-300/[0.03] p-4">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-platinum truncate">{r.repo}</p>
                  <p className="text-xs text-muted mt-1 line-clamp-2">{r.hint}</p>
                </div>
                <button onClick={() => onInstall(r.repo)} className="h-8 px-3 rounded-full text-xs font-medium bg-[#F2F2F2] text-black flex items-center gap-1.5 flex-shrink-0">
                  <Plus size={11} /> Añadir
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
      <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))" }}>
        {shown.map((s) => (
          <div key={`${s.source}/${s.name}`} className="group rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4">
            <div className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-lg flex items-center justify-center bg-white/[0.06] text-chrome flex-shrink-0"><Sparkles size={14} /></span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-platinum truncate">{s.name}</p>
                <p className="text-2xs text-muted">{s.source === "user" ? "Tuya" : `Plugin ${s.source}`}</p>
              </div>
              {s.source === "user" && (
                <button
                  onClick={() => act.mutate({ action: "remove-skill", target: s.name })}
                  disabled={act.isPending}
                  title="Eliminar skill"
                  className="w-7 h-7 rounded-md flex items-center justify-center text-muted hover:text-chrome hover:bg-white/[0.06] opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  {act.isPending && act.variables?.target === s.name ? <Loader2 size={11} className="animate-spin" /> : <Trash2 size={12} />}
                </button>
              )}
            </div>
            <p className="text-xs text-muted mt-3 line-clamp-3">{s.description || "Sin descripción."}</p>
          </div>
        ))}
      </div>
      {shown.length === 0 && <p className="text-xs text-muted">No hay skills{query ? " que coincidan" : " todavía"}.</p>}
    </div>
  );
}
