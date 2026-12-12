/**
 * Nexo Unity — Opening Animation
 * Remotion composition: frame-accurate reconstruction of the reference opening sting.
 *
 * Visual language: spray-paint explosion from bottom-left → graffiti lockup assembles
 * rightward → long hold → exit fade to transparent.
 *
 * Reference: /Users/devjavi/Downloads/Openning Animation.mov (780×484, 432 frames @ 43 fps)
 * Output: 1920×1080 @ 60fps, RGBA, transparent background
 *
 * Monochrome translation:
 *   violet/magenta fills  → #FFFFFF / #E0E0E0
 *   purple atmosphere     → rgba(255,255,255, 0.08-0.25) soft glow
 *   black background      → fully transparent (alpha=0)
 */

import React from "react";
import {
  AbsoluteFill,
  useCurrentFrame,
  interpolate,
  Easing,
} from "remotion";

// ── Composition spec ───────────────────────────────────────────────────────────

export const COMPOSITION = {
  width: 1920,
  height: 1080,
  fps: 60,
  durationInFrames: 600, // 10 s
};

// ── Phase timings (frames at 60 fps) ──────────────────────────────────────────

const P = {
  fragmentPeak: 16,  // 0.27 s — spray splat at max scatter
  cloudPeak:    22,  // 0.37 s — atmosphere at max density
  halfReveal:   30,  // 0.50 s — 50% of lockup visible
  cloudClear:   55,  // 0.92 s — cloud mostly dissipated
  lockupClean:  88,  // 1.47 s — lockup fully settled, clean
  holdEnd:      570, // 9.50 s — exit begins
  fadeEnd:      600, // 10.0 s — fully transparent
};

// ── Lockup geometry (1920×1080) ───────────────────────────────────────────────
// Origin matches reference: ~20% from left, ~75% from top (bottom-left quadrant)
// Lockup is horizontally centred in the frame.

const G = {
  originX: 384,  // spray explosion origin
  originY: 810,

  // Logo box (Nexo N mark)
  logoX:  578,
  logoY:  388,
  logoW:  244,
  logoH:  304,

  // Wordmark text ("NEXO" / "UNITY")
  textX:  860,
  nexoY:  562,    // baseline, line 1
  harnY:  718,    // baseline, line 2
  fontSize: 158,
};

// ── Monochrome palette ─────────────────────────────────────────────────────────

const C = {
  white:    "#FFFFFF",
  silver:   "#D8D8D8",
  chrome:   "#B0B0B0",
  gray:     "#707070",
  dark:     "#484848",
  muted:    "#383838",
};

// ── Helpers ────────────────────────────────────────────────────────────────────

function clamp(x: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, x));
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * clamp(t, 0, 1);
}

// ── Particle data (deterministic, no Math.random at render time) ───────────────
// Each particle: { vx, vy } velocity in px over 60 frames, r size, d frame delay, o opacity

const PARTICLES = [
  // id  vx     vy      r   d    o
  [   0,  380, -130,  6,   0, 0.90 ],
  [   1,  520,  -60,  4,   1, 0.80 ],
  [   2,  670,   22,  3,   0, 0.70 ],
  [   3,  260, -260,  5,   2, 0.85 ],
  [   4,  130, -370,  4,   1, 0.60 ],
  [   5,  780,  -86,  7,   0, 0.95 ],
  [   6,  455, -216,  3,   3, 0.70 ],
  [   7,  303,  108,  5,   0, 0.65 ],
  [   8,  865,  -22,  4,   1, 0.80 ],
  [   9,  195, -195,  8,   0, 0.90 ],
  [  10,  562,  151,  3,   2, 0.50 ],
  [  11,  390, -390,  3,   0, 0.75 ],
  [  12,   86, -476,  4,   1, 0.60 ],
  [  13,  693,  216,  5,   3, 0.70 ],
  [  14,  282,  -86,  10,  0, 0.85 ],
  [  15,  953, -151,  3,   1, 0.60 ],
  [  16,  -86, -238,  4,   2, 0.50 ],
  [  17,  498, -303,  3,   0, 0.70 ],
  [  18,  346,  303,  4,   1, 0.55 ],
  [  19, 1082,   43,  6,   0, 0.75 ],
  [  20,  606, -476,  3,   2, 0.65 ],
  [  21,   65, -606,  5,   0, 0.80 ],
  [  22,  845, -346,  3,   3, 0.60 ],
  [  23,  238,  455,  4,   1, 0.50 ],
  [  24,  151, -151,  7,   0, 0.90 ],
] as const;

