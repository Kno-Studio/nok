export const SIDEBAR = { initial: 256, min: 208, max: 360 };
export const WORKBENCH = { initial: 480, min: 360 };
export const MAIN_MIN = 400;
/** How much of the thread still shows beside a floating workbench. */
const PEEK = 48;

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export interface PaneWidths {
  sidebar: number;
  workbench: number;
}

/**
 * Pane widths for a window. The workbench is sized as if the sidebar were always open, so
 * toggling one pane never changes the other. With no room for all three, the workbench floats
 * over the thread.
 */
export function paneLayout(window: number, saved: PaneWidths) {
  const sidebar = clamp(saved.sidebar, SIDEBAR.min, SIDEBAR.max);
  const room = window - sidebar - MAIN_MIN;
  const overlay = room < WORKBENCH.min;
  const workbenchMax = Math.max(WORKBENCH.min, overlay ? window - sidebar - PEEK : room);
  return {
    sidebar,
    workbench: clamp(saved.workbench, WORKBENCH.min, workbenchMax),
    workbenchMax,
    overlay,
  };
}
