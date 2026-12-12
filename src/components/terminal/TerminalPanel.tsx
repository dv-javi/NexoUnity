import { useEffect, useRef, useState } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { listen } from "@tauri-apps/api/event";
import { RotateCcw } from "lucide-react";
import { ipc } from "@/lib/ipc";
import "@xterm/xterm/css/xterm.css";

/** Ready-made commands; inserted without Enter so the user fills in the name first. */
const PRESETS: { label: string; command: string }[] = [
  { label: "Plugin de Claude", command: "claude plugin install " },
  { label: "Marketplace de Claude", command: "claude plugin marketplace add " },
  { label: "Skill", command: "npx skills add " },
  { label: "MCP en Claude", command: "claude mcp add " },
  { label: "MCP en Codex", command: "codex mcp add " },
  { label: "Extensión de Gemini", command: "gemini extensions install " },
  { label: "Paquete npm global", command: "npm install -g " },
];

/** A real shell (the user's own, in their home folder) running in the app. */
export function TerminalPanel({ seed, onSeeded }: { seed?: string; onSeeded?: () => void } = {}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const sessionRef = useRef<string | null>(null);
  const [generation, setGeneration] = useState(0);
  const [exited, setExited] = useState(false);
  const [ready, setReady] = useState(false);

  // A command handed over from elsewhere in the app is typed once the shell is up.
  useEffect(() => {
    if (ready && seed && sessionRef.current) {
      void ipc.pty.write(sessionRef.current, seed);
      onSeeded?.();
    }
  }, [ready, seed, onSeeded]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const term = new Terminal({
      fontFamily: "JetBrains Mono, SF Mono, Menlo, monospace",
      fontSize: 12.5,
      lineHeight: 1.25,
      cursorBlink: true,
      theme: { background: "#050505", foreground: "#E6E6E6", cursor: "#F2F2F2", selectionBackground: "rgba(255,255,255,0.18)" },
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(host);
    fit.fit();

    let disposed = false;
    const unlisten: (() => void)[] = [];
    void (async () => {
      const { id } = await ipc.pty.create({ rows: term.rows, cols: term.cols });
      if (disposed) return void ipc.pty.close(id);
      sessionRef.current = id;
      unlisten.push(await listen<string>(`pty:data:${id}`, (e) => term.write(e.payload)));
      unlisten.push(await listen(`pty:exit:${id}`, () => setExited(true)));
      term.onData((d) => void ipc.pty.write(id, d));
      term.onResize(({ rows, cols }) => void ipc.pty.resize(id, rows, cols));
      term.focus();
      setReady(true);
    })().catch((e) => term.write(`\r\nNo se pudo abrir la terminal: ${String(e)}\r\n`));

    const ro = new ResizeObserver(() => fit.fit());
    ro.observe(host);
    return () => {
      disposed = true;
      ro.disconnect();
      unlisten.forEach((u) => u());
      if (sessionRef.current) void ipc.pty.close(sessionRef.current);
      sessionRef.current = null;
      term.dispose();
    };
  }, [generation]);

  const insert = (cmd: string) => {
    if (sessionRef.current) void ipc.pty.write(sessionRef.current, cmd);
  };

  return (
    <div className="flex flex-col h-full gap-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {PRESETS.map((p) => (
          <button
            key={p.label}
            onClick={() => insert(p.command)}
            title={p.command}
            className="h-7 px-3 rounded-full text-2xs text-chrome border border-white/[0.1] hover:bg-white/[0.06] transition-colors"
          >
            {p.label}
          </button>
        ))}
        <button
          onClick={() => {
            setExited(false);
            setReady(false);
            setGeneration((g) => g + 1);
          }}
          className="ml-auto h-7 px-3 rounded-full text-2xs text-muted hover:text-chrome flex items-center gap-1.5"
          title="Abrir una terminal nueva"
        >
          <RotateCcw size={11} /> Reiniciar
        </button>
      </div>
      <div className="relative flex-1 min-h-[280px] rounded-xl overflow-hidden border border-white/[0.08] bg-[#050505] p-3">
        <div key={generation} ref={hostRef} className="h-full w-full" />
        {exited && (
          <div className="absolute bottom-3 right-3 text-2xs text-muted">La sesión terminó · pulsa Reiniciar</div>
        )}
      </div>
    </div>
  );
}
