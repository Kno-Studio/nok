import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WindowState {
  bounds: Partial<Rect> & { width: number; height: number };
  maximized: boolean;
}

export const DEFAULT_STATE: WindowState = {
  bounds: { width: 1280, height: 820 },
  maximized: false,
};
const MIN = { width: 720, height: 480 };

const isRect = (v: unknown): v is Rect =>
  typeof v === "object" &&
  v !== null &&
  ["x", "y", "width", "height"].every((k) => Number.isFinite((v as Record<string, unknown>)[k]));

const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;

/**
 * The saved window, if it is still sane and on a connected display. A window left on an
 * unplugged monitor comes back at the default size, centred by Electron.
 */
export function restoreState(saved: unknown, workAreas: Rect[]): WindowState {
  if (typeof saved !== "object" || saved === null) return DEFAULT_STATE;
  const { bounds, maximized } = saved as Partial<WindowState>;
  if (!isRect(bounds) || bounds.width < MIN.width || bounds.height < MIN.height) {
    return DEFAULT_STATE;
  }
  if (!workAreas.some((area) => overlaps(bounds, area))) {
    return { bounds: DEFAULT_STATE.bounds, maximized: maximized === true };
  }
  return { bounds, maximized: maximized === true };
}

/** The window is saved from the first launch on, so nothing saved means Nok is being set up. */
export const isFirstLaunch = (path: string) => !existsSync(path);

export function loadState(path: string, workAreas: Rect[]): WindowState {
  try {
    return restoreState(JSON.parse(readFileSync(path, "utf8")), workAreas);
  } catch {
    return DEFAULT_STATE;
  }
}

export function saveState(path: string, state: WindowState): void {
  try {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, JSON.stringify(state));
  } catch {}
}
