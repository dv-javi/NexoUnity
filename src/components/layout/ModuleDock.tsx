import { Home, Layers, Bot, Brain, Puzzle, Settings } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAppStore, getActiveModule } from "@/stores/app";
import type { NavSection, Module } from "@/types";

interface DockModule {
  id: Module;
  icon: React.ElementType;
  section: NavSection;
  label: string;
}

const TOP_MODULES: DockModule[] = [
  { id: "home",         icon: Home,    section: "home",      label: "Home" },
  { id: "workspace",    icon: Layers,  section: "workspace", label: "Workspace" },
  { id: "agents",       icon: Bot,     section: "agents",    label: "Agents" },
  { id: "intelligence", icon: Brain,   section: "accounts",  label: "Intelligence" },
  { id: "extensions",   icon: Puzzle,  section: "extensions",label: "Extensions" },
];

const SYSTEM_MODULE: DockModule = {
  id: "system", icon: Settings, section: "settings", label: "System",
};

export function ModuleDock() {
  const { activeSection, setActiveSection } = useAppStore();
  const activeModule = getActiveModule(activeSection);

  return (
    <div
      className="flex flex-col items-center w-14 h-full flex-shrink-0 py-2 gap-0.5"
      style={{ borderRight: "1px solid rgba(255,255,255,0.05)" }}
    >
      {TOP_MODULES.map(({ id, icon: Icon, section, label }) => (
        <DockButton
          key={id}
          label={label}
          active={activeModule === id}
          onClick={() => setActiveSection(section)}
        >
          <Icon size={16} />
        </DockButton>
      ))}

      <div className="flex-1" />

      <DockButton
        label={SYSTEM_MODULE.label}
        active={activeModule === "system"}
        onClick={() => setActiveSection(SYSTEM_MODULE.section)}
      >
        <Settings size={16} />
      </DockButton>
    </div>
  );
}

function DockButton({
  children, label, active, onClick,
}: {
  children: React.ReactNode;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      title={label}
      className={cn(
        "w-9 h-9 rounded flex items-center justify-center transition-colors duration-100",
        active
          ? "bg-white/[0.08] text-white"
          : "text-white/25 hover:text-white/50 hover:bg-white/[0.04]"
      )}
    >
      {children}
    </button>
  );
}
