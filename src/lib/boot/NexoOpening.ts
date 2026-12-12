import type { BootMode } from "@/stores/bootStore";

// ── Types ────────────────────────────────────────────────────────────────────

interface Fragment {
  ox: number;         // origin x
  oy: number;         // origin y
  angle: number;      // explosion angle (radians)
  speed: number;      // explosion speed scalar
  tx: number;         // convergence target x
  ty: number;         // convergence target y
  verts: [number, number][]; // polygon vertices (relative)
  grav: number;       // simulated gravity scalar
  brightness: number;
}

interface SprayDot {
  x: number;
  y: number;
  size: number;
  alpha: number;
}

// ── Timing (ms) ──────────────────────────────────────────────────────────────

const TC = {         // Cinematic
  impact:   160,
  explode:  720,
  converge: 1900,
  reveal:   2500,
  hold:     9700,
  fadeOut:  9850,
  total:    9975,
};

const TF = {         // Fast
  impact:   80,
  explode:  280,
  converge: 280,
  reveal:   750,
  hold:     1350,
  fadeOut:  1430,
  total:    1500,
};

// ── Math helpers ─────────────────────────────────────────────────────────────

function clamp(x: number, lo: number, hi: number) { return Math.max(lo, Math.min(hi, x)); }
function clamp01(x: number) { return clamp(x, 0, 1); }
function lerp(a: number, b: number, t: number) { return a + (b - a) * t; }

function easeOutExpo(t: number) { return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t); }
function easeOutCubic(t: number) { return 1 - Math.pow(1 - t, 3); }
function easeInCubic(t: number) { return t * t * t; }

/** Deterministic pseudo-random from seed */
function sr(seed: number) {
  const x = Math.sin(seed + 1) * 73856.9;
  return x - Math.floor(x);
}

// ── Animation Engine ─────────────────────────────────────────────────────────

export class NexoOpening {
  private ctx: CanvasRenderingContext2D;
  private rafId: number | null = null;
  private startTime: number | null = null;
  private logo: HTMLImageElement | null = null;
  private logoReady = false;
  private frags: Fragment[] = [];
  private spray: SprayDot[] = [];
  private edgeOffsets: number[] = []; // rough reveal edge, one per 2px row
  private skipped = false;
  private T: typeof TC;

  constructor(
    private canvas: HTMLCanvasElement,
    private mode: BootMode,
    private onComplete: () => void,
  ) {
    this.ctx = canvas.getContext("2d")!;
    this.T = mode === "fast" ? TF : TC;
  }

  start() {
    if (this.mode === "instant") { this.onComplete(); return; }
    this.setup();
    this.startTime = performance.now();
    this.loop();
  }

  skip() {
    this.skipped = true;
    this.stop();
    this.onComplete();
  }

  stop() {
    if (this.rafId !== null) { cancelAnimationFrame(this.rafId); this.rafId = null; }
  }

  resize() { this.setup(); }

  // ── Init ───────────────────────────────────────────────────────────────────

  private setup() {
    const dpr = window.devicePixelRatio || 1;
    const w = this.canvas.offsetWidth;
    const h = this.canvas.offsetHeight;
    this.canvas.width = w * dpr;
    this.canvas.height = h * dpr;
    this.ctx.scale(dpr, dpr);
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.imageSmoothingQuality = "high";

    this.initLogo();
    this.initFragments(w, h);
    this.initSpray(w, h);
    this.initEdge(h);
  }

  private initLogo() {
    if (this.logo) return;
    const img = new Image();
    img.src = "/assets/nexo-n-logo.png";
    img.onload = () => { this.logoReady = true; };
    this.logo = img;
  }

