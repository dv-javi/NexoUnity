import * as Popover from "@radix-ui/react-popover";
import { useQuery } from "@tanstack/react-query";
import { ipc } from "@/lib/ipc";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/stores/app";
import type { ProviderUsage, UsageWindow } from "@/types";

export function useUsage() {
  return useQuery({
    queryKey: ["providers", "usage"],
    queryFn: ipc.providers.usage,
    refetchInterval: 60_000,
    staleTime: 30_000,
  });
}

function resetText(at: number | null): string {
  if (!at) return "";
  const d = new Date(at * 1000);
  const time = d.toLocaleTimeString("es", { hour: "numeric", minute: "2-digit" });
  const sameDay = d.toDateString() === new Date().toDateString();
  return `Se reinicia ${sameDay ? `a las ${time}` : `${d.toLocaleDateString("es", { weekday: "short", day: "numeric" })} ${time}`}`;
}

/** Bar color shifts from white to amber to red as the limit nears. */
function barColor(p: number) {
  return p >= 90 ? "#EF4444" : p >= 70 ? "#F59E0B" : "#E8E8E8";
}

export function UsageBar({ w }: { w: UsageWindow }) {
  const p = Math.max(0, Math.min(100, w.usedPercent));
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-3 text-xs">
        <span className="text-chrome">{w.label}</span>
        <span className="text-muted tabular-nums">
          {resetText(w.resetsAt)}
          <span className="ml-2 text-silver">{Math.round(p)}%</span>
        </span>
      </div>
      <div className="h-1.5 rounded-full overflow-hidden bg-white/[0.07]">
        <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${p}%`, background: barColor(p) }} />
      </div>
    </div>
  );
}

export function UsageBlock({ u }: { u: ProviderUsage }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs">
        <span className="text-platinum font-medium">{u.name}</span>
        {u.plan && <span className="text-muted">{u.plan}</span>}
      </div>
      {u.windows.map((w) => <UsageBar key={w.label} w={w} />)}
      {u.spend && <p className="text-2xs text-muted tabular-nums">{u.spend}</p>}
    </div>
  );
}

/** Title-bar pill: the tightest limit at a glance, full breakdown on click. */
export function UsageMeter() {
  const { data = [] } = useUsage();
  const setActiveSection = useAppStore((s) => s.setActiveSection);
  const top = data.flatMap((u) => u.windows.map((w) => ({ u, w }))).sort((a, b) => b.w.usedPercent - a.w.usedPercent)[0];

  return (
    <Popover.Root>
      <Popover.Trigger
        className="h-6 px-2 rounded-md flex items-center gap-2 text-2xs text-muted hover:text-chrome hover:bg-white/[0.05] outline-none transition-colors"
        title="Uso de tus planes"
      >
        {top ? (
          <>
            <span className="w-10 h-1 rounded-full overflow-hidden bg-white/[0.1]">
              <span className="block h-full rounded-full" style={{ width: `${top.w.usedPercent}%`, background: barColor(top.w.usedPercent) }} />
            </span>
            <span className="tabular-nums">{Math.round(top.w.usedPercent)}%</span>
          </>
        ) : (
          <span>Uso</span>
        )}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          className="z-50 w-[340px] rounded-xl p-4 space-y-5 outline-none"
          style={{ background: "#0C0C0C", border: "1px solid rgba(255,255,255,0.1)", boxShadow: "0 16px 40px rgba(0,0,0,0.6)" }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted">Límites de uso</span>
            <Popover.Close
              onClick={() => setActiveSection("accounts")}
              className="text-xs text-chrome hover:text-platinum"
            >
              Proveedores →
            </Popover.Close>
          </div>
          {data.length ? (
            data.map((u, i) => (
              <div key={u.providerId} className={cn(i > 0 && "pt-4 border-t border-white/[0.06]")}>
                <UsageBlock u={u} />
              </div>
            ))
          ) : (
            <p className="text-xs text-muted leading-relaxed">
              Inicia sesión con ChatGPT o conecta OpenRouter para ver aquí tus límites de 5 horas, semanales y el gasto.
            </p>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
