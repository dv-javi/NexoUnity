import { useEffect } from "react";
import { GraffitiSequence } from "./GraffitiSequence";
import { useBootStore } from "@/stores/bootStore";

interface Props {
  onDone: () => void;
}

export function BootSequence({ onDone }: Props) {
  const { mode, density } = useBootStore();
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    if (reducedMotion || mode === "instant") {
      onDone();
      return;
    }

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onDone();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [mode, reducedMotion, onDone]);

  if (reducedMotion || mode === "instant") return null;

  return (
    <GraffitiSequence mode={mode} density={density} onDone={onDone} />
  );
}
