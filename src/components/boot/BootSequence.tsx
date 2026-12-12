import { useCallback, useEffect, useRef } from "react";
import { GraffitiSequence } from "./GraffitiSequence";
import { useBootStore } from "@/stores/bootStore";

// Hard deadline — absolute ceiling on boot time regardless of animation state.
const MAX_BOOT_MS = 12_000;

interface Props {
  onDone: () => void;
}

export function BootSequence({ onDone }: Props) {
  const { mode } = useBootStore();
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const doneRef   = useRef(false);
  const onDoneRef = useRef(onDone);
  useEffect(() => { onDoneRef.current = onDone; }, [onDone]);

  // safeOnDone: stable identity, fires parent callback exactly once.
  const safeOnDone = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    onDoneRef.current();
  }, []);

  useEffect(() => {
    if (reducedMotion || mode === "instant") {
      safeOnDone();
      return;
    }
    const deadline = setTimeout(safeOnDone, MAX_BOOT_MS);
    const handleKey = (e: KeyboardEvent) => { if (e.key === "Escape") safeOnDone(); };
    window.addEventListener("keydown", handleKey);
    return () => {
      clearTimeout(deadline);
      window.removeEventListener("keydown", handleKey);
    };
  }, [mode, reducedMotion, safeOnDone]);

  if (reducedMotion || mode === "instant") return null;

  return <GraffitiSequence mode={mode} onDone={safeOnDone} />;
}
