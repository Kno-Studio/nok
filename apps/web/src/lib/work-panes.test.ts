import { describe, expect, it } from "vitest";
import { type Layout, SIDEBAR, setOpen, toolPanes } from "./layout";
import { PRESETS } from "./layout-presets";
import { flipWork, workPanes } from "./work-panes";

const preset = (id: string): Layout => {
  const found = PRESETS.find((p) => p.id === id);
  if (!found) throw new Error(`No preset ${id}`);
  return found.layout;
};

describe("workPanes", () => {
  it("are the panes beside the chat, on either side", () => {
    expect(workPanes(preset("classic"))).toEqual(["tools"]);
    expect(workPanes(preset("middle"))).toEqual(["tools"]);
    expect(workPanes(preset("stacked"))).toEqual(["tools", "terminal"]);
    expect(workPanes(preset("editor"))).toEqual(["files", "tools", "terminal"]);
  });

  it("leave a terminal below the chat to its own shortcut", () => {
    expect(workPanes(preset("terminal-below"))).toEqual(["tools"]);
    expect(workPanes(preset("terminal-wide"))).toEqual(["tools"]);
  });

  it("never include the sidebar, and miss nothing but a terminal", () => {
    for (const { layout } of PRESETS) {
      const ids = workPanes(layout);
      expect(ids).not.toContain(SIDEBAR);
      const missed = toolPanes(layout).filter((pane) => !ids.includes(pane.id));
      expect(missed.flatMap((pane) => pane.tools).every((tool) => tool === "terminal")).toBe(true);
    }
  });
});

describe("flipWork", () => {
  const only = (...ids: string[]) => setOpen(preset("stacked"), (pane) => ids.includes(pane.id));
  const all = { show: true, ids: ["tools", "terminal"] };

  it("hides what shows, then brings the same panes back", () => {
    expect(flipWork(only("tools"), [])).toEqual({ show: false, ids: ["tools"] });
    expect(flipWork(only(), ["tools"])).toEqual({ show: true, ids: ["tools"] });
  });

  it("opens everything when only a terminal was hidden, or nothing was", () => {
    expect(flipWork(only(), ["terminal"])).toEqual(all);
    expect(flipWork(only(), [])).toEqual(all);
  });

  it("uncovers panes behind an expanded one instead of hiding them", () => {
    expect(flipWork(only("tools", "terminal"), [], ["tools", "terminal"])).toEqual(all);
  });
});
