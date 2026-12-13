import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Loader2, Plus, Search, ShieldAlert, Trash2 } from "lucide-react";
import { dbSessions, type DbSession } from "@/lib/db";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/stores/app";

const NO_FOLDER = "Sin carpeta";
const folderOf = (s: DbSession) => s.workspace_path?.split("/").filter(Boolean).pop() ?? NO_FOLDER;

/** Nexo's chats, grouped by project folder, as in the Claude app's sidebar. */
export function ChatsSidebar() {
  const { chatId, openChat, newChat, activeSection } = useAppStore();
  const qc = useQueryClient();
  const [query, setQuery] = useState("");
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const { data: chats = [] } = useQuery({ queryKey: ["sessions", "chats"], queryFn: () => dbSessions.list(300), refetchInterval: 3000 });

  const q = query.trim().toLowerCase();
  const groups = new Map<string, DbSession[]>();
  for (const c of chats) {
    if (q && !(c.title ?? "").toLowerCase().includes(q)) continue;
    const k = folderOf(c);
    groups.set(k, [...(groups.get(k) ?? []), c]);
  }

  const remove = async (id: string) => {
    await dbSessions.delete(id);
    if (id === chatId) newChat();
    void qc.invalidateQueries({ queryKey: ["sessions"] });
  };

  const row = "w-full flex items-center gap-2.5 h-8 px-2.5 rounded-md text-xs transition-colors";

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="px-1.5 pt-2 space-y-0.5 flex-shrink-0">
        <button
          onClick={newChat}
          className={cn(row, activeSection === "home" ? "bg-white/[0.06] text-platinum" : "text-chrome hover:bg-white/[0.05]")}
        >
          <Plus size={14} /> Nuevo chat
        </button>
        <label className={cn(row, "text-muted focus-within:bg-white/[0.04] hover:bg-white/[0.03] cursor-text")}>
          <Search size={13} className="flex-shrink-0" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar chats"
            className="flex-1 min-w-0 bg-transparent outline-none text-chrome placeholder:text-muted"
          />
        </label>
      </div>

      <nav className="flex-1 min-h-0 overflow-y-auto px-1.5 pt-4 pb-3 space-y-4">
        {groups.size === 0 && (
          <p className="px-2.5 text-2xs text-muted">{q ? "Sin resultados." : "Aún no hay chats. Empieza uno con Nuevo chat."}</p>
        )}
        {[...groups].map(([folder, list]) => (
          <div key={folder}>
            <button
              onClick={() => setClosed((c) => ({ ...c, [folder]: !c[folder] }))}
              title={list[0].workspace_path ?? undefined}
              className="flex items-center gap-1 px-2.5 h-6 text-2xs font-medium text-muted hover:text-chrome"
            >
              <span className="truncate max-w-[170px]">{folder}</span>
              <ChevronDown size={11} className={cn("transition-transform", closed[folder] && "-rotate-90")} />
            </button>
            {!closed[folder] && (
              <div className="mt-0.5 space-y-px">
                {list.map((c) => {
                  const active = activeSection === "workspace" && chatId === c.id;
                  return (
                    <div
                      key={c.id}
                      className={cn(
                        "group flex items-center h-8 pl-2.5 pr-1 rounded-md transition-colors",
                        active ? "bg-white/[0.08] text-platinum" : "text-chrome/80 hover:bg-white/[0.04] hover:text-platinum",
                      )}
                    >
                      <button onClick={() => openChat(c.id)} title={c.title ?? undefined} className="flex-1 min-w-0 flex items-center gap-2 text-left text-xs h-full">
                        <span className="truncate">{c.title || "Chat sin título"}</span>
                        {c.status === "running" && <Loader2 size={11} className="flex-shrink-0 animate-spin text-muted" />}
                        {c.permission_request && <ShieldAlert size={11} className="flex-shrink-0 text-amber-400" />}
                      </button>
                      <button
                        onClick={() => void remove(c.id)}
                        title="Borrar chat"
                        className="w-6 h-6 flex-shrink-0 rounded flex items-center justify-center text-muted hover:text-chrome opacity-0 group-hover:opacity-100"
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ))}
      </nav>
    </div>
  );
}
