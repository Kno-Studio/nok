import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_STATE, isFirstLaunch, restoreState, saveState } from "../src/window-state.ts";

const screen = { x: 0, y: 0, width: 1920, height: 1080 };

describe("restoreState", () => {
  it("keeps a window that is on a display", () => {
    const saved = { bounds: { x: 100, y: 100, width: 1200, height: 800 }, maximized: true };
    expect(restoreState(saved, [screen])).toEqual(saved);
  });

  it("drops the position of a window left on an unplugged display", () => {
    const saved = { bounds: { x: 3000, y: 100, width: 1200, height: 800 }, maximized: false };
    expect(restoreState(saved, [screen])).toEqual({
      bounds: DEFAULT_STATE.bounds,
      maximized: false,
    });
  });

  it("ignores junk and tiny windows", () => {
    expect(restoreState("nope", [screen])).toEqual(DEFAULT_STATE);
    expect(restoreState({ bounds: { x: 0, y: 0, width: 10, height: 10 } }, [screen])).toEqual(
      DEFAULT_STATE,
    );
  });
});

it("is the first launch only until the window has been saved", () => {
  const path = join(mkdtempSync(join(tmpdir(), "nok-")), "desktop", "window.json");
  expect(isFirstLaunch(path)).toBe(true);
  saveState(path, DEFAULT_STATE);
  expect(isFirstLaunch(path)).toBe(false);
});
