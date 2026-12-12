import { STAGE_DURATIONS_MS, type BootMode } from "@/stores/bootStore";

export interface GraffitiAnimState {
  t: number;
  stage: 0 | 1 | 2 | 3 | 4;
  // Per-stroke progress (5 strokes)
  stroke0: number;
  stroke1: number;
  stroke2: number;
  stroke3: number;
  stroke4: number;
  // Spray/energy
  sprayT: number;
  energyT: number;
  // Logo + text
  logoReveal: number;
  textReveal: number;
  // Final transition
  dissolveT: number;
  // Canvas opacity (fades out at stage 4)
  canvasOpacity: number;
}

function clamp(x: number, lo = 0, hi = 1): number {
  return Math.max(lo, Math.min(hi, x));
}

function easeOutExpo(t: number): number {
  return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutQuart(t: number): number {
  return 1 - Math.pow(1 - t, 4);
}

export function buildTimestamps(mode: BootMode): number[] {
  const d = STAGE_DURATIONS_MS[mode];
  const ts = [0];
  for (let i = 0; i < d.length; i++) ts.push(ts[i] + d[i]);
  return ts;
}

export function computeAnimState(elapsedMs: number, mode: BootMode): GraffitiAnimState {
  const ts = buildTimestamps(mode);

  let stage: 0 | 1 | 2 | 3 | 4 = 4;
  for (let i = 0; i < 5; i++) {
    if (elapsedMs < ts[i + 1]) {
      stage = i as 0 | 1 | 2 | 3 | 4;
      break;
    }
  }

  const stageStart = ts[stage];
  const stageDur = ts[stage + 1] - stageStart;
  const localT = stageDur > 0 ? clamp((elapsedMs - stageStart) / stageDur) : 1;

  // ── Stage 0: Impact — stroke 0 sweeps in fast (350ms)
  // ── Stage 1: Graffiti Construction — strokes 1-4 build (650ms)
  // ── Stage 2: Brand Formation — logo + text reveal (750ms)
  // ── Stage 3: Identity Lock — settle, stabilize (550ms)
  // ── Stage 4: Obsidian Transition — dissolve to interface (700ms)

  const stroke0 = (() => {
    if (stage === 0) return easeOutExpo(localT);
    return 1;
  })();

  const stroke1 = (() => {
    if (stage < 1) return 0;
    if (stage === 1) return easeOutExpo(clamp(localT * 2));
    return 1;
  })();

  const stroke2 = (() => {
    if (stage < 1) return 0;
    if (stage === 1) return easeOutExpo(clamp((localT - 0.15) * 2.2));
    return 1;
  })();

  const stroke3 = (() => {
    if (stage < 1) return 0;
    if (stage === 1) return easeOutExpo(clamp((localT - 0.3) * 2.5));
    return 1;
  })();

  const stroke4 = (() => {
    if (stage < 1) return 0;
    if (stage === 1) return easeOutExpo(clamp((localT - 0.45) * 2.8));
    return 1;
  })();

  const sprayT = (() => {
    if (stage < 1) return stroke0 * 0.3;
    if (stage === 1) return 0.3 + localT * 0.6;
    if (stage === 2) return 0.9 + localT * 0.1;
    if (stage === 3) return 1 - localT * 0.3; // spray settles
    return 0.7;
  })();

  const energyT = (() => {
    if (stage < 1) return 0;
    if (stage === 1) return localT * 0.5;
    if (stage === 2) return 0.5 + localT * 0.5;
    return 1;
  })();

  const logoReveal = (() => {
    if (stage < 2) return 0;
    if (stage === 2) return easeOutQuart(clamp(localT * 1.5));
    return 1;
  })();

  const textReveal = (() => {
    if (stage < 2) return 0;
    if (stage === 2) return easeOutExpo(clamp((localT - 0.3) * 1.4));
    return 1;
  })();

  const dissolveT = (() => {
    if (stage < 4) return 0;
    return easeInOutCubic(localT);
  })();

  // Canvas fades out during stage 4 dissolve, React UI fades in
  const canvasOpacity = stage < 3 ? 1 : stage === 3 ? 1 - localT * 0.1 : 1 - dissolveT;

  return {
    t: elapsedMs,
    stage,
    stroke0, stroke1, stroke2, stroke3, stroke4,
    sprayT,
    energyT,
    logoReveal,
    textReveal,
    dissolveT,
    canvasOpacity,
  };
}

export function isBootComplete(elapsedMs: number, mode: BootMode): boolean {
  const ts = buildTimestamps(mode);
  return elapsedMs >= ts[ts.length - 1];
}
