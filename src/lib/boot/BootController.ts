import { computeAnimState, buildTimestamps } from "./BootTimeline";
import { buildStrokes, renderStrokes, sprayAt, bezierPoint, type PaintStroke, type SprayParticle } from "./GraffitiEngine";
import type { BootMode, BootDensity } from "@/stores/bootStore";

export interface BootControllerOptions {
  mode: BootMode;
  density: BootDensity;
  canvas: HTMLCanvasElement;
  onStageChange: (stage: number) => void;
  onStateUpdate: (logoReveal: number, textReveal: number, dissolveT: number, canvasOpacity: number) => void;
  onComplete: () => void;
}

export class BootController {
  private rafId: number | null = null;
  private startTime: number | null = null;
  private strokes: PaintStroke[] = [];
  private particles: SprayParticle[] = [];
  private lastStage = -1;
  private skipped = false;
  private lastParticleTime = 0;

  constructor(private opts: BootControllerOptions) {}

  start() {
    if (this.opts.mode === "instant") { this.opts.onComplete(); return; }
    const dpr = window.devicePixelRatio || 1;
    this.opts.canvas.width = this.opts.canvas.offsetWidth * dpr;
    this.opts.canvas.height = this.opts.canvas.offsetHeight * dpr;
    const ctx = this.opts.canvas.getContext("2d");
    if (ctx) ctx.scale(dpr, dpr);

    this.strokes = buildStrokes(this.opts.canvas.offsetWidth, this.opts.canvas.offsetHeight);
    this.startTime = performance.now();
    this.loop();
  }

  skip() {
    this.skipped = true;
    this.stop();
    this.opts.onComplete();
  }

  resize(w: number, h: number) {
    const dpr = window.devicePixelRatio || 1;
    this.opts.canvas.width = w * dpr;
    this.opts.canvas.height = h * dpr;
    const ctx = this.opts.canvas.getContext("2d");
    if (ctx) ctx.scale(dpr, dpr);
    this.strokes = buildStrokes(w, h);
  }

  stop() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private loop = () => {
    if (this.skipped) return;
    if (document.hidden) {
      this.rafId = requestAnimationFrame(this.loop);
      return;
    }

    const now = performance.now();
    const elapsed = this.startTime ? now - this.startTime : 0;
    const { mode } = this.opts;

    const state = computeAnimState(elapsed, mode);

    if (state.stage !== this.lastStage) {
      this.lastStage = state.stage;
      this.opts.onStageChange(state.stage);
    }

    // Update stroke progress
    this.strokes[0].progress = state.stroke0;
    this.strokes[1].progress = state.stroke1;
    this.strokes[2].progress = state.stroke2;
    this.strokes[3].progress = state.stroke3;
    this.strokes[4].progress = state.stroke4;

    // Emit particles along active strokes
    if (now - this.lastParticleTime > 16 && state.sprayT > 0) {
      this.lastParticleTime = now;
      for (const stroke of this.strokes) {
        if (stroke.progress < 0.05) continue;
        // Spray at the leading edge of the stroke
        const tip = bezierPoint(stroke.points, Math.min(stroke.progress, 1));
        const count = this.opts.density === "high" ? 4 : this.opts.density === "medium" ? 2 : 1;
        for (let i = 0; i < count; i++) {
          this.particles.push(sprayAt(tip.x, tip.y, stroke.width * 0.8, stroke.color));
        }
      }
      // Decay old particles
      for (const p of this.particles) {
        p.y += p.vy;
        p.x += p.vx;
        p.life -= 0.015;
        p.opacity *= 0.97;
      }
      this.particles = this.particles.filter((p) => p.life > 0.01);
      if (this.particles.length > 300) this.particles.splice(0, this.particles.length - 300);
    }

    // Render
    const ctx = this.opts.canvas.getContext("2d");
    if (ctx) {
      const w = this.opts.canvas.offsetWidth;
      const h = this.opts.canvas.offsetHeight;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, w, h);
      renderStrokes(ctx, this.strokes, this.particles);
    }

    // Notify React of reveal states
    this.opts.onStateUpdate(state.logoReveal, state.textReveal, state.dissolveT, state.canvasOpacity);

    const ts = buildTimestamps(mode);
    if (elapsed >= ts[ts.length - 1]) {
      this.opts.onComplete();
      return;
    }

    this.rafId = requestAnimationFrame(this.loop);
  };
}
