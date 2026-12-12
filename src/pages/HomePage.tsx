import { useState, useRef, useEffect, useCallback } from "react";
import { motion } from "motion/react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUp, Paperclip, FolderOpen, ChevronDown,
  History, Zap, Circle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/stores/app";
import { ipc } from "@/lib/ipc";

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

// ── HomePage ───────────────────────────────────────────────────────────────

export function HomePage() {
  return (
    <div className="flex flex-col h-full overflow-hidden" style={{ background: "#000000" }}>
      {/* Page header — industrial style */}
      <PageHeader />

      {/* Main content */}
      <div className="flex-1 overflow-hidden grid" style={{ gridTemplateColumns: "1fr", gridTemplateRows: "1fr auto" }}>
        {/* Center — Composer + branding */}
        <CommandCenter />
      </div>
    </div>
  );
}

function PageHeader() {
  return (
    <div
      className="flex-shrink-0 flex items-center justify-between px-5"
      style={{
        height: 40,
        borderBottom: "1px solid rgba(255,255,255,0.04)",
      }}
    >
      {/* Left: Section ID */}
      <div className="flex items-center gap-3">
        <span className="label-industrial">NEXO HARNESS</span>
        <div className="w-px h-3" style={{ background: "rgba(120,36,216,0.4)" }} />
        <span className="font-mono text-2xs" style={{ color: "rgba(120,36,216,0.6)" }}>COMMAND CENTER</span>
      </div>
      {/* Right: Status */}
      <div className="flex items-center gap-2">
        <div className="status-dot status-dot-connected" />
        <span className="font-mono text-2xs text-muted">{greeting()}</span>
      </div>
    </div>
  );
}

// ── Command Center ─────────────────────────────────────────────────────────

function CommandCenter() {
  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Identity + composer zone */}
      <div className="flex-1 flex flex-col items-center justify-center px-6 py-8 overflow-y-auto">
        <div className="w-full max-w-[640px] flex flex-col gap-8">

          {/* Nexo Identity */}
          <NexoIdentity />

          {/* Composer */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
          >
            <Composer />
          </motion.div>

          {/* Quick access row */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.4 }}
          >
            <QuickAccess />
          </motion.div>
        </div>
      </div>

      {/* Bottom status bar */}
      <BottomStatusBar />
    </div>
  );
}

function NexoIdentity() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      className="flex flex-col items-center gap-3"
    >
      {/* Logo with violet ambient */}
      <div className="relative">
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: "radial-gradient(circle, rgba(120,36,216,0.12) 0%, transparent 65%)",
            transform: "scale(3)",
          }}
        />
        <img
          src="/assets/nexo-n-logo.png"
          alt="Nexo"
          className="animate-logo-breathe select-none relative"
          draggable={false}
          style={{ width: 72, height: 72 }}
        />
      </div>

      {/* Wordmark */}
      <div className="flex flex-col items-center gap-1">
        <h1
          className="font-display font-bold select-none"
          style={{
            fontSize: 28,
            letterSpacing: "0.12em",
            background: "linear-gradient(165deg, #FFFFFF 0%, #E8E8E8 25%, #C7C7C7 55%, #808080 100%)",
            WebkitBackgroundClip: "text",
            WebkitTextFillColor: "transparent",
            backgroundClip: "text",
          }}
        >
          NEXO HARNESS
        </h1>
        {/* Industrial subtitle line */}
        <div className="flex items-center gap-3">
          <div className="h-px flex-1" style={{ background: "linear-gradient(90deg, transparent, rgba(120,36,216,0.5))" }} />
          <span className="label-industrial" style={{ color: "rgba(120,36,216,0.7)" }}>
            OBSIDIAN / UNDERGROUND INTELLIGENCE
          </span>
          <div className="h-px flex-1" style={{ background: "linear-gradient(90deg, rgba(120,36,216,0.5), transparent)" }} />
        </div>
      </div>
    </motion.div>
  );
}

// ── Composer ───────────────────────────────────────────────────────────────

