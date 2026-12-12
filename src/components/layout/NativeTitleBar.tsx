import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useSignOut } from "@/components/auth/useSignOut";
import { useAuthStore } from "@/stores/auth";
import { UsageMeter } from "@/components/usage/UsageMeter";
import { useCallback } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { PanelLeft, PanelLeftClose } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAppStore, getActiveModule } from "@/stores/app";
import type { NavSection } from "@/types";

const SECTION_TITLES: Record<NavSection, string> = {
  home:         "Inicio",
  workspace:    "Workspace",
  sessions:     "Sesiones",
  agents:       "Agentes",
  accounts:     "Proveedores",
  extensions:   "Extensiones",
  context:      "Contexto",
  intelligence: "Enrutado de modelos",
  tasks:        "Tareas",
  mcp:          "MCP",
  analytics:    "Analítica",
  settings:     "Ajustes",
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

  return (
    <div
      className="relative flex items-center h-11 w-full flex-shrink-0 select-none"
      style={{ background: "linear-gradient(180deg, #0A0A0A 0%, #050505 100%)", borderBottom: "1px solid rgba(255,255,255,0.06)" }}
      onMouseDown={handleMouseDown}
    >
      <div className="flex items-center gap-2 flex-shrink-0 pl-[var(--traffic-light-offset)]">
        {panelToggleVisible && (
          <button
            data-no-drag
            className="ml-1 w-7 h-7 flex items-center justify-center rounded-md text-white/35 hover:text-white/70 hover:bg-white/[0.06] transition-colors"
            onClick={() => setContextPanelOpen(!contextPanelOpen)}
            title={contextPanelOpen ? "Ocultar panel" : "Mostrar panel"}
          >
            {contextPanelOpen ? <PanelLeftClose size={14} /> : <PanelLeft size={14} />}
          </button>
        )}
        <div className={cn("flex items-center gap-2 pointer-events-none", !panelToggleVisible && "ml-2")}>
          <img src="/assets/nexo-n-mark.png" alt="" className="w-4 h-4 object-contain opacity-80" draggable={false} />
          <span className="text-xs font-medium text-white/70">Nexo Unity</span>
          <span className="text-xs text-white/20">/</span>
          <span className="text-xs text-white/45">{SECTION_TITLES[activeSection]}</span>
        </div>
      </div>

      <div data-no-drag className="flex items-center gap-2 pr-3 ml-auto flex-shrink-0">
        <UsageMeter />
        <UserAvatar />
      </div>
    </div>
  );
}

function UserAvatar() {
  const { user, guest } = useAuthStore();
  const signOut = useSignOut();
  const label = user?.name ?? user?.email ?? (guest ? "Invitado" : "");
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        className="w-6 h-6 rounded-full overflow-hidden border border-white/[0.1] bg-white/[0.06] flex items-center justify-center flex-shrink-0 outline-none"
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
