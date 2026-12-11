import { motion, AnimatePresence } from "motion/react";
import {
  Home,
  LayoutDashboard,
  Bot,
  Users,
  Puzzle,
  Zap,
  Route,
  ListTodo,
  Server,
  BarChart3,
  Settings,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/stores/app";
import { Tooltip, TooltipProvider } from "@/components/ui/tooltip";
import type { NavSection } from "@/types";

interface NavItem {
  id: NavSection;
  label: string;
  icon: React.ElementType;
  group?: string;
}

const NAV_ITEMS: NavItem[] = [
  { id: "home", label: "Home", icon: Home, group: "main" },
  { id: "workspace", label: "Workspace", icon: LayoutDashboard, group: "main" },
  { id: "agents", label: "Agents", icon: Bot, group: "main" },
  { id: "accounts", label: "Accounts", icon: Users, group: "tools" },
  { id: "extensions", label: "Extensions", icon: Puzzle, group: "tools" },
  { id: "context", label: "Context Engine", icon: Zap, group: "tools" },
  { id: "intelligence", label: "Intelligence", icon: Route, group: "tools" },
  { id: "tasks", label: "Tasks", icon: ListTodo, group: "system" },
  { id: "mcp", label: "MCP", icon: Server, group: "system" },
  { id: "analytics", label: "Analytics", icon: BarChart3, group: "system" },
  { id: "settings", label: "Settings", icon: Settings, group: "system" },
];

const GROUPS = [
  { id: "main", label: null },
  { id: "tools", label: "Tools" },
  { id: "system", label: "System" },
];

export function Sidebar() {
  const { activeSection, sidebarCollapsed, setActiveSection, setSidebarCollapsed } =
    useAppStore();

  return (
    <TooltipProvider>
      <motion.aside
        animate={{ width: sidebarCollapsed ? 56 : 200 }}
        transition={{ duration: 0.2, ease: [0.4, 0, 0.2, 1] }}
        className="relative flex flex-col h-full bg-background-secondary border-r border-border flex-shrink-0 overflow-hidden"
      >
        {/* Logo */}
        <div
          className="titlebar-drag flex items-center h-11 px-3 border-b border-border flex-shrink-0"
        >
          <div className="flex items-center gap-2 titlebar-no-drag">
            <NexoLogo />
            <AnimatePresence>
              {!sidebarCollapsed && (
                <motion.div
                  initial={{ opacity: 0, x: -4 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -4 }}
                  transition={{ duration: 0.15 }}
                  className="flex flex-col min-w-0"
                >
                  <span className="text-sm font-semibold text-text-primary leading-none">
                    Nexo Harness
                  </span>
                  <span className="text-2xs text-text-tertiary leading-none mt-0.5">
                    v0.1.0
                  </span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto py-2 space-y-0.5 px-1.5">
          {GROUPS.map((group) => {
            const items = NAV_ITEMS.filter((i) => i.group === group.id);
            return (
              <div key={group.id}>
                {group.label && !sidebarCollapsed && (
                  <div className="px-2 py-1.5 mt-2">
                    <span className="text-2xs font-medium text-text-disabled uppercase tracking-wider">
                      {group.label}
                    </span>
                  </div>
                )}
                {group.label && sidebarCollapsed && (
                  <div className="border-t border-border my-1" />
                )}
                {items.map((item) => (
                  <NavItemButton
                    key={item.id}
                    item={item}
                    isActive={activeSection === item.id}
                    collapsed={sidebarCollapsed}
                    onClick={() => setActiveSection(item.id)}
                  />
                ))}
              </div>
            );
          })}
        </nav>

        {/* Collapse toggle */}
        <div className="flex-shrink-0 border-t border-border p-1.5">
          <Tooltip content={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} side="right">
            <button
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              className="w-full flex items-center justify-center h-7 rounded text-text-disabled hover:text-text-secondary hover:bg-white/[0.04] transition-colors"
            >
              {sidebarCollapsed ? (
                <ChevronRight size={14} />
              ) : (
                <ChevronLeft size={14} />
              )}
            </button>
          </Tooltip>
        </div>
      </motion.aside>
    </TooltipProvider>
  );
}

function NavItemButton({
  item,
  isActive,
  collapsed,
  onClick,
}: {
  item: NavItem;
  isActive: boolean;
  collapsed: boolean;
  onClick: () => void;
}) {
  const Icon = item.icon;

  const button = (
    <motion.button
      onClick={onClick}
      whileTap={{ scale: 0.97 }}
      className={cn(
        "relative w-full flex items-center gap-2.5 h-8 px-2 rounded text-sm transition-colors duration-100",
        isActive
          ? "bg-white/[0.08] text-text-primary"
          : "text-text-secondary hover:text-text-primary hover:bg-white/[0.04]"
      )}
    >
      {isActive && (
        <motion.div
          layoutId="nav-indicator"
          className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-4 bg-white rounded-full"
          transition={{ duration: 0.2 }}
        />
      )}
      <Icon size={15} className="flex-shrink-0" />
      <AnimatePresence>
        {!collapsed && (
          <motion.span
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.1 }}
            className="truncate text-left"
          >
            {item.label}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );

  if (collapsed) {
    return (
      <Tooltip content={item.label} side="right" delayDuration={0}>
        {button}
      </Tooltip>
    );
  }

  return button;
}

function NexoLogo() {
  return (
    <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-white/15 to-white/5 border border-white/10 flex items-center justify-center flex-shrink-0 shadow-inner-sm">
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
        <path
          d="M3 3L8 13L13 3"
          stroke="white"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M3 3H13"
          stroke="white"
          strokeWidth="1.5"
          strokeLinecap="round"
          opacity="0.5"
        />
      </svg>
    </div>
  );
}
