import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useQueryClient } from "@tanstack/react-query";
import { ipc } from "@/lib/ipc";
import { useAuthStore } from "@/stores/auth";
import { useCallback } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { PanelLeft, PanelLeftClose } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAppStore, getActiveModule } from "@/stores/app";
import type { NavSection } from "@/types";

const SECTION_TITLES: Record<NavSection, string> = {
  home:         "",
  workspace:    "Workspace",
  sessions:     "Sessions",
  agents:       "Agents",
  accounts:     "Provider Network",
  extensions:   "Extensions",
  context:      "Context Engine",
  intelligence: "Model Routing",
  tasks:        "Tasks",
  mcp:          "MCP",
  analytics:    "Analytics",
  settings:     "Settings",
};

export function NativeTitleBar() {
  const { activeSection, contextPanelOpen, setContextPanelOpen } = useAppStore();
  const activeModule = getActiveModule(activeSection);
  const panelToggleVisible = activeModule !== "home";

  const handleMouseDown = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0 || e.detail > 1) return;
    const el = e.target as HTMLElement;
    if (el.closest("[data-no-drag], button, a, input, select, [role='button']")) return;
    void getCurrentWindow().startDragging().catch(() => {});
  }, []);

  const title = SECTION_TITLES[activeSection];

  return (
    <div
      className="relative flex items-center h-11 w-full flex-shrink-0 select-none overflow-hidden"
      style={{ background: "#000000", borderBottom: "1px solid rgba(255,255,255,0.05)" }}
      onMouseDown={handleMouseDown}
    >
      {/* ── Left zone ── */}
      <div
        data-no-drag
        className="relative z-10 flex items-center gap-1.5 flex-shrink-0 pl-[var(--traffic-light-offset)]"
      >
        {panelToggleVisible && (
          <button
            className={cn(
              "ml-2 w-7 h-7 flex items-center justify-center rounded",
              "text-white/30 hover:text-white/60 hover:bg-white/[0.06] transition-colors duration-100"
            )}
            onClick={() => setContextPanelOpen(!contextPanelOpen)}
          >
            {contextPanelOpen ? <PanelLeftClose size={13} /> : <PanelLeft size={13} />}
          </button>
        )}

        <div className={cn("flex items-center gap-1.5", !panelToggleVisible && "ml-2")}>
          <span
            className="font-display text-2xs font-semibold leading-none"
            style={{ letterSpacing: "0.14em", color: "rgba(199,199,199,0.5)" }}
          >
            NEXO
          </span>
          <div className="w-px h-2.5" style={{ background: "rgba(255,255,255,0.12)" }} />
          <span
            className="font-display text-2xs font-semibold leading-none"
            style={{ letterSpacing: "0.14em", color: "rgba(199,199,199,0.25)" }}
          >
            UNITY
          </span>
        </div>
      </div>

      {/* ── Center — section title ── */}
      {title && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none">
          <span className="text-xs text-white/22 tracking-[0.06em]">{title}</span>
        </div>
      )}

      {/* ── Right zone ── */}
      <div
        data-no-drag
        className="relative z-10 flex items-center gap-2.5 pr-4 ml-auto flex-shrink-0"
      >
        <SystemStatus />
        <UserAvatar />
      </div>
    </div>
  );
}

function SystemStatus() {
  return (
    <div
      className="w-1.5 h-1.5 rounded-full"
      style={{ background: "rgba(255,255,255,0.15)" }}
      aria-hidden
    />
  );
}

function UserAvatar() {
  const qc = useQueryClient();
  const { user, guest, setUser, setGuest } = useAuthStore();
  const label = user?.name ?? user?.email ?? (guest ? "Invitado" : "");
  const signOut = async () => {
    if (user) await ipc.auth.signOut();
    setUser(null);
    setGuest(false);
    qc.removeQueries({ queryKey: ["auth"] });
    qc.removeQueries({ queryKey: ["account"] });
  };
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        className="w-[22px] h-[22px] rounded-full overflow-hidden border border-white/[0.1] bg-white/[0.06] flex items-center justify-center flex-shrink-0 outline-none"
        title={label || "Cuenta"}
      >
        {user?.avatar ? (
          <img src={user.avatar} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
        ) : (
          <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden>
            <circle cx="5" cy="3.5" r="2" fill="rgba(255,255,255,0.35)" />
            <path d="M1 9.5c0-2.2 1.8-4 4-4s4 1.8 4 4" stroke="rgba(255,255,255,0.35)" strokeWidth="1" fill="none" strokeLinecap="round" />
          </svg>
        )}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={6}
          className="z-50 min-w-[200px] rounded-md p-1"
          style={{ background: "#0A0A0A", border: "1px solid rgba(255,255,255,0.1)" }}
        >
          <div className="px-2.5 py-2">
            <div className="text-xs text-platinum truncate">{label}</div>
            {user?.email && user.name && <div className="text-2xs text-muted truncate">{user.email}</div>}
            {guest && <div className="text-2xs text-muted">Datos solo en este Mac</div>}
          </div>
          <DropdownMenu.Separator className="h-px my-1 bg-white/[0.06]" />
          <DropdownMenu.Item
            onSelect={signOut}
            className="px-2.5 py-1.5 rounded text-xs text-chrome outline-none cursor-default data-[highlighted]:bg-white/[0.06]"
          >
            {guest ? "Iniciar sesión con una cuenta" : "Cerrar sesión"}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
