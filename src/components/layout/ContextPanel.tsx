import {
  Bot, Users, Cpu, Brain,
  Puzzle, Plug, ListTodo, BarChart3, Settings,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ChatsSidebar } from "@/components/layout/ChatsSidebar";
import { useAppStore, getActiveModule } from "@/stores/app";
import type { NavSection, Module } from "@/types";

interface PanelSection {
  id: NavSection;
  label: string;
  icon: React.ElementType;
}

const MODULE_SECTIONS: Record<Exclude<Module, "home">, { title: string; sections: PanelSection[] }> = {
  workspace: {
    title: "CHATS",
    sections: [],
  },
  agents: {
    title: "AGENTES",
    sections: [
      { id: "agents", label: "Agentes", icon: Bot },
    ],
  },
  intelligence: {
    title: "INTELIGENCIA",
    sections: [
      { id: "accounts",     label: "Proveedores", icon: Users },
      { id: "intelligence", label: "Enrutado de modelos",    icon: Cpu },
      { id: "context",      label: "Memoria de contexto",   icon: Brain },
    ],
  },
  extensions: {
    title: "EXTENSIONES",
    sections: [
      { id: "extensions", label: "Plugins y skills",  icon: Puzzle },
      { id: "mcp",        label: "Servidores MCP", icon: Plug },
    ],
  },
  system: {
    title: "SISTEMA",
    sections: [
      { id: "tasks",     label: "Tareas",     icon: ListTodo },
      { id: "analytics", label: "Estadísticas", icon: BarChart3 },
      { id: "settings",  label: "Ajustes",  icon: Settings },
    ],
  },
};

export function ContextPanel() {
  const { activeSection, setActiveSection } = useAppStore();
  const activeModule = getActiveModule(activeSection);

  // Home is the new-chat screen: it shares the chats sidebar with the workspace.
  const config = MODULE_SECTIONS[(activeModule === "home" ? "workspace" : activeModule) as Exclude<Module, "home">];
  if (!config) return null;

  return (
    <div
      className="flex flex-col h-full flex-shrink-0 overflow-hidden"
      style={{ width: 240, borderRight: "1px solid rgba(255,255,255,0.05)" }}
    >
      {/* Panel header */}
      <div
        className="flex items-center px-4 flex-shrink-0"
        style={{ height: 36, borderBottom: "1px solid rgba(255,255,255,0.04)" }}
      >
        <span className="label-industrial">{config.title}</span>
      </div>

      {activeModule === "workspace" || activeModule === "home" ? <ChatsSidebar /> : (
      <nav className="flex-1 overflow-y-auto py-1 px-1.5">
        {config.sections.map(({ id, label, icon: Icon }) => {
          const active = activeSection === id;
          return (
            <button
              key={id}
              onClick={() => setActiveSection(id)}
              className={cn(
                "relative w-full flex items-center gap-2.5 h-8 px-2.5 rounded transition-colors duration-100",
                active
                  ? "nav-active text-platinum"
                  : "text-muted hover:text-chrome hover:bg-white/[0.03]"
              )}
            >
              <Icon size={13} className="flex-shrink-0" />
              <span className="text-xs">{label}</span>
            </button>
          );
        })}
      </nav>
      )}
    </div>
  );
}
