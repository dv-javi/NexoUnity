import { BootSequence } from "./BootSequence";
import { ipc } from "@/lib/ipc";

/** Root of the transparent, frameless "splash" window: plays the opening, then hands off to "main". */
export function SplashApp() {
  return <BootSequence onDone={() => void ipc.window.finishSplash()} />;
}
