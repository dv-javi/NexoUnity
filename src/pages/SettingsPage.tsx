import { TitleBar } from "@/components/layout/TitleBar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";

const SETTINGS_SECTIONS = [
  { id: "general", label: "General" },
  { id: "appearance", label: "Appearance" },
  { id: "providers", label: "Providers" },
  { id: "security", label: "Security" },
  { id: "permissions", label: "Permissions" },
  { id: "performance", label: "Performance" },
  { id: "storage", label: "Storage" },
  { id: "remote", label: "Remote Access" },
  { id: "advanced", label: "Advanced" },
  { id: "about", label: "About" },
];

export function SettingsPage() {
  return (
    <div className="flex h-full bg-background">
      {/* Settings sidebar */}
      <div className="w-48 border-r border-border flex flex-col flex-shrink-0">
        <div className="titlebar-drag h-11 flex items-center px-4 border-b border-border flex-shrink-0">
          <span className="titlebar-no-drag text-sm font-medium text-text-primary">Settings</span>
        </div>
        <ScrollArea className="flex-1">
          <nav className="p-1.5 space-y-0.5">
            {SETTINGS_SECTIONS.map((s) => (
              <button
                key={s.id}
                className="w-full flex items-center h-7 px-2.5 rounded text-sm text-text-secondary hover:text-text-primary hover:bg-white/[0.04] transition-colors text-left"
              >
                {s.label}
              </button>
            ))}
          </nav>
        </ScrollArea>
      </div>

      {/* Settings content */}
      <div className="flex-1 flex flex-col">
        <TitleBar>
          <div className="titlebar-drag w-full" />
        </TitleBar>
        <ScrollArea className="flex-1">
          <div className="p-6 max-w-xl space-y-8">
            <AboutSection />
          </div>
        </ScrollArea>
      </div>
    </div>
  );
}

function AboutSection() {
  return (
    <section className="space-y-4">
      <h2 className="text-sm font-medium text-text-secondary">About Nexo Harness</h2>
      <div className="rounded-lg border border-border bg-background-secondary p-5 space-y-4">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-white/10 to-white/5 border border-white/10 flex items-center justify-center flex-shrink-0">
            <svg width="22" height="22" viewBox="0 0 16 16" fill="none">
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
          <div className="space-y-1">
            <h3 className="text-md font-semibold text-text-primary">Nexo Harness</h3>
            <p className="text-xs text-text-tertiary">Universal AI Agent Orchestration Platform</p>
            <div className="flex items-center gap-2 mt-1.5">
              <Badge variant="outline">v0.1.0</Badge>
              <Badge variant="outline">Phase 01</Badge>
              <Badge variant="outline">arm64</Badge>
            </div>
          </div>
        </div>

        <Separator />

        <div className="grid grid-cols-2 gap-4 text-xs">
          <InfoRow label="Ecosystem" value="Nexo Environment" />
          <InfoRow label="Framework" value="Tauri 2 + React" />
          <InfoRow label="Backend" value="Rust 1.100" />
          <InfoRow label="Node.js" value="v24.14" />
          <InfoRow label="Build target" value="macOS ARM64" />
          <InfoRow label="Min macOS" value="13.0 Ventura" />
        </div>
      </div>
    </section>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-0.5">
      <p className="text-text-tertiary">{label}</p>
      <p className="text-text-primary font-medium">{value}</p>
    </div>
  );
}
