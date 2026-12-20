import type { ShortcutId } from "./shortcuts.ts";

export type Editor = "system" | "vscode" | "cursor" | "zed";

export interface SystemNotice {
  title: string;
  body?: string;
  /** Clicking the notice opens this thread. */
  threadId?: string;
}

/**
 * What the desktop app's preload puts on `window.nok`. Absent in a browser tab, so every
 * caller checks for it first.
 */
export interface DesktopBridge {
  daemon: { url: string; token: string };
  app: { version: string; electron: string; platform: string };
  openInEditor(path: string, line?: number, editor?: Editor): Promise<void>;
  revealInFinder(path: string): Promise<void>;
  notify(notice: SystemNotice): void;
  openExternal(url: string): Promise<void>;
  /** A notice was clicked. Returns an unsubscribe. */
  onOpenThread(listener: (threadId: string) => void): () => void;
  /** A native menu item ran a shortcut. Returns an unsubscribe. */
  onShortcut(listener: (id: ShortcutId) => void): () => void;
}

export function desktopBridge(): DesktopBridge | undefined {
  return (globalThis as { nok?: DesktopBridge }).nok;
}
