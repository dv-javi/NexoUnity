import { useQuery } from "@tanstack/react-query";
import Database from "@tauri-apps/plugin-sql";
import { TrendingUp, Zap, Database as DbIcon } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { formatTokens } from "@/lib/utils";

// ── DB queries ────────────────────────────────────────────────────────────────

interface UsageSummary {
  provider_id: string;
  total_sessions: number;
  total_tokens_in: number;
  total_tokens_out: number;
  estimated_cost: number | null;
}

interface DailyStat {
  day: string;
  tokens: number;
  sessions: number;
}

async function fetchUsageSummary(): Promise<UsageSummary[]> {
  const db = await Database.load("sqlite:nexo_harness.db");
  return db.select<UsageSummary[]>(`
    SELECT
      provider_id,
      COUNT(DISTINCT id)       AS total_sessions,
      SUM(token_input)         AS total_tokens_in,
      SUM(token_output)        AS total_tokens_out,
      SUM(estimated_cost_usd)  AS estimated_cost
    FROM usage_metrics
    GROUP BY provider_id
    ORDER BY total_tokens_in + total_tokens_out DESC
  `);
}

async function fetchDailyStats(): Promise<DailyStat[]> {
  const db = await Database.load("sqlite:nexo_harness.db");
  return db.select<DailyStat[]>(`
    SELECT
      DATE(recorded_at) AS day,
      SUM(token_input + token_output) AS tokens,
      COUNT(*) AS sessions
    FROM usage_metrics
    WHERE recorded_at >= DATE('now', '-14 days')
    GROUP BY day
    ORDER BY day ASC
  `);
}

async function fetchTotals(): Promise<{
  sessions: number;
  tokens: number;
  cost: number;
}> {
  const db = await Database.load("sqlite:nexo_harness.db");
  const rows = await db.select<{ sessions: number; tokens: number; cost: number }[]>(`
    SELECT
      COUNT(DISTINCT s.id) AS sessions,
      COALESCE(SUM(s.token_input + s.token_output), 0) AS tokens,
      COALESCE(SUM(u.estimated_cost_usd), 0.0) AS cost
    FROM sessions s
    LEFT JOIN usage_metrics u ON u.provider_id = s.provider_id
  `);
  return rows[0] ?? { sessions: 0, tokens: 0, cost: 0 };
}

// ── Component ─────────────────────────────────────────────────────────────────

export function AnalyticsPage() {
  const { data: totals } = useQuery({
    queryKey: ["analytics", "totals"],
    queryFn: fetchTotals,
    staleTime: 30_000,
  });

  const { data: summary = [] } = useQuery({
    queryKey: ["analytics", "summary"],
    queryFn: fetchUsageSummary,
    staleTime: 30_000,
  });

  const { data: daily = [] } = useQuery({
    queryKey: ["analytics", "daily"],
    queryFn: fetchDailyStats,
    staleTime: 30_000,
  });

  const maxDayTokens = Math.max(...daily.map((d) => d.tokens), 1);

  return (
    <div className="flex flex-col h-full" style={{ background: "#000000" }}>
      {/* Header */}
      <div
        className="flex-shrink-0 flex items-center justify-between px-5"
        style={{ height: 44, borderBottom: "1px solid rgba(255,255,255,0.05)" }}
      >
        <div className="flex items-center gap-3">
          <span className="text-sm font-medium text-platinum">Analytics</span>
          <span className="module-id">MODULE 10</span>
        </div>
        <span className="label-industrial">PHASE 06</span>
      </div>

      <ScrollArea className="flex-1">
        <div className="p-5 flex flex-col gap-6">

          {/* KPI strip */}
          <div className="grid grid-cols-3 gap-3">
            <KpiCard
              icon={<DbIcon size={13} />}
              label="Total Sessions"
              value={String(totals?.sessions ?? 0)}
            />
            <KpiCard
              icon={<Zap size={13} />}
              label="Total Tokens"
              value={formatTokens(totals?.tokens ?? 0)}
            />
            <KpiCard
              icon={<TrendingUp size={13} />}
              label="Est. Cost"
              value={totals?.cost ? `$${totals.cost.toFixed(4)}` : "$0.00"}
            />
          </div>

          {/* 14-day chart */}
          <Section label="14-DAY TOKEN USAGE">
            {daily.length === 0 ? (
              <EmptyMetric label="No usage data yet" />
            ) : (
              <div className="flex items-end gap-1 h-24">
                {daily.map((d) => {
                  const pct = d.tokens / maxDayTokens;
                  return (
                    <div key={d.day} className="flex-1 flex flex-col items-center gap-1 group">
                      <div
                        className="w-full rounded-sm transition-all"
                        style={{
                          height: `${Math.max(pct * 80, 2)}px`,
                          background: "rgba(255,255,255,0.15)",
                          minHeight: 2,
                        }}
                        title={`${d.day}: ${formatTokens(d.tokens)}`}
                      />
                      <span
                        className="font-mono text-2xs opacity-0 group-hover:opacity-100 transition-opacity"
                        style={{ color: "rgba(255,255,255,0.3)", fontSize: 8 }}
                      >
                        {d.day.slice(5)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </Section>

          {/* Per-provider breakdown */}
          <Section label="USAGE BY PROVIDER">
            {summary.length === 0 ? (
              <EmptyMetric label="No provider data yet" />
            ) : (
              <div className="flex flex-col gap-2">
                {summary.map((s) => (
                  <ProviderRow key={s.provider_id} row={s} />
                ))}
              </div>
            )}
          </Section>

        </div>
      </ScrollArea>
    </div>
  );
}

function KpiCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div
      className="flex flex-col gap-2 p-4 rounded-lg"
      style={{ background: "#080808", border: "1px solid rgba(255,255,255,0.06)" }}
    >
      <div className="flex items-center gap-2 text-muted">{icon}<span className="label-industrial">{label}</span></div>
      <span className="text-xl font-semibold text-platinum font-mono">{value}</span>
    </div>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <span className="label-industrial">{label}</span>
        <div className="flex-1 h-px" style={{ background: "rgba(255,255,255,0.04)" }} />
      </div>
      {children}
    </div>
  );
}

function EmptyMetric({ label }: { label: string }) {
  return (
    <div
      className="flex items-center justify-center py-8 rounded"
      style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.04)" }}
    >
      <span className="label-industrial" style={{ color: "rgba(255,255,255,0.15)" }}>{label.toUpperCase()}</span>
    </div>
  );
}

function ProviderRow({ row }: { row: UsageSummary }) {
  const total = row.total_tokens_in + row.total_tokens_out;
  return (
    <div
      className="flex items-center justify-between px-4 py-3 rounded"
      style={{ background: "#080808", border: "1px solid rgba(255,255,255,0.05)" }}
    >
      <div className="flex flex-col gap-0.5">
        <span className="text-sm text-platinum">{row.provider_id}</span>
        <span className="label-industrial">{row.total_sessions} sessions</span>
      </div>
      <div className="flex items-center gap-4 text-right">
        <div className="flex flex-col gap-0.5">
          <span className="font-mono text-xs text-chrome">{formatTokens(total)}</span>
          <span className="label-industrial">tokens</span>
        </div>
        {row.estimated_cost != null && row.estimated_cost > 0 && (
          <div className="flex flex-col gap-0.5">
            <span className="font-mono text-xs text-chrome">${row.estimated_cost.toFixed(4)}</span>
            <span className="label-industrial">cost</span>
          </div>
        )}
      </div>
    </div>
  );
}
