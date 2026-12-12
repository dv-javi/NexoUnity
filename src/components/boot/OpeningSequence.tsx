/**
 * OpeningSequence — the launch animation, drawn in the frameless transparent "splash" window.
 * HTML + CSS keyframes only; every timing scales with --s (cinematic 1, fast 0.4).
 *
 * Everything is solid: elements enter and leave through masks and motion, never fades.
 *
 * Timeline (cinematic ms):
 *    0–750    N mark opens from a vertical slit and settles from 0.9 scale
 *  350–1050   light sweeps across the steel of the N
 *  800–1350   mark glides left; a hairline draws; NEXO / UNITY slide out from behind it
 * 1350–2050   light sweeps across the wordmark, tagline types in
 *    …–2900   hold
 * 2900–3400   lockup closes into a horizontal line and the line retracts → onDone
 */

import { useEffect, type CSSProperties } from "react";
import type { BootMode } from "@/stores/bootStore";

const SPEED: Record<BootMode, number> = { cinematic: 1, fast: 0.4, instant: 0 };
const TOTAL_MS = 3_450;
const LOGO_SRC = "/assets/nexo-n-mark.png";

/** Keyframe shorthand: duration/delay in cinematic ms, scaled by --s. */
const anim = (name: string, dur: number, delay: number, ease = "cubic-bezier(0.16,1,0.3,1)") =>
  `${name} calc(${dur}ms * var(--s)) ${ease} calc(${delay}ms * var(--s)) both`;

const CSS = `
@keyframes os-open   { from { clip-path: inset(0 50% 0 50%); transform: scale(.9) } to { clip-path: inset(0 0 0 0); transform: scale(1) } }
@keyframes os-glide  { from { transform: translateX(0) } to { transform: translateX(-158px) } }
@keyframes os-sweep  { from { transform: translateX(-120%) skewX(-18deg) } to { transform: translateX(220%) skewX(-18deg) } }
@keyframes os-rule   { from { transform: scaleY(0) } to { transform: scaleY(1) } }
@keyframes os-word   { from { clip-path: inset(0 100% 0 0); transform: translateX(-36px) } to { clip-path: inset(0 0 0 0); transform: translateX(0) } }
@keyframes os-shine  { from { background-position: 120% 0 } to { background-position: -20% 0 } }
@keyframes os-tag    { from { clip-path: inset(0 100% 0 0) } to { clip-path: inset(0 0 0 0) } }
@keyframes os-close  { 0% { clip-path: inset(0 0 0 0) } 60% { clip-path: inset(49.6% 0 49.6% 0) } 100% { clip-path: inset(49.6% 50% 49.6% 50%) } }

.os-word {
  font-family: "Chakra Petch", "Space Grotesk", system-ui, sans-serif;
  font-weight: 700;
  font-size: 76px;
  line-height: .9;
  letter-spacing: .06em;
  color: transparent;
  background: linear-gradient(100deg, #9a9a9a 0%, #f4f4f4 22%, #8c8c8c 40%, #ffffff 50%, #8c8c8c 60%, #e2e2e2 78%, #9a9a9a 100%);
  background-size: 260% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-stroke: 1.25px #1c1c1c;
  filter: drop-shadow(0 2px 0 #0d0d0d);
}
`;

interface Props {
  mode: BootMode;
  onDone: () => void;
}

export function OpeningSequence({ mode, onDone }: Props) {
  const speed = SPEED[mode];

  useEffect(() => {
    if (speed === 0) { onDone(); return; }
    const t = setTimeout(onDone, TOTAL_MS * speed);
    return () => clearTimeout(t);
  }, [speed, onDone]);

  if (speed === 0) return null;

  return (
    <div
      className="fixed inset-0 flex items-center justify-center select-none cursor-default"
      style={{ "--s": speed } as CSSProperties}
      onClick={onDone}
    >
      <style>{CSS}</style>

      {/* Whole lockup closes at the end */}
      <div className="relative flex items-center justify-center" style={{ width: 760, height: 260, animation: anim("os-close", 500, 2900, "cubic-bezier(0.7,0,0.84,0)") }}>
        {/* Wordmark block, revealed from behind the mark */}
        <div className="absolute flex items-center" style={{ left: "50%", marginLeft: -40 }}>
          <div className="w-px h-[150px] mr-7 origin-top" style={{ background: "linear-gradient(#5a5a5a,#e8e8e8 50%,#5a5a5a)", animation: anim("os-rule", 450, 820) }} />
          <div style={{ animation: anim("os-word", 650, 900) }}>
            <div className="os-word" style={{ animation: anim("os-shine", 900, 1350, "cubic-bezier(0.45,0,0.2,1)") }}>NEXO</div>
            <div className="os-word mt-2" style={{ animation: anim("os-shine", 900, 1450, "cubic-bezier(0.45,0,0.2,1)") }}>UNITY</div>
            <div
              className="mt-4 font-mono text-[11px] font-semibold tracking-[0.42em] text-[#8f8f8f]"
              style={{ animation: anim("os-tag", 700, 1550, "steps(22, end)") }}
            >
              AI AGENT ORCHESTRATION
            </div>
          </div>
        </div>

        {/* N mark: opens, gets a light sweep, then glides left to make room */}
        <div className="relative" style={{ animation: anim("os-glide", 650, 780, "cubic-bezier(0.65,0,0.35,1)") }}>
          <div
            className="relative overflow-hidden"
            style={{
              width: 190, height: 169,
              animation: anim("os-open", 750, 0),
              WebkitMaskImage: `url(${LOGO_SRC})`, maskImage: `url(${LOGO_SRC})`,
              WebkitMaskSize: "contain", maskSize: "contain",
              WebkitMaskRepeat: "no-repeat", maskRepeat: "no-repeat",
            }}
          >
            <img src={LOGO_SRC} alt="" draggable={false} className="w-full h-full object-contain" />
            <div
              className="absolute inset-y-0 w-1/3"
              style={{
                left: 0,
                background: "linear-gradient(90deg, transparent, rgba(255,255,255,.85) 50%, transparent)",
                mixBlendMode: "screen",
                animation: anim("os-sweep", 700, 350, "cubic-bezier(0.45,0,0.2,1)"),
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
