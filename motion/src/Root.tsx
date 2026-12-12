import { Composition } from "remotion";
import { NexoOpening, COMPOSITION } from "./NexoOpening";

export function RemotionRoot() {
  return (
    <Composition
      id="NexoOpening"
      component={NexoOpening}
      durationInFrames={COMPOSITION.durationInFrames}
      fps={COMPOSITION.fps}
      width={COMPOSITION.width}
      height={COMPOSITION.height}
    />
  );
}