// ── Filter IDs ─────────────────────────────────────────────────────────────────

const FID = {
  graffiti: "graffiti-tex",
  spray:    "spray-cloud",
  revBlur:  "reveal-blur",
  revMask:  "reveal-mask",
};

// ── SVG Filter definitions ─────────────────────────────────────────────────────

function Filters() {
  return (
    <defs>
      {/* Graffiti texture: displaces edges to look hand-painted, punches spray holes */}
      <filter
        id={FID.graffiti}
        x="-8%" y="-8%" width="116%" height="116%"
        colorInterpolationFilters="sRGB"
      >
        <feTurbulence
          type="fractalNoise"
          baseFrequency="0.055 0.065"
          numOctaves={4}
          seed={3}
          result="noise"
        />
        <feDisplacementMap
          in="SourceGraphic"
          in2="noise"
          scale={7}
          xChannelSelector="R"
          yChannelSelector="G"
          result="displaced"
        />
        {/* Fine spray hole mask — erodes ~12% of pixels */}
        <feTurbulence
          type="turbulence"
          baseFrequency="0.52"
          numOctaves={2}
          seed={11}
          result="fine"
        />
        <feColorMatrix
          type="matrix"
          in="fine"
          values="0 0 0 0 0
                  0 0 0 0 0
                  0 0 0 0 0
                  -2 0 0 5 -2.4"
          result="holeMask"
        />
        <feComposite in="displaced" in2="holeMask" operator="in" />
      </filter>

      {/* Spray-cloud atmosphere: organic blob edges */}
      <filter
        id={FID.spray}
        x="-60%" y="-80%" width="220%" height="260%"
        colorInterpolationFilters="sRGB"
      >
        <feTurbulence
          type="turbulence"
          baseFrequency="0.009 0.012"
          numOctaves={2}
          seed={7}
          result="turb"
        />
        <feDisplacementMap
          in="SourceGraphic"
          in2="turb"
          scale={90}
          result="displaced"
        />
        <feGaussianBlur stdDeviation={28} result="blurred" />
      </filter>

      {/* Soft-edged reveal mask blur — creates spray-paint edge quality */}
      <filter id={FID.revBlur} x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation={48} />
      </filter>

      {/* Reveal mask: expanding blurred circle from origin */}
      <mask id={FID.revMask}>
        <RevealCircle />
      </mask>
    </defs>
  );
}

// ── Reveal circle (inside defs) ────────────────────────────────────────────────

function RevealCircle() {
  const frame = useCurrentFrame();

  const r = interpolate(frame, [0, P.lockupClean], [0, 1800], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });

  return (
    <circle
      cx={G.originX}
      cy={G.originY}
      r={r}
      fill="white"
      filter={`url(#${FID.revBlur})`}
    />
  );
}

// ── Spray atmosphere ───────────────────────────────────────────────────────────

function SprayAtmosphere({ frame }: { frame: number }) {
  // Scales out from origin, then fades
  const scl = interpolate(frame, [0, P.cloudPeak], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });

  const op = interpolate(
    frame,
    [2, P.cloudPeak, P.lockupClean],
    [0, 0.80, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );

  if (op <= 0) return null;

  const cx = 920;
  const cy = 528;

  return (
    <g
      style={{
        transformOrigin: `${G.originX}px ${G.originY}px`,
        transform: `scale(${scl})`,
        opacity: op,
      }}
      filter={`url(#${FID.spray})`}
    >
      {/* Main horizontal cloud band */}
      <ellipse cx={cx} cy={cy} rx={680} ry={175} fill="rgba(255,255,255,0.22)" />
      {/* Dense core near origin */}
      <ellipse cx={520} cy={610} rx={260} ry={160} fill="rgba(255,255,255,0.18)" />
      {/* Upper haze trailing right */}
      <ellipse cx={1060} cy={462} rx={360} ry={110} fill="rgba(255,255,255,0.12)" />
      {/* Far-right trail */}
      <ellipse cx={1340} cy={520} rx={200} ry={90} fill="rgba(255,255,255,0.09)" />
      {/* Low origin haze */}
      <ellipse cx={G.originX} cy={G.originY} rx={180} ry={140} fill="rgba(255,255,255,0.14)" />
    </g>
  );
}

