/**
 * GraffitiSequence — opening animation, rebuilt from the reference MOV.
 * Pure SVG + CSS keyframes inside the frameless transparent "splash" window.
 *
 * Rule: everything is fully opaque. No fades, no translucent glows — elements enter and
 * leave with cuts, wipes and scale, so the artwork always reads solid on any desktop.
 *
 * Timeline (cinematic ms):
 *   0–480      N logo is cut into view by diagonal slashes from lower-left, paint specks fly
 *   220–860    ragged spray-paint slashes land one after another into a paint mass,
 *              grainy copper overspray drifts in from lower-left
 *   480–1380   bubble "NEXO" tag: copper outline drawn left→right, body wiped in, drips run
 *   1480–1760  paint collapses into streaks; NEXO / UNITY snaps in with tag lines inside
 *   …–4300     hold
 *   4300–4950  metal blade slashes across and cuts the lockup away → onDone
 */

import { useEffect, type CSSProperties } from "react";
import type { BootMode } from "@/stores/bootStore";

const SPEED: Record<BootMode, number> = { cinematic: 1, fast: 0.4, instant: 0 };
const TOTAL_MS = 5_100;

// Palette from the N logo: brushed silver, dark steel, gunmetal outline, copper glint.
const SILVER = "#E6E6E6";
const IRON = "#141414";
const GLINT = "#E9C29B";
const METAL = "url(#ns-metal)";
const STEEL = "url(#ns-steel)";
const LOGO_SRC = "/assets/nexo-n-mark.png"; // opaque version of the logo (see public/assets)
const FONT = '"Chakra Petch", sans-serif';

/** Seeded PRNG: ragged shapes are identical on every launch. */
function prng(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
}

/** Spray slash from (x1,y1) to (x2,y2): sharp tapered ends, ragged edges. */
function slash(x1: number, y1: number, x2: number, y2: number, w: number, seed: number) {
  const rnd = prng(seed);
  const len = Math.hypot(x2 - x1, y2 - y1);
  const ux = (x2 - x1) / len, uy = (y2 - y1) / len;
  const nx = -uy, ny = ux;
  const steps = Math.max(8, Math.round(len / 14));
  const top: string[] = [], bot: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const h = (w / 2) * Math.max(0.04, Math.min(1, t / 0.12, (1 - t) / 0.07));
    const jt = (rnd() - 0.5) * w * 0.26, jb = (rnd() - 0.5) * w * 0.26;
    const px = x1 + ux * len * t, py = y1 + uy * len * t;
    top.push(`${(px + nx * (h + jt)).toFixed(1)},${(py + ny * (h + jt)).toFixed(1)}`);
    bot.unshift(`${(px - nx * (h + jb)).toFixed(1)},${(py - ny * (h + jb)).toFixed(1)}`);
  }
  return `M${top.join(" L")} L${bot.join(" L")} Z`;
}

// Paint slashes in landing order: [x1, y1, x2, y2, width, startMs, bright]
const SLASHES: [number, number, number, number, number, number, boolean][] = [
  [300, 250, 560, 212, 54, 220, true],
  [316, 324, 650, 284, 64, 290, false],
  [420, 236, 730, 202, 48, 360, true],
  [350, 364, 790, 320, 60, 430, true],
  [470, 294, 812, 262, 74, 500, false],
  [300, 292, 520, 272, 44, 570, true],
  [380, 190, 770, 166, 26, 640, true],
  [560, 342, 822, 302, 36, 700, false],
];
const SLASH_D = SLASHES.map(([x1, y1, x2, y2, w], i) => slash(x1, y1, x2, y2, w, 11 + i * 7));