  private initFragments(w: number, h: number) {
    // Explosion origin: lower center-left (matches reference impact point position)
    const ox = w * 0.30;
    const oy = h * 0.63;

    // Lockup geometry (pre-computed to know convergence targets)
    const logoSz = this.logoSize(w, h);
    const totalW = logoSz * 1.0 + 28 + logoSz * 2.5;
    const lx = (w - totalW) / 2;
    const targetCX = lx + logoSz * 0.5;
    const targetCY = h * 0.5;

    const count = this.mode === "fast" ? 18 : 42;
    this.frags = [];

    for (let i = 0; i < count; i++) {
      const s = i * 137.508; // golden angle seed
      // Bias explosion upward-right (matches reference motion vector)
      const baseAngle = sr(s) * Math.PI * 2;
      const biased = baseAngle - Math.PI * 0.3;

      // Build irregular polygon vertices
      const sides = 3 + Math.floor(sr(s + 1) * 4);
      const size = 4 + sr(s + 2) * 20;
      const verts: [number, number][] = [];
      for (let v = 0; v < sides; v++) {
        const va = (v / sides) * Math.PI * 2;
        const r = size * (0.45 + sr(s + 10 + v) * 0.65);
        verts.push([Math.cos(va) * r, Math.sin(va) * r]);
      }

      this.frags.push({
        ox: ox + (sr(s + 20) - 0.5) * 40,
        oy: oy + (sr(s + 21) - 0.5) * 40,
        angle: biased,
        speed: 3.5 + sr(s + 3) * 11,
        tx: targetCX + (sr(s + 30) - 0.5) * 70,
        ty: targetCY + (sr(s + 31) - 0.5) * 90,
        verts,
        grav: 0.3 + sr(s + 5) * 0.8,
        brightness: 0.45 + sr(s + 4) * 0.55,
      });
    }
  }

  private initSpray(w: number, h: number) {
    // Spray cloud centered below the building lockup
    const cx = w * 0.46;
    const cy = h * 0.60;
    const count = this.mode === "fast" ? 60 : 480;
    this.spray = [];

    for (let i = 0; i < count; i++) {
      const s = i * 73.1;
      const r = sr(s) * 0.5 + 0.3;
      const a = sr(s + 1) * Math.PI * 2;
      this.spray.push({
        x: cx + Math.cos(a) * r * w * 0.30,
        y: cy + Math.sin(a) * r * h * 0.09 + (sr(s + 2) - 0.5) * 25,
        size: 0.5 + sr(s + 3) * 1.8,
        alpha: 0.015 + sr(s + 4) * 0.11,
      });
    }
  }

  private initEdge(h: number) {
    // Pre-compute rough edge x-offsets per 2px row (sum of several sine waves)
    this.edgeOffsets = [];
    const rows = Math.ceil(h / 2) + 20;
    for (let yi = 0; yi < rows; yi++) {
      const y = yi * 2;
      this.edgeOffsets.push(
        Math.sin(y * 0.072) * 14 +
        Math.sin(y * 0.21 + 1.3) * 8 +
        Math.sin(y * 0.46 + 2.9) * 5 +
        Math.sin(y * 0.91 + 0.7) * 3,
      );
    }
  }

  // ── Loop ───────────────────────────────────────────────────────────────────

  private loop = () => {
    if (this.skipped) return;
    if (document.hidden) { this.rafId = requestAnimationFrame(this.loop); return; }

    const t = this.startTime ? performance.now() - this.startTime : 0;
    if (t >= this.T.total) { this.onComplete(); return; }

    this.render(t);
    this.rafId = requestAnimationFrame(this.loop);
  };

  // ── Render ─────────────────────────────────────────────────────────────────

  private render(t: number) {
    const ctx = this.ctx;
    const w = this.canvas.offsetWidth;
    const h = this.canvas.offsetHeight;
    const T = this.T;

    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, w, h);

    // Normalized phase progress (all 0→1)
    const impactP  = clamp01(t / T.impact);
    const explodeP = clamp01((t - T.impact) / (T.explode  - T.impact));
    const convergeP= clamp01((t - T.explode) / (T.converge - T.explode));
    const revealP  = clamp01((t - T.converge)/ (T.reveal   - T.converge));
    const fadeP    = clamp01((t - T.hold)    / (T.fadeOut  - T.hold));