// ── Nexo N mark ───────────────────────────────────────────────────────────────
// Block N in a 200×240 viewBox. Path verified correct (see geometric analysis).

const N_PATH = "M 10,10 L 10,230 L 60,230 L 60,120 L 140,230 L 190,230 L 190,10 L 140,10 L 140,120 L 60,10 Z";

function NLogo() {
  return (
    <svg
      x={G.logoX}
      y={G.logoY}
      width={G.logoW}
      height={G.logoH}
      viewBox="0 0 200 240"
      overflow="visible"
    >
      {/* 3-D depth shadow */}
      <path
        d={N_PATH}
        fill={C.gray}
        transform="translate(9,9)"
        filter={`url(#${FID.graffiti})`}
      />

      {/* Main N — white */}
      <path
        d={N_PATH}
        fill={C.white}
        stroke="#000"
        strokeWidth={2.5}
        strokeLinejoin="round"
        filter={`url(#${FID.graffiti})`}
      />

      {/* Graffiti decorations */}
      {/* Top-left hollow diamond tag */}
      <path
        d="M -16,8 L -4,-6 L 8,8 L -4,22 Z"
        fill="none"
        stroke={C.chrome}
        strokeWidth={1.8}
      />
      {/* Bottom-right dot cluster */}
      <circle cx={208} cy={220} r={5} fill={C.gray} />
      <circle cx={220} cy={232} r={3} fill={C.muted} />
      {/* Left side fine vertical mark */}
      <line x1={-6} y1={60} x2={-6} y2={180} stroke={C.muted} strokeWidth={1.5} />
      <polygon points="-6,56 -10,64 -2,64" fill={C.muted} />
      {/* Small NX tag lower-left */}
      <text
        x={-18}
        y={240}
        fontFamily="'Impact', 'Arial Black', sans-serif"
        fontSize={14}
        fill={C.muted}
        letterSpacing={2}
      >
        NX
      </text>
      {/* Drip from bottom of N's left column */}
      <path
        d="M 28,230 Q 28,250 32,268 Q 36,274 32,284"
        stroke={C.chrome}
        strokeWidth={2}
        fill="none"
        strokeLinecap="butt"
      />
      <ellipse cx={32} cy={290} rx={5} ry={8} fill={C.chrome} />
    </svg>
  );
}

// ── Wordmark: NEXO / UNITY ───────────────────────────────────────────────────

function Wordmark({ frame }: { frame: number }) {
  // Text builds in 8 frames after the logo starts revealing
  const textDelay = 8;
  const textOp = interpolate(
    frame,
    [textDelay, P.halfReveal + textDelay],
    [0, 1],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );

  return (
    <g opacity={textOp} filter={`url(#${FID.graffiti})`}>
      {/* Line 1: NEXO */}
      <text
        x={G.textX}
        y={G.nexoY}
        fontFamily="'Impact', 'Arial Black', 'Franklin Gothic Heavy', sans-serif"
        fontSize={G.fontSize}
        fontWeight={900}
        fill={C.white}
        stroke="#000"
        strokeWidth={3}
        strokeLinejoin="round"
        paintOrder="stroke fill"
        letterSpacing={-1}
      >
        NEXO
      </text>

      {/* Line 2: UNITY */}
      <text
        x={G.textX}
        y={G.harnY}
        fontFamily="'Impact', 'Arial Black', 'Franklin Gothic Heavy', sans-serif"
        fontSize={G.fontSize}
        fontWeight={900}
        fill={C.silver}
        stroke="#000"
        strokeWidth={3}
        strokeLinejoin="round"
        paintOrder="stroke fill"
        letterSpacing={-1}
      >
        UNITY
      </text>

      {/* Horizontal rule between lines (reference has a thin bar) */}
      <rect
        x={G.textX}
        y={G.nexoY + 14}
        width={520}
        height={2.5}
        fill={C.chrome}
        opacity={0.6}
      />

      {/* Spray drip from final S */}
      <path
        d="M 1398,718 Q 1398,738 1402,752 Q 1406,760 1400,772"
        stroke={C.chrome}
        strokeWidth={2.5}
        fill="none"
        strokeLinecap="butt"
      />
      <ellipse cx={1400} cy={778} rx={6} ry={9} fill={C.chrome} />
    </g>
  );
}

