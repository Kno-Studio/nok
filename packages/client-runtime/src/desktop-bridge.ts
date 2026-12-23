import type { BrowserBridge } from "./browser-bridge.ts";
import type { ShortcutId } from "./shortcuts.ts";

export interface SystemNotice {
  title: string;
  body?: string;
  /** Clicking the notice opens this thread. */
  threadId?: string;
}

/**
 * What the desktop app's preload puts on `window.nok`. Absent in a browser tab, so every
 * caller checks for it first. Opening files in an editor is the daemon's `editor.open`.
 */
export interface DesktopBridge {
  daemon: { url: string; token: string };
  app: { version: string; electron: string; platform: string };
  /** How far the page is zoomed, 1 at 100%. `outerWidth` can be 0 or stale, so don't use that. */
  zoom(): number;
  revealInFinder(path: string): Promise<void>;
  /** The system's folder picker; null when it's cancelled. */
  pickFolder(): Promise<string | null>;
  /** Where a dropped file or folder is on disk. */
  pathForFile(file: File): string;
  notify(notice: SystemNotice): void;
  openExternal(url: string): Promise<void>;
  /** A notice was clicked. Returns an unsubscribe. */
  onOpenThread(listener: (threadId: string) => void): () => void;
  /** A native menu item ran a shortcut. Returns an unsubscribe. */
  onShortcut(listener: (id: ShortcutId) => void): () => void;
  /** Called at once with the current state, then on every change. Returns an unsubscribe. */
  onFullScreen(listener: (fullScreen: boolean) => void): () => void;
  /**
   * Fingers started or stopped scrolling on the trackpad. Never called where the system doesn't
   * say. Returns an unsubscribe.
   */
  onFingers(listener: (down: boolean) => void): () => void;
  browser: BrowserBridge;
}

export function desktopBridge(): DesktopBridge | undefined {
  return (globalThis as { nok?: DesktopBridge }).nok;
}
