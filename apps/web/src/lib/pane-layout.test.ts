import { describe, expect, it } from "vitest";
import { MAIN_MIN, paneLayout, SIDEBAR, WORKBENCH } from "./pane-layout";

const initial = { sidebar: SIDEBAR.initial, workbench: WORKBENCH.initial };

describe("paneLayout", () => {
  it("uses the saved widths when they fit", () => {
    expect(paneLayout(1440, { sidebar: 300, workbench: 600 })).toMatchObject({
      sidebar: 300,
      workbench: 600,
      overlay: false,
    });
  });

  it("keeps room for the thread when a saved workbench is too wide", () => {
    const { sidebar, workbench } = paneLayout(1280, { ...initial, workbench: 1000 });
    expect(1280 - sidebar - workbench).toBe(MAIN_MIN);
  });

  it("floats the workbench when all three panes can't fit", () => {
    const narrow = paneLayout(720, initial);
    expect(narrow.overlay).toBe(true);
    expect(narrow.workbench).toBeGreaterThanOrEqual(WORKBENCH.min);
    expect(narrow.workbench).toBeLessThan(720 - narrow.sidebar);
  });

  it("brings an out-of-range sidebar back into range", () => {
    expect(paneLayout(1280, { ...initial, sidebar: 10 }).sidebar).toBe(SIDEBAR.min);
    expect(paneLayout(1280, { ...initial, sidebar: 900 }).sidebar).toBe(SIDEBAR.max);
  });
});
