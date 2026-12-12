import { useState, useRef, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "motion/react";
import { BootController } from "@/lib/boot/BootController";
import type { BootMode, BootDensity } from "@/stores/bootStore";

const STAGE_LABELS = ["IMPACT", "GRAFFITI CONSTRUCTION", "BRAND FORMATION", "IDENTITY LOCK", "OBSIDIAN"];

interface Props {
  mode: BootMode;
  density: BootDensity;
  onDone: () => void;
}

export function GraffitiSequence({ mode, density, onDone }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const controllerRef = useRef<BootController | null>(null);
  const [stage, setStage] = useState(0);
  const [logoReveal, setLogoReveal] = useState(0);
  const [textReveal, setTextReveal] = useState(0);
  const [dissolveT, setDissolveT] = useState(0);
  const [canvasOpacity, setCanvasOpacity] = useState(1);

  const handleStateUpdate = useCallback((lr: number, tr: number, dt: number, co: number) => {
    setLogoReveal(lr);
    setTextReveal(tr);
    setDissolveT(dt);
    setCanvasOpacity(co);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctrl = new BootController({
      mode, density, canvas,
      onStageChange: setStage,
      onStateUpdate: handleStateUpdate,
      onComplete: onDone,
    });
    controllerRef.current = ctrl;
    ctrl.start();

    const handleResize = () => ctrl.resize(canvas.offsetWidth, canvas.offsetHeight);
    window.addEventListener("resize", handleResize);

    return () => {
      ctrl.stop();
      window.removeEventListener("resize", handleResize);
      controllerRef.current = null;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="absolute inset-0 bg-black overflow-hidden">
      {/* Paint canvas layer */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full"
        style={{ opacity: canvasOpacity, transition: "opacity 0.1s linear" }}
      />

      {/* Logo reveal — appears as strokes build up */}
      <AnimatePresence>
        {logoReveal > 0.05 && (
          <motion.div
            className="absolute inset-0 flex items-center justify-center pointer-events-none"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
          >
            {/* N symbol with paint-reveal clip */}
            <motion.div
              style={{
                clipPath: `inset(0 ${(1 - logoReveal) * 100}% 0 0)`,
              }}
            >
              <div className="relative">
                {/* Violet glow behind logo */}
                <div
                  className="absolute inset-0 rounded-full blur-3xl pointer-events-none"
                  style={{
                    background: `radial-gradient(circle, rgba(120,36,216,${0.4 * logoReveal}) 0%, transparent 70%)`,
                    transform: "scale(2.5)",
                  }}
                />
                <img
                  src="/assets/nexo-n-logo.png"
                  alt="Nexo"
                  style={{
                    width: 120,
                    height: 120,
                    filter: `
                      drop-shadow(0 0 20px rgba(120,36,216,${0.8 * logoReveal}))
                      drop-shadow(0 0 40px rgba(131,17,140,${0.4 * logoReveal}))
                      brightness(${0.6 + logoReveal * 0.5})
                    `,
                    mixBlendMode: "screen",
                  }}
                  draggable={false}
                  className="relative select-none"
                />
              </div>
            </motion.div>

            {/* NEXO HARNESS wordmark — paint-reveal from left */}
            {textReveal > 0.05 && (
              <motion.div
                className="ml-6 overflow-hidden"
                style={{ clipPath: `inset(0 ${(1 - textReveal) * 100}% 0 0)` }}
              >
                <div className="flex flex-col">
                  {/* Primary wordmark */}
                  <span
                    className="font-display font-bold leading-none select-none"
                    style={{
                      fontSize: "clamp(28px, 4vw, 48px)",
                      letterSpacing: "0.08em",
                      background: "linear-gradient(165deg, #FFFFFF 0%, #E8E8E8 25%, #C7C7C7 50%, #909090 100%)",
                      WebkitBackgroundClip: "text",
                      WebkitTextFillColor: "transparent",
                      backgroundClip: "text",
                      filter: `drop-shadow(0 0 12px rgba(120,36,216,${0.6 * textReveal}))`,
                    }}
                  >
                    NEXO
                  </span>
                  <span
                    className="font-display font-semibold leading-none select-none tracking-widest"
                    style={{
                      fontSize: "clamp(14px, 2vw, 22px)",
                      letterSpacing: "0.22em",
                      background: "linear-gradient(135deg, #C7C7C7 0%, #A0A0A0 50%, #707070 100%)",
                      WebkitBackgroundClip: "text",
                      WebkitTextFillColor: "transparent",
                      backgroundClip: "text",
                    }}
                  >
                    HARNESS
                  </span>
                  {/* Technical identifier */}
                  {textReveal > 0.6 && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: textReveal > 0.8 ? 0.5 : 0 }}
                      className="mt-2 flex items-center gap-2"
                    >
                      <div className="w-3 h-px" style={{ background: "#7824D8" }} />
                      <span
                        className="font-mono text-2xs tracking-widest uppercase"
                        style={{ color: "rgba(120,36,216,0.8)" }}
                      >
                        OBSIDIAN / v0.1
                      </span>
                    </motion.div>
                  )}
                </div>
              </motion.div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Interface dissolve overlay — white flash → transparent */}
      {dissolveT > 0 && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: `rgba(0,0,0,${dissolveT * 0.95})`,
          }}
        />
      )}

      {/* Stage indicator */}
      <div className="absolute bottom-8 left-0 right-0 flex flex-col items-center gap-2 pointer-events-none select-none">
        <div className="flex items-center gap-1.5">
          {[0, 1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="rounded-full transition-all duration-300"
              style={{
                width: i === stage ? 16 : 4,
                height: 2,
                background: i === stage
                  ? "#7824D8"
                  : i < stage
                  ? "rgba(120,36,216,0.4)"
                  : "rgba(255,255,255,0.1)",
              }}
            />
          ))}
        </div>
        <motion.span
          key={stage}
          initial={{ opacity: 0, y: 2 }}
          animate={{ opacity: 0.5, y: 0 }}
          exit={{ opacity: 0 }}
          className="font-mono text-2xs tracking-[0.25em] uppercase"
          style={{ color: "rgba(120,36,216,0.7)" }}
        >
          {STAGE_LABELS[stage] ?? ""}
        </motion.span>
      </div>

      {/* Skip hint */}
      <div
        className="absolute bottom-6 right-6 font-mono text-2xs select-none pointer-events-none"
        style={{ color: "rgba(120,36,216,0.3)", letterSpacing: "0.1em" }}
      >
        ESC — SKIP
      </div>
    </div>
  );
}
