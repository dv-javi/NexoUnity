import { useEffect, useRef } from "react";
import { motion } from "motion/react";

const prefersReduced = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

interface Star {
  x: number; y: number; r: number;
  alpha: number; speed: number; phase: number;
}

export function AmbientBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cursorRef = useRef({ x: -1, y: -1 });
  const hiddenRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || prefersReduced()) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);

    // Fewer, subtler stars — pure black base means they read clearly
    const stars: Star[] = Array.from({ length: 80 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: Math.random() * 0.7 + 0.15,
      alpha: Math.random() * 0.28 + 0.05,
      speed: Math.random() * 0.001 + 0.0005,
      phase: Math.random() * Math.PI * 2,
    }));

    let frame = 0;
    let animId = 0;

    const draw = () => {
      if (hiddenRef.current) {
        animId = requestAnimationFrame(draw);
        return;
      }
      frame++;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Stars
      for (const s of stars) {
        const t = Math.sin(frame * s.speed + s.phase) * 0.3 + 0.7;
        ctx.beginPath();
        ctx.arc(s.x * canvas.width, s.y * canvas.height, s.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,255,255,${(s.alpha * t).toFixed(3)})`;
        ctx.fill();
      }

      // Cursor glow — concentrated, very subtle
      const { x, y } = cursorRef.current;
      if (x >= 0) {
        const g = ctx.createRadialGradient(x, y, 0, x, y, 220);
        g.addColorStop(0, "rgba(255,255,255,0.018)");
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }

      animId = requestAnimationFrame(draw);
    };
    draw();

    const onMove = (e: MouseEvent) => { cursorRef.current = { x: e.clientX, y: e.clientY }; };
    const onVisibility = () => { hiddenRef.current = document.hidden; };

    window.addEventListener("mousemove", onMove, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", onMove);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden>
      {/* Pure black base */}
      <div className="absolute inset-0 bg-black" />

      {/* Center radial glow — concentrated around branding area */}
      <div
        className="absolute left-1/2 -translate-x-1/2 pointer-events-none"
        style={{
          top: "30%",
          width: 500,
          height: 400,
          background:
            "radial-gradient(ellipse at 50% 40%, rgba(255,255,255,0.028) 0%, rgba(255,255,255,0.008) 40%, transparent 70%)",
          transform: "translateX(-50%)",
        }}
      />

      {/* Star canvas */}
      <canvas ref={canvasRef} className="absolute inset-0" />

      {/* Orbital ring — subtle, correct size */}
      <motion.svg
        className="absolute inset-0 w-full h-full"
        viewBox="0 0 1280 800"
        preserveAspectRatio="xMidYMid slice"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 3, ease: "easeOut" }}
      >
        <ellipse
          cx="640" cy="380" rx="360" ry="220"
          fill="none" stroke="white" strokeWidth="0.4"
          transform="rotate(-15, 640, 380)"
          opacity="0.045"
        />
        <ellipse
          cx="640" cy="380" rx="490" ry="295"
          fill="none" stroke="white" strokeWidth="0.25"
          transform="rotate(-15, 640, 380)"
          opacity="0.028"
        />
        {/* Orbital node */}
        <circle cx="1095" cy="358" r="1.5" fill="white" opacity="0.12" />
      </motion.svg>

      {/* Angular geometry — bottom-left, very subtle */}
      <motion.svg
        className="absolute bottom-0 left-0"
        width="280" height="280"
        viewBox="0 0 280 280"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 4, ease: "easeOut" }}
      >
        <polygon
          points="0,280 170,280 0,60"
          fill="none" stroke="white" strokeWidth="0.4" opacity="0.05"
        />
        <polygon
          points="0,280 220,280 0,110"
          fill="none" stroke="white" strokeWidth="0.25" opacity="0.032"
        />
        <line x1="0" y1="230" x2="120" y2="230" stroke="white" strokeWidth="0.3" opacity="0.04" />
        <line x1="0" y1="180" x2="80"  y2="180" stroke="white" strokeWidth="0.3" opacity="0.028" />
      </motion.svg>

      {/* Angular geometry — top-right */}
      <motion.svg
        className="absolute top-0 right-0"
        width="200" height="200"
        viewBox="0 0 200 200"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 4, delay: 0.4, ease: "easeOut" }}
      >
        <polygon
          points="200,0 50,0 200,160"
          fill="none" stroke="white" strokeWidth="0.35" opacity="0.04"
        />
        <line x1="90" y1="0" x2="200" y2="110" stroke="white" strokeWidth="0.25" opacity="0.025" />
      </motion.svg>
    </div>
  );
}