// ── Fragment particles ─────────────────────────────────────────────────────────

function FragmentParticles({ frame }: { frame: number }) {
  return (
    <g>
      {PARTICLES.map(([id, vx, vy, r, delay, baseOp]) => {
        const f = frame - delay;
        if (f < 0) return null;

        // Position: travels vx/vy pixels total, decelerating
        const tPos = clamp(f / 20, 0, 1);
        const posEase = Easing.out(Easing.quad)(tPos);
        const x = G.originX + (vx as number) * posEase;
        const y = G.originY + (vy as number) * posEase;

        // Opacity: fade in over 4 frames, hold, fade out from frame ~16
        const op =
          interpolate(f, [0, 4, P.fragmentPeak, P.cloudClear], [0, baseOp as number, baseOp as number, 0], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          });

        if (op <= 0) return null;

        // Size pulses slightly on impact
        const scalePulse = 1 + interpolate(f, [0, 4, 8], [0, 0.4, 0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        });
        const rr = (r as number) * scalePulse;

        return (
          <circle
            key={id as number}
            cx={x}
            cy={y}
            r={rr}
            fill={C.white}
            opacity={op}
          />
        );
      })}
    </g>
  );
}

// ── Settling texture overlay ───────────────────────────────────────────────────
// Mimics the "wet paint drying" — a noisy overlay that fades out as lockup settles.

function SettlingOverlay({ frame }: { frame: number }) {
  const op = interpolate(
    frame,
    [P.cloudPeak, P.lockupClean],
    [0.18, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );

  if (op <= 0) return null;

  return (
    <rect
      x={G.logoX - 60}
      y={G.logoY - 40}
      width={960}
      height={G.logoH + 80}
      fill="white"
      opacity={op}
      filter={`url(#${FID.spray})`}
    />
  );
}

// ── Main composition ───────────────────────────────────────────────────────────

export function NexoOpening() {
  const frame = useCurrentFrame();

  // Global exit fade
  const globalOp = interpolate(frame, [P.holdEnd, P.fadeEnd], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill style={{ background: "transparent" }}>
      <svg
        viewBox={`0 0 ${COMPOSITION.width} ${COMPOSITION.height}`}
        width={COMPOSITION.width}
        height={COMPOSITION.height}
        style={{
          position: "absolute",
          inset: 0,
          opacity: globalOp,
          overflow: "visible",
        }}
      >
        <Filters />

        {/* Layer 1 — Spray atmosphere (behind everything) */}
        <SprayAtmosphere frame={frame} />

        {/* Layer 2 — Brand lockup, revealed through soft-edged expanding mask */}
        <g mask={`url(#${FID.revMask})`}>
          {/* Layer 3 — Logo N mark */}
          <NLogo />
          {/* Layer 4 — Wordmark */}
          <Wordmark frame={frame} />
        </g>

        {/* Layer 5 — Settling texture overlay (fades as paint "dries") */}
        <SettlingOverlay frame={frame} />

        {/* Layer 6 — Fragment particles (on top of everything) */}
        <FragmentParticles frame={frame} />
      </svg>
    </AbsoluteFill>
  );
}
