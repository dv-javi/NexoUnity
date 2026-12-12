import type { NavSection } from "@/types";

const PAGE_INFO: Partial<Record<NavSection, { title: string; phase: string; moduleId: string; description: string }>> = {
  sessions: {
    title: "Sessions",
    phase: "Phase 02",
    moduleId: "02",
    description: "Browse and resume active and historical sessions across all providers.",
  },
  agents: {
    title: "Agents",
    phase: "Phase 02",
    moduleId: "03",
    description: "Multi-agent orchestration with specialized roles, parallel execution, and supervisor-worker architecture.",
  },
  extensions: {
    title: "Extensions",
    phase: "Phase 04",
    moduleId: "05",
    description: "Nexo Extension Engine — install, manage, and configure extensions with a versioned manifest system.",
  },
  context: {
    title: "Context Engine",
    phase: "Phase 04",
    moduleId: "06",
    description: "Token optimization pipeline with Caveman, RTK, and Headroom integrations.",
  },
  intelligence: {
    title: "Model Routing",
    phase: "Phase 05",
    moduleId: "07",
    description: "Intelligent model router with cost-aware, capability-aware, and privacy-first routing modes.",
  },
  tasks: {
    title: "Tasks",
    phase: "Phase 05",
    moduleId: "08",
    description: "Background task queue with priorities, retries, and persistent state.",
  },
  mcp: {
    title: "MCP Manager",
    phase: "Phase 06",
    moduleId: "09",
    description: "Universal MCP server manager — connect, monitor, and configure MCP tools and resources.",
  },
  analytics: {
    title: "Analytics",
    phase: "Phase 06",
    moduleId: "10",
    description: "Token usage, cost tracking, and performance metrics per provider and session.",
  },
};

export function PlaceholderPage({ section }: { section: NavSection }) {
  const info = PAGE_INFO[section];
  const title = info?.title ?? section;
  const phase = info?.phase ?? "Upcoming";
  const moduleId = info?.moduleId ?? "--";
  const description = info?.description ?? "This section is coming in a future phase.";

  return (
    <div className="flex flex-col h-full" style={{ background: "#000000" }}>
      {/* Page header */}
      <div
        className="flex-shrink-0 flex items-center justify-between px-5"
        style={{ height: 44, borderBottom: "1px solid rgba(255,255,255,0.05)" }}
      >
        <div className="flex items-center gap-3">
          <span className="text-sm font-medium text-platinum">{title}</span>
          <span className="module-id">MODULE {moduleId}</span>
        </div>
        <span
          className="font-mono text-2xs px-2 py-1 rounded"
          style={{
            background: "rgba(120,36,216,0.08)",
            border: "1px solid rgba(120,36,216,0.2)",
            color: "rgba(120,36,216,0.7)",
          }}
        >
          {phase.toUpperCase()}
        </span>
      </div>

      {/* Content */}
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-6 max-w-sm text-center">
          {/* Module identifier */}
          <div
            className="font-mono text-6xl font-bold select-none"
            style={{
              color: "rgba(120,36,216,0.08)",
              letterSpacing: "-0.02em",
              lineHeight: 1,
            }}
          >
            {moduleId}
          </div>

          {/* Status badge */}
          <div
            className="flex items-center gap-2 px-3 py-1.5 rounded-full"
            style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)" }}
          >
            <div className="w-1.5 h-1.5 rounded-full" style={{ background: "#EAB308" }} />
            <span className="label-industrial">{phase.toUpperCase()} — PLANNED</span>
          </div>

          <div className="flex flex-col gap-2">
            <h2 className="text-base font-semibold text-platinum">{title}</h2>
            <p className="text-sm text-muted leading-relaxed">{description}</p>
          </div>

          {/* Industrial decoration */}
          <div className="flex items-center gap-2 w-full">
            <div className="flex-1 h-px" style={{ background: "rgba(120,36,216,0.2)" }} />
            <span className="label-industrial">NEXO HARNESS</span>
            <div className="flex-1 h-px" style={{ background: "rgba(120,36,216,0.2)" }} />
          </div>
        </div>
      </div>
    </div>
  );
}
