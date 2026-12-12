import { useEffect, useRef, useCallback } from "react";
import { NexoOpening } from "@/lib/boot/NexoOpening";
import type { BootMode, BootDensity } from "@/stores/bootStore";

interface Props {
  mode: BootMode;
  density: BootDensity;
  onDone: () => void;
}

export function GraffitiSequence({ mode, onDone }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<NexoOpening | null>(null);

  const handleSkip = useCallback(() => {
    engineRef.current?.skip();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new NexoOpening(canvas, mode, onDone);
    engineRef.current = engine;
    engine.start();

    const onResize = () => engine.resize();
    window.addEventListener("resize", onResize);

    return () => {
      window.removeEventListener("resize", onResize);
      engine.stop();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (mode === "instant") return null;

  return (
    <div className="absolute inset-0 bg-black" onClick={handleSkip}>
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full"
        style={{ display: "block" }}
      />
      <div
        className="absolute bottom-6 right-6 font-mono text-2xs select-none pointer-events-none"
        style={{ color: "rgba(255,255,255,0.15)", letterSpacing: "0.1em" }}
      >
        CLICK — SKIP
      </div>
    </div>
  );
}
