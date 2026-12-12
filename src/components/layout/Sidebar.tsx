import { useCallback } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Home, Layers, History, Bot, Users, Puzzle, Brain,
  Cpu, ListTodo, Plug, BarChart3, Settings, Plus,
  ChevronLeft, ChevronRight, Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/stores/app";
import type { NavSection } from "@/types";

interface NavItem {
  id: NavSection;
  label: string;
  icon: React.ReactNode;
  moduleNum: string;
}

interface NavGroup {
  id: string;
  label: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    id: "core",
    label: "WORKSPACE",
    items: [
      { id: "home",      label: "Home",          icon: <Home size={14} />,    moduleNum: "00" },
      { id: "workspace", label: "Workspace",      icon: <Layers size={14} />,  moduleNum: "01" },
      { id: "sessions",  label: "Sessions",       icon: <History size={14} />, moduleNum: "02" },
      { id: "agents",    label: "Agents",         icon: <Bot size={14} />,     moduleNum: "03" },
    ],
  },
  {
    id: "intelligence",
    label: "INTELLIGENCE",
    items: [
      { id: "accounts",     label: "Accounts",       icon: <Users size={14} />,   moduleNum: "04" },
      { id: "extensions",   label: "Extensions",     icon: <Puzzle size={14} />,  moduleNum: "05" },
      { id: "context",      label: "Context Engine", icon: <Brain size={14} />,   moduleNum: "06" },
      { id: "intelligence", label: "Model Routing",  icon: <Cpu size={14} />,     moduleNum: "07" },
    ],
  },
  {
    id: "system",
    label: "SYSTEM",
    items: [
      { id: "tasks",     label: "Tasks",     icon: <ListTodo size={14} />,  moduleNum: "08" },
      { id: "mcp",       label: "MCP",       icon: <Plug size={14} />,      moduleNum: "09" },
      { id: "analytics", label: "Analytics", icon: <BarChart3 size={14} />, moduleNum: "10" },
    ],
  },
];

