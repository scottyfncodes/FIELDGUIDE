import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { preloadParts } from "./parts";
import { AppBoundary } from "./components/ErrorBoundary";
import "./fonts.css";
import "./index.css";
import "./scenery.css";

/* Sheets move focus to their Back button so keyboard and screen-reader users
   land there. Safari draws a focus ring for that even after a tap, so remember
   how the person last interacted and only ring buttons for keyboard use. */
const root = document.documentElement;
root.dataset.input = window.matchMedia?.("(pointer: coarse)").matches ? "touch" : "keyboard";
window.addEventListener("pointerdown", () => { root.dataset.input = "touch"; }, true);
window.addEventListener("keydown", (e) => { if (!e.metaKey && !e.ctrlKey && !e.altKey) root.dataset.input = "keyboard"; }, true);
/* iOS Safari only paints :active (the pressed states in index.css) once the page listens for touches */
document.addEventListener("touchstart", () => {}, { passive: true });

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <AppBoundary>
      <App />
    </AppBoundary>
  </React.StrictMode>,
);

/* The first screen is up; fetch the rest while there's signal */
setTimeout(preloadParts, 0);

/* Offline shell for the Home Screen app (trailheads rarely have signal) */
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => { /* non-fatal */ });
  });
}