function Composer() {
  const { setActiveSection } = useAppStore();
  const [value, setValue] = useState("");
  const [focused, setFocused] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState<string>("auto");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const { data: providers = [] } = useQuery({
    queryKey: ["providers", "detected"],
    queryFn: () => ipc.providers.detect(),
    staleTime: 60_000,
  });

  const detectedProviders = providers.filter((p) => p.detected);

  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(ta.scrollHeight, 200)}px`;
  }, [value]);

  const handleSubmit = useCallback((e?: React.FormEvent) => {
    e?.preventDefault();
    if (!value.trim()) return;
    setActiveSection("workspace");
  }, [value, setActiveSection]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      handleSubmit();
    }
  }, [handleSubmit]);

  return (
    <form onSubmit={handleSubmit}>
      <div
        className="relative rounded-lg transition-all duration-200"
        style={{
          background: "#0C0C0C",
          border: focused
            ? "1px solid rgba(120,36,216,0.4)"
            : "1px solid rgba(255,255,255,0.07)",
          boxShadow: focused
            ? "0 0 0 3px rgba(120,36,216,0.08), 0 0 32px rgba(120,36,216,0.06)"
            : "none",
        }}
      >
        {/* Textarea */}
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={handleKeyDown}
          placeholder="Start a session, ask anything, or describe a task…"
          rows={3}
          className="w-full resize-none bg-transparent px-4 pt-4 pb-3 text-sm text-platinum placeholder:text-muted outline-none leading-relaxed min-h-[80px] max-h-[200px]"
        />

        {/* Toolbar */}
        <div
          className="flex items-center px-3 pb-3 gap-2"
          style={{ borderTop: "1px solid rgba(255,255,255,0.04)" }}
        >
          {/* Left controls */}
          <div className="flex items-center gap-1 flex-1 min-w-0">
            <ComposerButton icon={<Paperclip size={12} />} label="Attach" />
            <ComposerButton icon={<FolderOpen size={12} />} label="No Workspace" chevron />
          </div>

          {/* Right controls */}
          <div className="flex items-center gap-2 flex-shrink-0">
            {/* Provider selector */}
            <div className="relative flex items-center">
              <select
                value={selectedProvider}
                onChange={(e) => setSelectedProvider(e.target.value)}
                className="appearance-none h-7 pl-2.5 pr-7 rounded text-xs cursor-pointer bg-transparent outline-none transition-colors"
                style={{
                  border: "1px solid rgba(255,255,255,0.08)",
                  color: "#6B6B6B",
                }}
              >
                <option value="auto">Auto</option>
                {detectedProviders.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
              <ChevronDown size={9} className="absolute right-2 pointer-events-none" style={{ color: "#3A3A3A" }} />
            </div>

            {/* Send button */}
            <button
              type="submit"
              disabled={!value.trim()}
              className={cn(
                "w-8 h-8 rounded flex items-center justify-center transition-all duration-150",
                !value.trim()
                  ? "cursor-not-allowed"
                  : "hover:opacity-80 active:scale-95"
              )}
              style={{
                background: value.trim()
                  ? "linear-gradient(135deg, #7824D8, #83118C)"
                  : "rgba(255,255,255,0.05)",
                color: value.trim() ? "#fff" : "rgba(255,255,255,0.2)",
                boxShadow: value.trim() ? "0 0 12px rgba(120,36,216,0.3)" : "none",
              }}
            >
              <ArrowUp size={13} />
            </button>
          </div>
        </div>
      </div>

      <div className="mt-1.5 flex justify-end pr-1">
        <span className="font-mono text-2xs" style={{ color: "rgba(255,255,255,0.15)" }}>⌘↵ send</span>
      </div>
    </form>
  );
}

function ComposerButton({
  icon, label, chevron, onClick,
}: {
  icon: React.ReactNode;
  label: string;
  chevron?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-1.5 h-7 px-2 rounded text-xs text-muted hover:text-chrome transition-colors hover:bg-white/[0.03]"
    >
      {icon}
      <span className="truncate max-w-[100px]">{label}</span>
      {chevron && <ChevronDown size={9} className="opacity-40 flex-shrink-0" />}
    </button>
  );
}

// ── Quick Access ───────────────────────────────────────────────────────────

function QuickAccess() {
  const QUICK_ACTIONS = [
    { label: "New Agent Session", icon: <Zap size={11} />, accent: true },
    { label: "Recent Sessions",   icon: <History size={11} />, accent: false },
    { label: "Browse Workspaces", icon: <FolderOpen size={11} />, accent: false },
  ];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <span className="label-industrial">QUICK ACTIONS</span>
        <div className="flex-1 h-px" style={{ background: "rgba(255,255,255,0.04)" }} />
      </div>
      <div className="flex gap-2">
        {QUICK_ACTIONS.map((action) => (
          <button
            key={action.label}
            className="flex items-center gap-2 px-3 py-2 rounded text-xs transition-all hover:opacity-80"
            style={{
              background: action.accent
                ? "rgba(120,36,216,0.12)"
                : "rgba(255,255,255,0.03)",
              border: action.accent
                ? "1px solid rgba(120,36,216,0.25)"
                : "1px solid rgba(255,255,255,0.05)",
              color: action.accent ? "#C7C7C7" : "#6B6B6B",
            }}
          >
            <span style={{ color: action.accent ? "#7824D8" : "#6B6B6B" }}>
              {action.icon}
            </span>
            {action.label}
          </button>
        ))}
      </div>
    </div>
  );
}

// ── Bottom Status Bar ──────────────────────────────────────────────────────

function BottomStatusBar() {
  const { data: providers = [] } = useQuery({
    queryKey: ["providers", "detected"],
    queryFn: () => ipc.providers.detect(),
    staleTime: 60_000,
  });
  const connected = providers.filter((p) => p.detected).length;

  return (
    <div
      className="flex-shrink-0 flex items-center justify-between px-5"
      style={{
        height: 32,
        borderTop: "1px solid rgba(255,255,255,0.04)",
        background: "#000000",
      }}
    >
      <div className="flex items-center gap-4">
        <span className="font-mono text-2xs text-muted">{connected} provider{connected !== 1 ? "s" : ""} detected</span>
        <div className="w-px h-3" style={{ background: "rgba(255,255,255,0.08)" }} />
        <span className="label-industrial">PHASE 01 — FOUNDATION</span>
      </div>
      <div className="flex items-center gap-1.5">
        <Circle size={5} style={{ color: "#22C55E", fill: "#22C55E" }} />
        <span className="font-mono text-2xs" style={{ color: "rgba(120,36,216,0.6)" }}>ONE INTERFACE. EVERY INTELLIGENCE.</span>
      </div>
    </div>
  );
}