export function Sidebar() {
  const { sidebarCollapsed, setSidebarCollapsed, activeSection, setActiveSection } = useAppStore();
  const navigate = useCallback((id: NavSection) => setActiveSection(id), [setActiveSection]);

  return (
    <motion.aside
      animate={{ width: sidebarCollapsed ? 52 : 200 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="relative flex flex-col h-full flex-shrink-0 overflow-hidden"
      style={{ background: "#000000", borderRight: "1px solid rgba(255,255,255,0.05)" }}
    >
      {/* New Session primary action */}
      <div className="flex-shrink-0 p-2 pb-1">
        <button
          onClick={() => navigate("workspace")}
          title="New Session"
          className={cn(
            "w-full flex items-center rounded transition-all duration-150 active:opacity-70",
            sidebarCollapsed ? "h-9 justify-center" : "h-8 gap-2.5 px-2.5"
          )}
          style={{
            background: "linear-gradient(135deg, rgba(120,36,216,0.2) 0%, rgba(131,17,140,0.12) 100%)",
            border: "1px solid rgba(120,36,216,0.28)",
            boxShadow: "0 0 12px rgba(120,36,216,0.08), inset 0 1px 0 rgba(255,255,255,0.04)",
          }}
        >
          <Plus size={13} className="flex-shrink-0" style={{ color: "#7824D8" }} />
          <AnimatePresence>
            {!sidebarCollapsed && (
              <motion.div
                initial={{ opacity: 0, width: 0 }}
                animate={{ opacity: 1, width: "auto" }}
                exit={{ opacity: 0, width: 0 }}
                transition={{ duration: 0.15 }}
                className="flex items-center justify-between flex-1 overflow-hidden min-w-0"
              >
                <span className="text-xs font-medium text-platinum whitespace-nowrap">New Session</span>
                <span className="font-mono text-2xs whitespace-nowrap" style={{ color: "rgba(120,36,216,0.5)" }}>⌘N</span>
              </motion.div>
            )}
          </AnimatePresence>
        </button>
      </div>

      {/* Top hairline */}
      <div className="flex-shrink-0 mx-2" style={{ height: 1, background: "rgba(255,255,255,0.04)" }} />

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto overflow-x-hidden py-1 px-1.5 space-y-px">
        {NAV_GROUPS.map((group, gi) => (
          <div key={group.id}>
            {/* Group header */}
            <AnimatePresence>
              {!sidebarCollapsed && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.15 }}
                  className="overflow-hidden"
                >
                  <div className="px-2 pt-3 pb-1 flex items-center justify-between">
                    <span className="label-industrial">{group.label}</span>
                    <span className="module-id">{String(gi).padStart(2, "0")}</span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {group.items.map((item) => (
              <NavItemButton
                key={item.id}
                item={item}
                active={activeSection === item.id}
                collapsed={sidebarCollapsed}
                onClick={() => navigate(item.id)}
              />
            ))}

            {gi < NAV_GROUPS.length - 1 && (
              <div className="mx-2 my-2" style={{ height: 1, background: "rgba(255,255,255,0.03)" }} />
            )}
          </div>
        ))}
      </nav>

      {/* Footer */}
      <div className="flex-shrink-0" style={{ borderTop: "1px solid rgba(255,255,255,0.04)" }}>
        <div className="p-1.5">
          <NavItemButton
            item={{ id: "settings", label: "Settings", icon: <Settings size={14} />, moduleNum: "11" }}
            active={activeSection === "settings"}
            collapsed={sidebarCollapsed}
            onClick={() => navigate("settings")}
          />
        </div>

        {!sidebarCollapsed && (
          <div
            className="px-3 py-2 flex items-center justify-between"
            style={{ borderTop: "1px solid rgba(255,255,255,0.03)" }}
          >
            <div className="flex items-center gap-1.5">
              <div className="status-dot status-dot-connected" />
              <span className="font-mono text-2xs" style={{ color: "rgba(120,36,216,0.6)" }}>RUNTIME OK</span>
            </div>
            <span className="module-id">v0.1</span>
          </div>
        )}

        <button
          onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
          className="w-full flex items-center justify-center h-6 transition-colors hover:bg-white/[0.03] text-muted hover:text-chrome"
          style={{ borderTop: "1px solid rgba(255,255,255,0.03)" }}
          title={sidebarCollapsed ? "Expand Command Rail" : "Collapse"}
        >
          {sidebarCollapsed ? <ChevronRight size={10} /> : <ChevronLeft size={10} />}
        </button>
      </div>
    </motion.aside>
  );
}

function NavItemButton({
  item, active, collapsed, onClick,
}: {
  item: NavItem;
  active: boolean;
  collapsed: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      title={collapsed ? item.label : undefined}
      className={cn(
        "relative w-full flex items-center rounded transition-all duration-100 group",
        collapsed ? "h-8 justify-center" : "h-7 gap-2.5 px-2.5",
        active ? "rail-active" : "text-muted hover:text-chrome hover:bg-white/[0.03]"
      )}
    >
      <span className={cn(
        "flex-shrink-0 transition-colors",
        active ? "" : "group-hover:text-chrome"
      )}
        style={{ color: active ? "#7824D8" : undefined }}
      >
        {item.icon}
      </span>

      <AnimatePresence>
        {!collapsed && (
          <motion.div
            initial={{ opacity: 0, width: 0 }}
            animate={{ opacity: 1, width: "auto" }}
            exit={{ opacity: 0, width: 0 }}
            transition={{ duration: 0.12 }}
            className="flex items-center justify-between flex-1 overflow-hidden min-w-0"
          >
            <span className={cn(
              "text-xs whitespace-nowrap transition-colors",
              active ? "text-platinum font-medium" : "group-hover:text-chrome"
            )}>
              {item.label}
            </span>
            {active
              ? <Zap size={9} style={{ color: "rgba(120,36,216,0.6)", flexShrink: 0 }} />
              : <span className="module-id flex-shrink-0">{item.moduleNum}</span>
            }
          </motion.div>
        )}
      </AnimatePresence>
    </button>
  );
}
