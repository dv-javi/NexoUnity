import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";

type Mood = "idle" | "busy" | "alert";

/** A small round creature: two blinking eyes, two little feet. Drawn in SVG, about 16 px wide. */
export function PetSprite({ walking, mood, size = 16 }: { walking: boolean; mood: Mood; size?: number }) {
  const step = walking ? { y: [0, -1.2, 0] } : { y: 0 };
  return (
    <motion.svg width={size} height={size * 0.875} viewBox="0 0 16 14" animate={step} transition={{ duration: 0.32, repeat: walking ? Infinity : 0 }}>
      <motion.rect x="2" y="1" width="12" height="10" rx="5" fill={mood === "alert" ? "#FBBF24" : "#EDEDED"} />
      {/* eyes blink every few seconds */}
      <motion.g animate={{ scaleY: [1, 1, 0.1, 1] }} transition={{ duration: 3.4, times: [0, 0.92, 0.96, 1], repeat: Infinity }} style={{ originY: "6px" }}>
        <rect x="5" y="4.5" width="1.8" height="2.6" rx="0.9" fill="#000" />
        <rect x="9.2" y="4.5" width="1.8" height="2.6" rx="0.9" fill="#000" />
      </motion.g>
      {mood === "busy" && <rect x="6.5" y="8.3" width="3" height="0.9" rx="0.45" fill="#000" />}
      <motion.rect x="4" y="11" width="2.6" height="2" rx="1" fill="#BDBDBD" animate={walking ? { y: [11, 10.2, 11] } : { y: 11 }} transition={{ duration: 0.32, repeat: walking ? Infinity : 0 }} />
      <motion.rect x="9.4" y="11" width="2.6" height="2" rx="1" fill="#BDBDBD" animate={walking ? { y: [10.2, 11, 10.2] } : { y: 11 }} transition={{ duration: 0.32, repeat: walking ? Infinity : 0 }} />
    </motion.svg>
  );
}

/**
 * Wanders back and forth along the collapsed notch, resting now and then. Quicker while an agent
 * runs; stops and hops while a permission waits. Shares `layoutId` with the panel's copy, so it
 * leaps into the header when the notch opens.
 */
export function NotchPet({ width, mood }: { width: number; mood: Mood }) {
  const reduce = useReducedMotion();
  const [walk, setWalk] = useState({ x: width * 0.2, secs: 0, facing: 1, walking: false });

  useEffect(() => {
    if (reduce || mood === "alert") return setWalk((w) => ({ ...w, walking: false, secs: 0 }));
    const speed = mood === "busy" ? 60 : 28; // px per second
    let t = 0;
    const rest = () => {
      setWalk((w) => ({ ...w, walking: false }));
      t = window.setTimeout(wander, mood === "busy" ? 400 : 1200 + Math.random() * 2600);
    };
    const wander = () => {
      setWalk((w) => {
        const to = 8 + Math.random() * (width - 32);
        const secs = Math.abs(to - w.x) / speed;
        t = window.setTimeout(rest, secs * 1000);
        return { x: to, secs, facing: to >= w.x ? 1 : -1, walking: true };
      });
    };
    rest();
    return () => window.clearTimeout(t);
  }, [width, mood, reduce]);

  return (
    <motion.div
      className="absolute bottom-[5px] left-0 pointer-events-none"
      initial={false}
      animate={{ x: walk.x }}
      transition={{ type: "tween", ease: "linear", duration: walk.secs }}
    >
      <motion.div
        layoutId="notch-pet"
        animate={mood === "alert" ? { y: [0, -4, 0] } : { y: 0 }}
        transition={mood === "alert" ? { duration: 0.5, repeat: Infinity, repeatDelay: 0.4 } : { duration: 0.2 }}
      >
        <motion.div animate={{ scaleX: walk.facing }} transition={{ duration: 0.15 }}>
          <PetSprite walking={walk.walking} mood={mood} />
        </motion.div>
      </motion.div>
    </motion.div>
  );
}
