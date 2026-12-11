import { TitleBar } from "@/components/layout/TitleBar";
import { Badge } from "@/components/ui/badge";
import type { NavSection } from "@/types";

const PAGE_INFO: Partial<Record<NavSection, { title: string; phase: string; description: string }>> = {
  agents: {
    title: "Agents",
    phase: "Phase 02",
    description: "Multi-agent orchestration with specialized roles, parallel execution, and supervisor-worker architecture.",
  },
  extensions: {
    title: "Extensions",
    phase: "Phase 04",
    description: "Nexo Extension Engine — install, manage, and configure extensions with a versioned manifest system.",
  },
  context: {
    title: "Context Engine",
    phase: "Phase 04",
    description: "Token optimization pipeline with Caveman, RTK, and Headroom integrations.",
  },
  intelligence: {
    title: "Intelligence",
    phase: "Phase 05",
    description: "Intelligent model router with cost-aware, capability-aware, and privacy-first routing modes.",
  },
  tasks: {
    title: "Tasks",
    phase: "Phase 05",
    description: "Background task queue with priorities, retries, and persistent state.",
  },
  mcp: {
    title: "MCP Manager",
    phase: "Phase 06",
    description: "Universal MCP server manager — connect, monitor, and configure MCP tools and resources.",
  },
  analytics: {
    title: "Analytics",
    phase: "Phase 06",
    description: "Token usage, cost tracking, and performance metrics per provider and session.",
  },
};

export function PlaceholderPage({ section }: { section: NavSection }) {
  const info = PAGE_INFO[section];
  const title = info?.title ?? section;
  const phase = info?.phase ?? "Upcoming";
  const description = info?.description ?? "This section is coming in a future phase.";

  return (
    <div className="flex flex-col h-full bg-background">
      <TitleBar>
        <div className="flex items-center gap-2 titlebar-no-drag">
          <span className="text-sm font-medium text-text-primary">{title}</span>
          <Badge variant="outline">{phase}</Badge>
        </div>
      </TitleBar>

      <div className="flex-1 flex items-center justify-center p-6">
        <div className="text-center space-y-3 max-w-sm">
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-background-elevated border border-border">
            <div className="w-1.5 h-1.5 rounded-full bg-status-warning animate-pulse" />
            <span className="text-xs text-text-tertiary">{phase} — Planned</span>
          </div>
          <h2 className="text-md font-medium text-text-primary">{title}</h2>
          <p className="text-sm text-text-tertiary leading-relaxed">{description}</p>
        </div>
      </div>
    </div>
  );
}
