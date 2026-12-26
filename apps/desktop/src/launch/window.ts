import { BrowserWindow, type Display, systemPreferences } from "electron";
import type { Ready } from "./page.ts";

export interface Launch {
  /** The screen is black now, so what opens behind it isn't seen. */
  covered: Promise<void>;
  /** The app can be seen now. */
  ready: (app: BrowserWindow) => Promise<void>;
  /** Takes it away at once. */
  stop: () => void;
}

const NONE: Launch = { covered: Promise.resolve(), ready: async () => {}, stop: () => {} };
const LONGEST_MS = 15_000;

/** Plays the logo on black over the whole screen while the app starts, then opens onto the app. */
export function playLaunch(page: string, display: Display): Launch {
  if (process.platform !== "darwin") return NONE;
  if (systemPreferences.getAnimationSettings().prefersReducedMotion) return NONE;
  const over = new BrowserWindow({
    ...display.bounds,
    show: false,
    frame: false,
    transparent: true,
    hasShadow: false,
    focusable: false,
    movable: false,
    resizable: false,
    skipTaskbar: true,
    enableLargerThanScreen: true,
    webPreferences: { contextIsolation: true, sandbox: true, backgroundThrottling: false },
  });
  over.setAlwaysOnTop(true, "screen-saver");
  // Without this, macOS moves it below the menu bar.
  over.setBounds(display.bounds);
  const stop = () => {
    if (!over.isDestroyed()) over.destroy();
  };
  // Whatever goes wrong, it never stays in front of the screen.
  const limit = setTimeout(stop, LONGEST_MS);
  over.once("closed", () => clearTimeout(limit));

  const covered = new Promise<void>((done) => {
    over.once("closed", () => done());
    over.once("ready-to-show", () => !over.isDestroyed() && over.showInactive());
    over.on("page-title-updated", (_, title) => title === "covered" && done());
  });
  over.loadFile(page).catch(stop);
  return {
    covered,
    async ready(app) {
      try {
        const picture = (await app.webContents.capturePage()).toDataURL();
        const { x, y, width, height } = app.getContentBounds();
        const { bounds } = display;
        const detail: Ready = {
          picture,
          window: { x: x - bounds.x, y: y - bounds.y, width, height },
        };
        if (over.isDestroyed()) return;
        const event = `new CustomEvent("ready", { detail: ${JSON.stringify(detail)} })`;
        await over.webContents.executeJavaScript(`dispatchEvent(${event})`);
      } catch {
        stop();
      }
    },
    stop,
  };
}
