import { useEffect, useRef } from "react";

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
      if (hiddenRef.current) { animId = requestAnimationFrame(draw); return; }
      frame++;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (const s of stars) {
        const t = Math.sin(frame * s.speed + s.phase) * 0.3 + 0.7;
        ctx.beginPath();
        ctx.arc(s.x * canvas.width, s.y * canvas.height, s.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,255,255,${(s.alpha * t).toFixed(3)})`;
        ctx.fill();
      }

      const { x, y } = cursorRef.current;
      if (x >= 0) {
        const g = ctx.createRadialGradient(x, y, 0, x, y, 220);
        g.addColorStop(0, "rgba(255,255,255,0.016)");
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

      {/* Fine grid overlay */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,0.022) 1px, transparent 1px), " +
            "linear-gradient(90deg, rgba(255,255,255,0.022) 1px, transparent 1px)",
          backgroundSize: "60px 60px",
        }}
      />

      {/* Center radial glow */}
      <div
        className="absolute left-1/2 pointer-events-none"
        style={{
          top: "30%",
          width: 500,
          height: 400,
          background:
            "radial-gradient(ellipse at 50% 40%, rgba(255,255,255,0.024) 0%, rgba(255,255,255,0.006) 40%, transparent 70%)",
          transform: "translateX(-50%)",
        }}
      />

      {/* Star canvas */}
      <canvas ref={canvasRef} className="absolute inset-0" />

      {/* Technical HUD — circular diagram, bottom-right corner (partially clipped) */}
      <svg
        className="absolute pointer-events-none"
        style={{ bottom: "-100px", right: "-100px" }}
        width="520"
        height="520"
        viewBox="0 0 520 520"
      >
        {/* Outer static ring */}
        <circle cx="260" cy="260" r="230" fill="none" stroke="white" strokeWidth="0.4" opacity="0.05" />
        {/* Tick marks every 10° */}
        {Array.from({ length: 36 }, (_, i) => {
          const angle = (i * 10 * Math.PI) / 180;
          const isMajor = i % 3 === 0;
          const r1 = isMajor ? 219 : 224;
          return (
            <line
              key={i}
              x1={260 + r1 * Math.cos(angle)} y1={260 + r1 * Math.sin(angle)}
              x2={260 + 230 * Math.cos(angle)} y2={260 + 230 * Math.sin(angle)}
              stroke="white" strokeWidth="0.4" opacity={isMajor ? "0.065" : "0.035"}
            />
          );
        })}

        {/* Slowly rotating ring group */}
        <g style={{ transformOrigin: "260px 260px", animation: "void-hud-spin 240s linear infinite" }}>
          <circle cx="260" cy="260" r="185" fill="none" stroke="white" strokeWidth="0.35" opacity="0.06" />
          <circle cx="260" cy="260" r="140" fill="none" stroke="white" strokeWidth="0.3" opacity="0.055" />
          {/* Radial dividers */}
          {Array.from({ length: 12 }, (_, i) => {
            const angle = (i * 30 * Math.PI) / 180;
            const cos = Math.cos(angle), sin = Math.sin(angle);
            return (
              <line
                key={i}
                x1={260 + 140 * cos} y1={260 + 140 * sin}
                x2={260 + 185 * cos} y2={260 + 185 * sin}
                stroke="white" strokeWidth="0.3" opacity="0.05"
              />
            );
          })}
          {/* Top cardinal bracket */}
          <path d="M 247,77 L 260,77 L 260,90" fill="none" stroke="white" strokeWidth="0.6" opacity="0.09" />
          <path d="M 273,77 L 260,77"           fill="none" stroke="white" strokeWidth="0.6" opacity="0.07" />
        </g>

        {/* Inner static rings */}
        <circle cx="260" cy="260" r="100" fill="none" stroke="white" strokeWidth="0.3" opacity="0.05" />
        <circle cx="260" cy="260" r="62"  fill="none" stroke="white" strokeWidth="0.25" opacity="0.04" />
        <circle cx="260" cy="260" r="30"  fill="none" stroke="white" strokeWidth="0.3" opacity="0.05" />

        {/* Center cross + dot */}
        <line x1="248" y1="260" x2="272" y2="260" stroke="white" strokeWidth="0.4" opacity="0.07" />
        <line x1="260" y1="248" x2="260" y2="272" stroke="white" strokeWidth="0.4" opacity="0.07" />
        <circle cx="260" cy="260" r="1.5" fill="white" opacity="0.1" />
      </svg>

      {/* Angular geometry — bottom-left corner */}
      <svg
        className="absolute bottom-0 left-0"
        width="240" height="240"
        viewBox="0 0 240 240"
      >
        <polygon
          points="0,240 150,240 0,50"
          fill="none" stroke="white" strokeWidth="0.4" opacity="0.04"
        />
        <polygon
          points="0,240 190,240 0,100"
          fill="none" stroke="white" strokeWidth="0.25" opacity="0.025"
        />
        <line x1="0" y1="195" x2="100" y2="195" stroke="white" strokeWidth="0.3" opacity="0.032" />
      </svg>
    </div>
  );
}
