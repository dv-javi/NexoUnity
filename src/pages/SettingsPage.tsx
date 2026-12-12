import { useState } from "react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { useBootStore, type BootMode, type BootDensity } from "@/stores/bootStore";
import { BrandWordmark } from "@/components/ui/brand-wordmark";
import { cn } from "@/lib/utils";
import { ipc } from "@/lib/ipc";

const SETTINGS_SECTIONS = [
  { id: "general",     label: "General" },
  { id: "appearance",  label: "Appearance" },
  { id: "providers",   label: "Providers" },
  { id: "security",    label: "Security" },
  { id: "permissions", label: "Permissions" },
  { id: "performance", label: "Performance" },
  { id: "storage",     label: "Storage" },
  { id: "remote",      label: "Remote Access" },
  { id: "advanced",    label: "Advanced" },
  { id: "about",       label: "About" },
];

export function SettingsPage() {
  return (
    <div className="flex h-full">
      {/* Settings nav */}
      <div
        className="w-44 flex flex-col flex-shrink-0"
        style={{ borderRight: "1px solid rgba(255,255,255,0.05)" }}
      >
        <div className="px-4 h-11 flex items-center border-b border-white/[0.05]">
          <span className="text-xs font-semibold text-white/35 tracking-wider uppercase">Settings</span>
        </div>
        <ScrollArea className="flex-1">
          <nav className="p-1.5 space-y-0.5">
            {SETTINGS_SECTIONS.map((s) => (
              <button
                key={s.id}
                className="w-full flex items-center h-7 px-2.5 rounded text-sm text-muted hover:text-silver hover:bg-white/[0.04] transition-colors text-left"
              >
                {s.label}
              </button>
            ))}
          </nav>
        </ScrollArea>
      </div>

      {/* Settings content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <ScrollArea className="flex-1">
          <div className="p-6 max-w-xl space-y-8">
            <StartupSection />
            <AboutSection />
          </div>
        </ScrollArea>
      </div>
    </div>
  );
}

function StartupSection() {
  const { mode, density, setMode, setDensity } = useBootStore();
  const [replaying, setReplaying] = useState(false);

  function handleReplay() {
    setReplaying(true);
    ipc.window.replaySplash().finally(() => setReplaying(false));
  }

  return (
    <section className="space-y-4">
      <h2 className="text-xs font-semibold text-muted uppercase tracking-wider">Startup Experience</h2>
      <div
        className="rounded-xl p-5 space-y-5"
        style={{ background: "rgba(255,255,255,0.025)", border: "1px solid rgba(255,255,255,0.055)" }}
      >
        {/* Boot mode */}
        <div className="space-y-2">
          <p className="text-xs font-medium text-silver">Boot Animation</p>
          <p className="text-2xs text-muted">Controls the cinematic startup sequence shown when launching Nexo Unity.</p>
          <div className="flex gap-2 mt-2">
            {(["cinematic", "fast", "instant"] as BootMode[]).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={cn(
                  "flex-1 py-1.5 px-2 rounded-lg text-xs capitalize transition-all",
                  mode === m
                    ? "bg-white/[0.1] text-platinum border border-white/[0.15]"
                    : "bg-white/[0.03] text-muted border border-white/[0.06] hover:bg-white/[0.06]"
                )}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        <Separator />

        {/* Replay opening */}
        <div className="space-y-2">
          <p className="text-xs font-medium text-silver">Replay Opening</p>
          <p className="text-2xs text-muted">Watch the opening animation again. The page will reload.</p>
          <button
            onClick={handleReplay}
            disabled={mode === "instant" || replaying}
            className={cn(
              "mt-1.5 h-7 px-3 rounded text-xs transition-all",
              mode === "instant"
                ? "opacity-40 cursor-not-allowed bg-white/[0.03] text-muted border border-white/[0.06]"
                : "bg-white/[0.06] text-silver border border-white/[0.1] hover:bg-white/[0.1]"
            )}
          >
            Replay
          </button>
        </div>

        <Separator />

        {/* Particle density */}
        <div className="space-y-2">
          <p className="text-xs font-medium text-silver">Particle Density</p>
          <p className="text-2xs text-muted">Fragment count in the opening animation. Higher density is heavier on first frame.</p>
          <div className="flex gap-2 mt-2">
            {(["low", "medium", "high"] as BootDensity[]).map((d) => (
              <button
                key={d}
                onClick={() => setDensity(d)}
                className={cn(
                  "flex-1 py-1.5 px-2 rounded-lg text-xs capitalize transition-all",
                  density === d
                    ? "bg-white/[0.1] text-platinum border border-white/[0.15]"
                    : "bg-white/[0.03] text-muted border border-white/[0.06] hover:bg-white/[0.06]"
                )}
              >
                {d}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function AboutSection() {
  return (
    <section className="space-y-4">
      <h2 className="text-xs font-semibold text-muted uppercase tracking-wider">About Nexo Unity</h2>
      <div
        className="rounded-xl p-5 space-y-4"
        style={{ background: "rgba(255,255,255,0.025)", border: "1px solid rgba(255,255,255,0.055)" }}
      >
        <div className="flex items-start gap-4">
          <img
            src="/assets/nexo-n-logo.png"
            alt="Nexo"
            width={40}
            height={40}
            className="rounded-lg flex-shrink-0 opacity-80"
            draggable={false}
          />
          <div className="space-y-2">
            <BrandWordmark width={160} variant="gradient" />
            <p className="text-xs text-muted">Universal AI Agent Orchestration Platform</p>
            <div className="flex items-center gap-2 mt-1.5">
              <Badge variant="outline">v0.1.0</Badge>
              <Badge variant="outline">arm64</Badge>
            </div>
          </div>
        </div>

        <Separator />

        <div className="grid grid-cols-2 gap-4 text-xs">
          <InfoRow label="Ecosystem" value="Nexo Environment" />
          <InfoRow label="Framework"  value="Tauri 2 + React" />
          <InfoRow label="Backend"    value="Rust 1.80" />
          <InfoRow label="Build"      value="macOS ARM64" />
          <InfoRow label="Min macOS"  value="13.0 Ventura" />
          <InfoRow label="Build date" value={new Date().toLocaleDateString()} />
        </div>
      </div>
    </section>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-0.5">
      <p className="text-muted">{label}</p>
      <p className="text-silver font-medium">{value}</p>
    </div>
  );
}
