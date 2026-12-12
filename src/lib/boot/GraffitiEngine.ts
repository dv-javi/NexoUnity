// Nexo Graffiti Protocol — Canvas 2D paint engine
// Language: fast violet paint strokes, spray particles, fragment assembly

export interface PaintStroke {
  points: { x: number; y: number }[];
  color: string;
  width: number;
  progress: number; // 0–1, how much of stroke is drawn
  opacity: number;
}

export interface SprayParticle {
  x: number; y: number;
  vx: number; vy: number;
  size: number;
  opacity: number;
  color: string;
  life: number; // 0–1
}

export interface GraffitiState {
  t: number;         // ms elapsed
  stage: 0 | 1 | 2 | 3 | 4;
  strokeProgress: number[]; // per-stroke progress 0–1
  logoReveal: number;       // 0–1
  textReveal: number;       // 0–1
  dissolveT: number;        // 0–1 final dissolve to interface
  sprayDensity: number;     // 0–1
  energyT: number;
}

// Bezier interpolation along a set of control points
export function bezierPoint(
  pts: { x: number; y: number }[],
  t: number
): { x: number; y: number } {
  const n = pts.length - 1;
  let x = 0, y = 0;
  for (let i = 0; i <= n; i++) {
    const b = bernstein(n, i, t);
    x += b * pts[i].x;
    y += b * pts[i].y;
  }
  return { x, y };
}

function bernstein(n: number, i: number, t: number): number {
  return binomial(n, i) * Math.pow(t, i) * Math.pow(1 - t, n - i);
}

function binomial(n: number, k: number): number {
  if (k === 0 || k === n) return 1;
  let result = 1;
  for (let i = 0; i < k; i++) result = result * (n - i) / (i + 1);
  return result;
}

// Generate spray particle from a stroke point
export function sprayAt(
  x: number, y: number,
  radius: number,
  color: string
): SprayParticle {
  const angle = Math.random() * Math.PI * 2;
  const dist = Math.random() * radius;
  return {
    x: x + Math.cos(angle) * dist,
    y: y + Math.sin(angle) * dist,
    vx: (Math.random() - 0.5) * 2,
    vy: Math.random() * 1.5 + 0.5,
    size: Math.random() * 2.5 + 0.5,
    opacity: Math.random() * 0.6 + 0.1,
    color,
    life: 1,
  };
}

// Define the 5 paint strokes that build the Nexo N area
// All coordinates normalized to [0,1] — multiply by canvas size at render time
export function buildStrokes(canvasW: number, canvasH: number): PaintStroke[] {
  const cx = canvasW * 0.5;
  const cy = canvasH * 0.5;
  const s = Math.min(canvasW, canvasH) * 0.3;

  return [
    // Stroke 1: Large violet sweep — from bottom-left across center (impact)
    {
      points: [
        { x: cx - s * 2.2, y: cy + s * 0.8 },
        { x: cx - s * 0.8, y: cy + s * 0.3 },
        { x: cx + s * 0.2, y: cy - s * 0.1 },
        { x: cx + s * 1.2, y: cy - s * 0.4 },
      ],
      color: "#7824D8",
      width: s * 0.55,
      progress: 0,
      opacity: 0.75,
    },
    // Stroke 2: Magenta accent diagonal — lower, aggressive
    {
      points: [
        { x: cx - s * 1.5, y: cy + s * 1.1 },
        { x: cx - s * 0.3, y: cy + s * 0.5 },
        { x: cx + s * 0.6, y: cy + s * 0.1 },
        { x: cx + s * 1.6, y: cy - s * 0.2 },
      ],
      color: "#83118C",
      width: s * 0.3,
      progress: 0,
      opacity: 0.55,
    },
    // Stroke 3: Tight violet — forms left vertical of N
    {
      points: [
        { x: cx - s * 0.55, y: cy - s * 0.9 },
        { x: cx - s * 0.5, y: cy },
        { x: cx - s * 0.45, y: cy + s * 0.9 },
      ],
      color: "#6B1FCC",
      width: s * 0.22,
      progress: 0,
      opacity: 0.9,
    },
    // Stroke 4: Right vertical of N
    {
      points: [
        { x: cx + s * 0.55, y: cy - s * 0.9 },
        { x: cx + s * 0.5, y: cy },
        { x: cx + s * 0.45, y: cy + s * 0.9 },
      ],
      color: "#6B1FCC",
      width: s * 0.22,
      progress: 0,
      opacity: 0.9,
    },
    // Stroke 5: Diagonal stroke of N — top-left to bottom-right
    {
      points: [
        { x: cx - s * 0.45, y: cy - s * 0.85 },
        { x: cx, y: cy },
        { x: cx + s * 0.45, y: cy + s * 0.85 },
      ],
      color: "#9D3AE8",
      width: s * 0.26,
      progress: 0,
      opacity: 0.85,
    },
  ];
}

export function renderStrokes(
  ctx: CanvasRenderingContext2D,
  strokes: PaintStroke[],
  particles: SprayParticle[]
) {
  ctx.save();

  for (const stroke of strokes) {
    if (stroke.progress <= 0) continue;

    const steps = 80;
    const drawCount = Math.floor(stroke.progress * steps);

    // Multiple passes for soft brush feel
    for (let pass = 0; pass < 3; pass++) {
      const passWidth = stroke.width * (1 - pass * 0.25);
      const passOpacity = stroke.opacity * (1 - pass * 0.3);

      ctx.beginPath();
      ctx.globalAlpha = passOpacity * 0.7;
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = passWidth;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.filter = pass === 0 ? `blur(${passWidth * 0.4}px)` : pass === 1 ? `blur(${passWidth * 0.1}px)` : "none";

      let started = false;
      for (let i = 0; i <= drawCount; i++) {
        const t = i / steps;
        const pt = bezierPoint(stroke.points, t);
        if (!started) {
          ctx.moveTo(pt.x, pt.y);
          started = true;
        } else {
          ctx.lineTo(pt.x, pt.y);
        }
      }
      ctx.stroke();
    }
  }

  // Spray particles
  ctx.filter = "none";
  for (const p of particles) {
    ctx.globalAlpha = p.opacity * p.life;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.globalAlpha = 1;
  ctx.filter = "none";
  ctx.restore();
}
