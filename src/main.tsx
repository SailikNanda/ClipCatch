import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { getCurrentWindow } from "@tauri-apps/api/window";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./index.css";
import { isTauri } from "./lib/api";
import { Dashboard } from "./dashboard/Dashboard";
import { Overlay } from "./overlay/Overlay";

function detectOverlay(): boolean {
  const requested = new URLSearchParams(window.location.search).get("window");
  if (requested === "overlay") return true;
  if (requested === "dashboard" || requested === "main") return false;
  if (!isTauri) return false;
  try {
    return getCurrentWindow().label === "overlay";
  } catch {
    return false;
  }
}

const isOverlay = detectOverlay();
document.documentElement.dataset.theme = "light";
if (isOverlay) {
  document.body.classList.add("overlay-body");
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>{isOverlay ? <Overlay /> : <Dashboard />}</StrictMode>,
);
