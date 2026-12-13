import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, FolderOpen, History, Plus, Search } from "lucide-react";
import { ipc } from "@/lib/ipc";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/stores/app";

const SHOWN = 6; // chats per project before "Ver más"

/** Claude Code's chats, grouped by project folder, as in the Claude app's sidebar. */
export function ChatsSidebar() {
  const { chat, openChat, activeSection, setActiveSection } = useAppStore();
  const [query, setQuery] = useState("");
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const { data: projects = [], isLoading } = useQuery({ queryKey: ["chats"], queryFn: ipc.chats.list, refetchInterval: 15_000 });

  const q = query.trim().toLowerCase();
  const shown = projects
    .map((p) => ({ ...p, chats: q ? p.chats.filter((c) => c.title.toLowerCase().includes(q)) : p.chats }))
    .filter((p) => p.chats.length > 0 || (q && p.name.toLowerCase().includes(q)));

  const newChat = async () => {
    const cwd = chat.cwd ?? (await ipc.dialog.pickFolder("Carpeta del nuevo chat"));
    if (cwd) openChat(cwd, null);
  };

  const row = "w-full flex items-center gap-2.5 h-8 px-2.5 rounded-md text-xs transition-colors";

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="px-1.5 pt-2 space-y-0.5 flex-shrink-0">
        <button onClick={newChat} className={cn(row, "text-chrome hover:bg-white/[0.05]")}>
          <Plus size={14} /> Nuevo chat
        </button>
        <label className={cn(row, "text-muted focus-within:bg-white/[0.04] hover:bg-white/[0.03] cursor-text")}>
          <Search size={13} className="flex-shrink-0" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar"
            className="flex-1 min-w-0 bg-transparent outline-none text-chrome placeholder:text-muted"
          />
        </label>
        <button onClick={() => void ipc.dialog.pickFolder("Abrir proyecto").then((p) => p && openChat(p, null))} className={cn(row, "text-muted hover:text-chrome hover:bg-white/[0.03]")}>
          <FolderOpen size={13} /> Abrir proyecto
        </button>
        <button
          onClick={() => setActiveSection("sessions")}
          className={cn(row, activeSection === "sessions" ? "bg-white/[0.06] text-platinum" : "text-muted hover:text-chrome hover:bg-white/[0.03]")}
        >
          <History size={13} /> Historial
        </button>
      </div>

      <nav className="flex-1 min-h-0 overflow-y-auto px-1.5 pt-4 pb-3 space-y-4">
        {isLoading && <p className="px-2.5 text-2xs text-muted">Cargando chats…</p>}
        {!isLoading && shown.length === 0 && (
          <p className="px-2.5 text-2xs text-muted">{q ? "Sin resultados." : "Aún no hay chats de Claude Code."}</p>
        )}
        {shown.map((p) => {
          const isClosed = closed[p.path] && !q;
          const list = expanded[p.path] || q ? p.chats : p.chats.slice(0, SHOWN);
          return (
            <div key={p.path}>
              <button
                onClick={() => setClosed((c) => ({ ...c, [p.path]: !c[p.path] }))}
                title={p.path}
                className="flex items-center gap-1 px-2.5 h-6 text-2xs font-medium text-muted hover:text-chrome"
              >
                <span className="truncate max-w-[170px]">{p.name}</span>
                <ChevronDown size={11} className={cn("transition-transform", isClosed && "-rotate-90")} />
              </button>
              {!isClosed && (
                <div className="mt-0.5 space-y-px">
                  {list.map((c) => {
                    const active = activeSection === "workspace" && chat.id === c.id;
                    return (
                      <button
                        key={c.id}
                        onClick={() => openChat(p.path, c.id)}
                        title={c.title}
                        className={cn(
                          "w-full text-left h-8 px-2.5 rounded-md text-xs truncate transition-colors",
                          active ? "bg-white/[0.08] text-platinum" : "text-chrome/80 hover:bg-white/[0.04] hover:text-platinum",
                        )}
                      >
                        {c.title}
                      </button>
                    );
                  })}
                  {p.chats.length > list.length && (
                    <button onClick={() => setExpanded((e) => ({ ...e, [p.path]: true }))} className="px-2.5 h-7 text-2xs text-muted hover:text-chrome">
                      Ver {p.chats.length - list.length} más
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </nav>
    </div>
  );
}