// Flying specks from the lower-left: [dx, dy, r, delayMs, color]
const SPECKS: [number, number, number, number, string][] = (() => {
  const rnd = prng(7);
  const colors = [SILVER, GLINT, "#8A8A8A", SILVER];
  return Array.from({ length: 56 }, (_, i) => {
    const a = -Math.PI * (0.04 + rnd() * 0.5);
    const d = 50 + rnd() * 380;
    return [Math.cos(a) * d, Math.sin(a) * d, 1 + rnd() * 3, Math.round(rnd() * 300), colors[i % colors.length]];
  });
})();
const OX = 190, OY = 380;

const KF = `
.ns-root * { transform-box: fill-box; }
@keyframes ns-logo {
  0%   { transform: translate(-36px, 28px) scale(.9);
         clip-path: polygon(0% 100%, 0% 100%, 0% 100%, 0% 100%, 0% 100%, 0% 100%); }
  45%  { clip-path: polygon(0% 30%, 22% 8%, 55% 40%, 70% 100%, 30% 100%, 0% 100%); }
  100% { transform: none;
         clip-path: polygon(-5% -10%, 60% -10%, 110% -10%, 110% 110%, 40% 110%, -5% 110%); }
}
@keyframes ns-wipe   { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(0 0 0 0); } }
@keyframes ns-speck  {
  0%   { transform: translate(0,0) scale(1); }
  100% { transform: translate(var(--dx), var(--dy)) scale(0); }
}
@keyframes ns-dust   {
  from { transform: translate(-70px, 24px) scale(.4); }
  to   { transform: none; }
}
@keyframes ns-drip   { from { transform: scaleY(0); } to { transform: scaleY(1); } }
@keyframes ns-streak {
  0%   { transform: none; }
  100% { transform: translateX(80px) scale(1.12, 0); }
}
@keyframes ns-snap {
  from { transform: scale(1.06); clip-path: inset(50% 0 50% 0); }
  to   { transform: none;        clip-path: inset(-10% -5% -10% -5%); }
}
@keyframes ns-draw   { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes ns-cut    { from { clip-path: inset(-10% -10% -10% -10%); } to { clip-path: inset(-10% -10% -10% 110%); } }
@keyframes ns-blade  {
  0%   { clip-path: inset(0 100% 0 0); }
  50%  { clip-path: inset(0 0 0 0); }
  100% { clip-path: inset(0 0 0 100%); }
}
`;

/** Animation shorthand scaled by the speed variable; "both" holds first/last frames. */
const anim = (name: string, dur: number, delay = 0, ease = "cubic-bezier(.22,.8,.3,1)"): CSSProperties => ({
  animation: `${name} calc(var(--s) * ${dur}ms) calc(var(--s) * ${delay}ms) ${ease} both`,
});

interface Props {
  mode: BootMode;
  onDone: () => void;
}

