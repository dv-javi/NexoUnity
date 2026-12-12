import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { getCurrentWindow } from "@tauri-apps/api/window";
import "./styles/globals.css";
import App from "./App";
import { SplashApp } from "@/components/boot/SplashApp";
import { NotchApp } from "@/components/notch/NotchApp";

function windowLabel() {
  try {
    return getCurrentWindow().label;
  } catch {
    return "main"; // plain browser (vite dev / e2e): no Tauri runtime
  }
}

const label = windowLabel().startsWith("notch-") ? "notch" : windowLabel();
// Both extra windows are transparent: only what they draw shows.
if (label === "splash" || label === "notch") document.documentElement.classList.add("splash");

createRoot(document.getElementById("root")!).render(
  <StrictMode>{label === "splash" ? <SplashApp /> : label === "notch" ? <NotchApp /> : <App />}</StrictMode>
);
