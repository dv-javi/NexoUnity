import {
  Layers, History, Bot, Users, Cpu, Brain,
  Puzzle, Plug, ListTodo, BarChart3, Settings,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAppStore, getActiveModule } from "@/stores/app";
import type { NavSection, Module } from "@/types";

interface PanelSection {
  id: NavSection;
  label: string;
  icon: React.ElementType;
}

const MODULE_SECTIONS: Record<Exclude<Module, "home">, { title: string; sections: PanelSection[] }> = {
  workspace: {
    title: "WORKSPACE",
    sections: [
      { id: "workspace", label: "Files",    icon: Layers },
      { id: "sessions",  label: "Sessions", icon: History },
    ],
  },
  agents: {
    title: "AGENTS",
    sections: [
      { id: "agents", label: "Agents", icon: Bot },
    ],
  },
  intelligence: {
    title: "INTELLIGENCE",
    sections: [
      { id: "accounts",     label: "Provider Network", icon: Users },
      { id: "intelligence", label: "Model Routing",    icon: Cpu },
      { id: "context",      label: "Context Engine",   icon: Brain },
    ],
  },
  extensions: {
    title: "EXTENSIONS",
    sections: [
      { id: "extensions", label: "Extensions",  icon: Puzzle },
      { id: "mcp",        label: "MCP Manager", icon: Plug },
    ],
  },
  system: {
    title: "SYSTEM",
    sections: [
      { id: "tasks",     label: "Tasks",     icon: ListTodo },
      { id: "analytics", label: "Analytics", icon: BarChart3 },
      { id: "settings",  label: "Settings",  icon: Settings },
    ],
  },
};

export function ContextPanel() {
  const { activeSection, setActiveSection } = useAppStore();
  const activeModule = getActiveModule(activeSection);

  if (activeModule === "home") return null;

  const config = MODULE_SECTIONS[activeModule as Exclude<Module, "home">];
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

      {/* Nav items */}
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
    </div>
  );
}
