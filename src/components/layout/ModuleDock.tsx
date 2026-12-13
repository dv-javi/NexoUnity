import { Layers, Bot, Brain, Puzzle, Settings } from "lucide-react";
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
  // Chats: home is the new-chat screen, so one button covers both.
  { id: "workspace",    icon: Layers,  section: "home",      label: "Chats" },
  { id: "agents",       icon: Bot,     section: "agents",    label: "Agentes" },
  { id: "intelligence", icon: Brain,   section: "accounts",  label: "Inteligencia" },
  { id: "extensions",   icon: Puzzle,  section: "extensions",label: "Extensiones" },
];

const SYSTEM_MODULE: DockModule = {
  id: "system", icon: Settings, section: "settings", label: "Sistema",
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
          active={activeModule === id || (id === "workspace" && activeModule === "home")}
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
        "w-10 h-10 flex items-center justify-center transition-colors duration-100",
        active
          ? "text-[#0a0a0a]"
          : "text-white/[0.22] hover:text-white/50 hover:bg-white/[0.05]"
      )}
      style={{
        clipPath: "polygon(0 0, calc(100% - 5px) 0, 100% 5px, 100% 100%, 0 100%)",
        background: active ? "rgba(237,237,237,0.92)" : undefined,
      }}
    >
      {children}
    </button>
  );
}
