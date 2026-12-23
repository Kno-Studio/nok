import { desktopBridge } from "@nok/client-runtime";

/**
 * Leaves room in the header for the macOS window buttons, which full screen hides. They don't
 * scale with the page, so the inset (see `@nok/tokens`) is divided by the zoom.
 */
export function initWindowButtons() {
  const bridge = desktopBridge();
  if (bridge?.app.platform !== "darwin") return;
  const root = document.documentElement;
  const setZoom = () =>
    root.style.setProperty("--nok-zoom", (window.outerWidth / window.innerWidth).toFixed(3));
  setZoom();
  window.addEventListener("resize", setZoom);
  bridge.onFullScreen((fullScreen) => {
    if (fullScreen) delete root.dataset.windowButtons;
    else root.dataset.windowButtons = "inset";
  });
}
