import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { getCurrentWindow } from "@tauri-apps/api/window";
import "./styles/globals.css";
import App from "./App";
import { SplashApp } from "@/components/boot/SplashApp";

function isSplashWindow() {
  try {
    return getCurrentWindow().label === "splash";
  } catch {
    return false; // plain browser (vite dev / e2e): no Tauri runtime
  }
}

const splash = isSplashWindow();
if (splash) document.documentElement.classList.add("splash");

createRoot(document.getElementById("root")!).render(
  <StrictMode>{splash ? <SplashApp /> : <App />}</StrictMode>
);