    // Phase 1: Impact flash
    if (t < T.explode) {
      this.drawImpact(ctx, w, h, impactP, explodeP);
    }

    // Phase 2-3: Fragments
    const fragVisible = t < T.converge * 1.1;
    if (fragVisible) {
      const fragAlpha = t < T.converge
        ? clamp01(explodeP * 1.5)
        : 1 - easeInCubic(clamp01((t - T.converge) / (T.converge * 0.1)));
      this.drawFragments(ctx, explodeP, convergeP, fragAlpha);
    }

    // Phase 2-4: Spray cloud
    const sprayA = (() => {
      if (t < T.explode) return 0;
      if (t < T.converge) return easeOutCubic(clamp01((t - T.explode) / (T.converge - T.explode))) * 0.65;
      if (t < T.reveal)  return lerp(0.65, 0.2, clamp01((t - T.converge) / (T.reveal - T.converge)));
      return lerp(0.2, 0, revealP);
    })();
    if (sprayA > 0.005) this.drawSpray(ctx, sprayA);

    // Phase 3-5: Logo + lockup
    if (t > T.explode * 0.9) {
      const logoA = easeOutExpo(clamp01((t - T.explode * 0.9) / (T.reveal - T.explode * 0.9)));
      this.drawLockup(ctx, w, h, revealP, logoA);
    }