export function GraffitiSequence({ mode, onDone }: Props) {
  const speed = SPEED[mode];

  useEffect(() => {
    if (speed === 0) { onDone(); return; }
    const t = setTimeout(onDone, TOTAL_MS * speed);
    return () => clearTimeout(t);
  }, [speed, onDone]);

  if (speed === 0) return null;

  const dash = { pathLength: 1, strokeDasharray: 1 } as const;
  const tag = { x: 430, y: 318, fontFamily: FONT, fontWeight: 700, fontSize: 112, letterSpacing: -2 } as const;
  const word = { fontFamily: FONT, fontWeight: 700, fontSize: 104 } as const;

  return (
    <div className="ns-root fixed inset-0 select-none" style={{ "--s": speed } as CSSProperties} onClick={onDone}>
      <style>{KF}</style>
      <svg viewBox="0 0 960 560" className="w-full h-full" aria-label="Nexo Unity">
        <defs>
          <linearGradient id="ns-metal" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#FFFFFF" />
            <stop offset=".3" stopColor="#E8E8E8" />
            <stop offset=".62" stopColor="#A8A8A8" />
            <stop offset="1" stopColor="#5E5E5E" />
          </linearGradient>
          <linearGradient id="ns-steel" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor="#9C9C9C" />
            <stop offset=".55" stopColor="#5C5C5C" />
            <stop offset="1" stopColor="#2E2E2E" />
          </linearGradient>
          {/* Ragged spray edge, kept hard (no blur → no translucent rim) */}
          <filter id="ns-spray" x="-5%" y="-40%" width="110%" height="180%">
            <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves={2} seed={8} result="n" />
            <feDisplacementMap in="SourceGraphic" in2="n" scale={9} xChannelSelector="R" yChannelSelector="G" />
          </filter>
          {/* Overspray: opaque specks, denser toward the middle of the source shape */}
          <filter id="ns-dust" x="-40%" y="-80%" width="180%" height="260%">
            <feGaussianBlur in="SourceAlpha" stdDeviation={18} result="blob" />
            <feTurbulence type="fractalNoise" baseFrequency="1.3" numOctaves={1} seed={2} result="g" />
            <feColorMatrix in="g" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0" result="ga" />
            <feComposite in="ga" in2="blob" operator="arithmetic" k1={0} k2={1} k3={0.9} k4={-0.8} result="mix" />
            <feComponentTransfer in="mix" result="specks"><feFuncA type="discrete" tableValues="0 1" /></feComponentTransfer>
            <feFlood floodColor={GLINT} /><feComposite in2="specks" operator="in" />
          </filter>
          {/* Bubble letters: glyphs swollen and rounded (hard threshold keeps them opaque) */}
          <filter id="ns-bubble" x="-10%" y="-30%" width="120%" height="160%">
            <feMorphology in="SourceAlpha" operator="dilate" radius={6} result="d" />
            <feGaussianBlur in="d" stdDeviation={4} result="b" />
            <feComponentTransfer in="b" result="blob"><feFuncA type="discrete" tableValues="0 1" /></feComponentTransfer>
            <feFlood floodColor="#D6D6D6" /><feComposite in2="blob" operator="in" result="base" />
            <feMerge><feMergeNode in="base" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
          <filter id="ns-bubble-line" x="-10%" y="-30%" width="120%" height="160%">
            <feMorphology in="SourceAlpha" operator="dilate" radius={6} result="d" />
            <feGaussianBlur in="d" stdDeviation={4} result="b" />
            <feComponentTransfer in="b" result="blob"><feFuncA type="discrete" tableValues="0 1" /></feComponentTransfer>
            <feMorphology in="blob" operator="dilate" radius={5} result="big" />
            <feComposite in="big" in2="blob" operator="out" result="ring" />
            <feMorphology in="big" operator="dilate" radius={2} result="bigger" />
            <feComposite in="bigger" in2="big" operator="out" result="edge" />
            <feFlood floodColor={GLINT} /><feComposite in2="ring" operator="in" result="copper" />
            <feFlood floodColor={IRON} /><feComposite in2="edge" operator="in" result="dark" />
            <feMerge><feMergeNode in="dark" /><feMergeNode in="copper" /></feMerge>
          </filter>
          <clipPath id="ns-text">
            <text x="372" y="278" {...word}>NEXO</text>
            <text x="372" y="376" {...word}>UNITY</text>
          </clipPath>
        </defs>

        <g transform="translate(40 0)">
          {/* Lockup: cut away left→right as the blade passes */}
          <g style={anim("ns-cut", 420, 4380, "cubic-bezier(.5,0,.3,1)")}>
            {/* ── Graffiti phase; collapses into streaks at 1480ms ── */}
            <g style={{ ...anim("ns-streak", 280, 1480, "cubic-bezier(.6,0,.9,.5)"), transformOrigin: "left center" }}>
              {/* Copper overspray (lower-left) */}
              <ellipse cx="300" cy="372" rx="200" ry="38" fill={GLINT} filter="url(#ns-dust)"
                style={{ ...anim("ns-dust", 640, 180, "ease-out"), transformOrigin: "left center" }} />

              {/* Paint slashes */}
              <g filter="url(#ns-spray)">
                {SLASHES.map(([, , , , , t, bright], i) => (
                  <path key={i} d={SLASH_D[i]} fill={bright ? METAL : STEEL} stroke={IRON} strokeWidth={1}
                    style={anim("ns-wipe", 160, t, "cubic-bezier(.3,.7,.2,1)")} />
                ))}
              </g>

              {/* Bubble tag: outline first, then body, then drips */}
              <g transform="rotate(-6 560 290)">
                <text {...tag} fill={METAL} filter="url(#ns-bubble)" style={anim("ns-wipe", 260, 940, "linear")}>NEXO</text>
                <text {...tag} fill={IRON} filter="url(#ns-bubble-line)" style={anim("ns-wipe", 420, 480, "linear")}>NEXO</text>
                {[[470, 330, 22], [538, 332, 38], [612, 330, 18], [684, 326, 30]].map(([x, y, h], i) => (
                  <line key={i} x1={x} y1={y} x2={x} y2={y + h} stroke={GLINT} strokeWidth={3.5} strokeLinecap="round"
                    style={{ ...anim("ns-drip", 380, 1040 + i * 70, "ease-in"), transformOrigin: "top" }} />
                ))}
              </g>
            </g>

            {/* Flying specks */}
            {SPECKS.map(([dx, dy, r, delay, color], i) => (
              <circle key={i} cx={OX} cy={OY} r={r} fill={color}
                style={{ ...anim("ns-speck", 900, delay, "ease-out"), "--dx": `${dx}px`, "--dy": `${dy}px` } as CSSProperties} />
            ))}

            {/* N logo */}
            <g style={{ ...anim("ns-logo", 480, 0, "cubic-bezier(.2,.8,.25,1)"), transformOrigin: "center" }}>
              <image href={LOGO_SRC} x="156" y="192" width="206" height="183" />
            </g>

            {/* Wordmark snaps in; the tag's lines stay inside the letters */}
            <g style={{ ...anim("ns-snap", 150, 1480, "cubic-bezier(.2,.9,.3,1)"), transformOrigin: "center" }}>
              <text x="372" y="278" {...word} fill={METAL} stroke={IRON} strokeWidth={3} paintOrder="stroke fill">NEXO</text>
              <text x="372" y="376" {...word} fill={METAL} stroke={IRON} strokeWidth={3} paintOrder="stroke fill">UNITY</text>
              <g clipPath="url(#ns-text)" fill="none" strokeLinecap="round">
                <path d="M372 250 C 400 214 440 214 452 244 C 462 270 500 270 512 240 C 526 206 572 210 580 244 C 588 270 630 268 650 236"
                  stroke={GLINT} strokeWidth={2.5} {...dash} style={anim("ns-draw", 240, 1480)} />
                <path d="M380 352 C 410 318 444 320 456 350 C 470 380 512 372 520 340 C 530 306 580 312 588 346 C 596 376 650 370 690 330"
                  stroke={GLINT} strokeWidth={2.5} {...dash} style={anim("ns-draw", 240, 1520)} />
                <path d="M470 256 l 0 34 M 560 262 l 0 26 M 610 356 l 0 22"
                  stroke={IRON} strokeWidth={1.8} {...dash} style={anim("ns-draw", 200, 1580)} />
              </g>
            </g>
          </g>

          {/* Closing blade: hooked, thick in the middle, tapering to a point; wiped on then off */}
          <g fill={METAL} stroke={IRON} strokeWidth={1.5} paintOrder="stroke fill"
            style={anim("ns-blade", 650, 4300, "cubic-bezier(.5,0,.3,1)")}>
            <path d="M404 434 C 360 458 336 500 370 507 C 450 504 560 440 690 356 C 560 430 455 488 382 494 C 362 494 370 466 404 434 Z" />
            <path d="M470 492 L 520 470 L 476 488 Z M 606 412 L 640 390 L 610 408 Z M 700 352 L 716 344 L 702 350 Z" />
          </g>
        </g>
      </svg>
    </div>
  );
}