    // Phase 6: Fade to black
    if (fadeP > 0) {
      ctx.fillStyle = `rgba(0,0,0,${easeOutCubic(fadeP)})`;
      ctx.fillRect(0, 0, w, h);
    }
  }

  // ── Draw: Impact ───────────────────────────────────────────────────────────

  private drawImpact(ctx: CanvasRenderingContext2D, w: number, h: number, impactP: number, explodeP: number) {
    const ox = w * 0.30;
    const oy = h * 0.63;
    const alpha = Math.sin(impactP * Math.PI) * 0.85 * (1 - explodeP * 0.5);
    const radius = impactP * 70 + explodeP * 30;

    const g = ctx.createRadialGradient(ox, oy, 0, ox, oy, radius);
    g.addColorStop(0, `rgba(255,255,255,${alpha})`);
    g.addColorStop(0.4, `rgba(220,220,220,${alpha * 0.4})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  // ── Draw: Fragments ────────────────────────────────────────────────────────

  private drawFragments(
    ctx: CanvasRenderingContext2D,
    explodeP: number,
    convergeP: number,
    alpha: number,
  ) {
    const exE = easeOutCubic(explodeP);
    const cnE = easeOutExpo(convergeP);

    for (const f of this.frags) {
      // Explosion trajectory
      const ex = f.ox + Math.cos(f.angle) * f.speed * exE * 140;
      const ey = f.oy + Math.sin(f.angle) * f.speed * exE * 140
                 - 50 * exE * exE * f.grav;

      // Converge toward logo position
      const x = lerp(ex, f.tx, cnE);
      const y = lerp(ey, f.ty, cnE);

      const rotation = exE * f.speed * 0.25;
      const br = f.brightness * alpha;
      const v = Math.round(clamp(br * 240, 0, 255));

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rotation);
      ctx.fillStyle = `rgba(${v},${v},${v},${alpha})`;
      ctx.beginPath();
      ctx.moveTo(f.verts[0][0], f.verts[0][1]);
      for (let i = 1; i < f.verts.length; i++) ctx.lineTo(f.verts[i][0], f.verts[i][1]);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // ── Draw: Spray cloud ──────────────────────────────────────────────────────

  private drawSpray(ctx: CanvasRenderingContext2D, alpha: number) {
    for (const d of this.spray) {
      ctx.fillStyle = `rgba(150,150,150,${d.alpha * alpha})`;
      ctx.fillRect(d.x, d.y, d.size, d.size);
    }
  }

  // ── Draw: Lockup ───────────────────────────────────────────────────────────

  private logoSize(w: number, h: number) { return Math.min(w, h) * 0.17; }

  private drawLockup(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    revealP: number,
    globalAlpha: number,
  ) {
    const logoSz = this.logoSize(w, h);
    const gap = Math.round(logoSz * 0.22);
    const textBlockW = logoSz * 2.5;
    const totalW = logoSz + gap + textBlockW;
    const startX = (w - totalW) / 2;
    const cy = h * 0.5;

    const logoX = startX;
    const logoY = cy - logoSz * 0.5;
    const textX = startX + logoSz + gap;

    const nexoFontSz  = logoSz * 0.52;
    const harnFontSz  = nexoFontSz * 0.42;

    // Reveal progress (rough right edge expanding left → right)
    const revE = easeOutExpo(revealP);
    const revealX = startX + totalW * revE;

    // During reveal phase, apply paint texture via blur+contrast filter
    const blurAmt     = lerp(7, 0, revealP);
    const contrastAmt = lerp(10, 1, revealP);
    const useFilter   = revealP < 0.98 && blurAmt > 0.3;

    ctx.save();
    ctx.globalAlpha = globalAlpha;

    // Clip to rough reveal region
    if (revealP < 1) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(revealX, 0);
      const rowH = 2;
      const rows = Math.ceil(h / rowH);
      for (let ri = rows; ri >= 0; ri--) {
        const yy = ri * rowH;
        const ei = clamp(Math.floor(yy / rowH), 0, this.edgeOffsets.length - 1);
        const edgeX = revealX + this.edgeOffsets[ei] * revealP;
        ctx.lineTo(edgeX, yy);
      }
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.clip();
    }

    if (useFilter) {
      ctx.filter = `blur(${blurAmt.toFixed(1)}px) contrast(${contrastAmt.toFixed(1)})`;
    }

    // ── Nexo N Logo ──
    if (this.logoReady && this.logo) {
      ctx.drawImage(this.logo, logoX, logoY, logoSz, logoSz);
    } else {
      // Geometric N placeholder if PNG not yet loaded
      this.drawNPlaceholder(ctx, logoX, logoY, logoSz);
    }

    // ── NEXO text ──
    const nexoY = cy - nexoFontSz * 0.1;
    ctx.font = `bold ${nexoFontSz}px 'Space Grotesk', 'SF Pro Display', system-ui, sans-serif`;
    ctx.textBaseline = "alphabetic";

    // Metallic gradient for NEXO
    const mgNexo = ctx.createLinearGradient(textX, nexoY - nexoFontSz, textX, nexoY);
    mgNexo.addColorStop(0, "#FFFFFF");
    mgNexo.addColorStop(0.4, "#E8E8E8");
    mgNexo.addColorStop(0.75, "#C0C0C0");
    mgNexo.addColorStop(1, "#888888");
    ctx.fillStyle = mgNexo;
    ctx.fillText("NEXO", textX, nexoY);

    // ── HARNESS text ──
    const harnY = nexoY + harnFontSz * 1.1;
    ctx.font = `600 ${harnFontSz}px 'Space Grotesk', 'SF Pro Display', system-ui, sans-serif`;
    ctx.fillStyle = "rgba(168,168,168,0.85)";
    ctx.fillText("HARNESS", textX, harnY);

    ctx.filter = "none";
    ctx.restore();
  }

  /** Draws a simple geometric N if the logo PNG hasn't loaded. */
  private drawNPlaceholder(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    sz: number,
  ) {
    const pad = sz * 0.15;
    const lx = x + pad;
    const rx = x + sz - pad;
    const ty = y + pad;
    const by = y + sz - pad;
    const sw = sz * 0.14;

    ctx.strokeStyle = "rgba(255,255,255,0.7)";
    ctx.lineWidth = sw;
    ctx.lineCap = "square";
    ctx.lineJoin = "miter";
    ctx.beginPath();
    ctx.moveTo(lx, by);
    ctx.lineTo(lx, ty);
    ctx.lineTo(rx, by);
    ctx.lineTo(rx, ty);
    ctx.stroke();
  }
}
