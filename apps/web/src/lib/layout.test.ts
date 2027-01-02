import { describe, expect, it } from "vitest";
import { type Arrangement, arrange, type Box, THREAD_MIN, TOOLS_MIN } from "./arrange";
import { type DockItem, type DockTarget, dock, dropTarget } from "./dock";
import {
  isSplit,
  type Layout,
  leaves,
  mendLayout,
  type PaneNode,
  paneOf,
  resize,
  SIDEBAR,
  type Side,
  setOpen,
  shapeOf,
  THREAD,
  TOOLS,
  toolPanes,
} from "./layout";
import { PRESETS } from "./layout-presets";

const W = 1600;
const H = 1000;
const preset = (id: string): Layout => {
  const found = PRESETS.find((p) => p.id === id);
  if (!found) throw new Error(`No preset ${id}`);
  return found.layout;
};
const boxes = (now: Arrangement) => Object.values(now.panes).filter((p) => p.open);
const areaOf = (b: Box) => b.width * b.height;
const box = (now: Arrangement, id: string) => {
  const pane = now.panes[id];
  if (!pane) throw new Error(`No pane ${id}`);
  return pane.box;
};

function expectTiled(layout: Layout) {
  const now = arrange(layout, W, H);
  expect(boxes(now).reduce((sum, p) => sum + areaOf(p.box), 0)).toBe(W * H);
  for (const { box: b } of boxes(now)) {
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.y).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(W);
    expect(b.y + b.height).toBeLessThanOrEqual(H);
  }
}

function expectSound(layout: Layout) {
  expect(
    toolPanes(layout)
      .flatMap((pane) => pane.tools)
      .sort(),
  ).toEqual([...TOOLS].sort());
  const all = leaves(layout.root).map((leaf) => leaf.id);
  expect(all.filter((id) => id === THREAD)).toHaveLength(1);
  expect(new Set(all).size).toBe(all.length);
  expect(all).toContain(layout.fill);
  const nested = (node: PaneNode): boolean =>
    isSplit(node) &&
    (node.children.length < 2 ||
      node.children.some((c) => (isSplit(c) && c.axis === node.axis) || nested(c)));
  expect(nested(layout.root)).toBe(false);
}

function move(layout: Layout, item: DockItem, target: DockTarget) {
  const moved = dock(layout, item, target, arrange(layout, W, H));
  if (!moved) throw new Error("Nothing moved");
  return { ...moved, now: arrange(moved.layout, W, H) };
}

describe("presets", () => {
  it.each(PRESETS)("$name fills the window with every tool in one pane", ({ layout }) => {
    expectSound(layout);
    expectTiled(layout);
    expect(mendLayout(JSON.parse(JSON.stringify(layout)))).toEqual(layout);
  });

  it("have shapes of their own", () => {
    // Focus is Classic with its panes hidden.
    const shapes = PRESETS.filter((p) => p.id !== "focus").map((p) => shapeOf(p.layout));
    expect(new Set(shapes).size).toBe(shapes.length);
  });
});

describe("arrange", () => {
  it("gives the thread the room the others leave", () => {
    const now = arrange(preset("classic"), W, H);
    expect(box(now, "tools").width).toBe(480);
    expect(box(now, THREAD)).toEqual({ x: 256, y: 0, width: W - 256 - 480, height: H });
  });

  it("gives it to the pane in the middle instead, when one is", () => {
    const now = arrange(preset("middle"), W, H);
    expect(box(now, THREAD).width).toBe(440);
    expect(box(now, "tools").width).toBe(W - 256 - 440);
  });

  it("never resizes a pane when the sidebar is toggled", () => {
    const layout = preset("classic");
    const wide = { ...layout, root: resize(layout.root, [1], 2000) };
    const shut = { ...wide, sidebar: { ...wide.sidebar, open: false } };
    expect(box(arrange(shut, W, H), "tools").width).toBe(box(arrange(wide, W, H), "tools").width);
    expect(box(arrange(wide, W, H), THREAD).width).toBe(THREAD_MIN.row);
  });

  it("floats the panes over the thread when they can't sit side by side", () => {
    const now = arrange(preset("classic"), 800, 700);
    expect(now.compact).toBe(true);
    expect(now.panes.tools?.floating).toBe(true);
    expect(box(now, THREAD).width).toBe(800 - 256);
    expect(box(now, "tools").width).toBeLessThan(800 - 256);
  });

  it("leaves no room to a hidden pane, and its content its size", () => {
    const now = arrange(
      setOpen(preset("classic"), () => false),
      W,
      H,
    );
    expect(box(now, "tools").width).toBe(0);
    expect(now.panes.tools?.content.width).toBe(480);
    expect(box(now, THREAD).width).toBe(W - 256);
  });

  it("covers everything but the sidebar with an expanded pane", () => {
    const now = arrange(preset("stacked"), W, H, "terminal");
    expect(box(now, "terminal")).toEqual({ x: 256, y: 0, width: W - 256, height: H });
    expect(now.splitters.filter((s) => s.open).map((s) => s.key)).toEqual([SIDEBAR]);
  });

  it("keeps the same edges, in the same order, whatever is open", () => {
    for (const { layout } of PRESETS) {
      const keys = arrange(layout, W, H).splitters.map((s) => s.key);
      const shut = setOpen(layout, () => false);
      const bare = { ...shut, sidebar: { ...shut.sidebar, open: false } };
      const now = arrange(bare, W, H).splitters;
      expect(now.map((s) => s.key).sort()).toEqual([...keys].sort());
      expect(now.every((s) => !s.open)).toBe(true);
    }
  });

  it("leaves a shut edge where its pane folded", () => {
    const shut = setOpen(preset("classic"), () => false);
    const now = arrange({ ...shut, sidebar: { ...shut.sidebar, open: false } }, W, H);
    const at = Object.fromEntries(now.splitters.map((s) => [s.key, s.box.x]));
    expect(at[SIDEBAR]).toBe(0);
    expect(at["1"]).toBe(box(now, "tools").x);
    expect(at["1"]).toBe(W);
  });

  it("sizes one pane per splitter, within what the filling pane can give", () => {
    const layout = preset("editor");
    const now = arrange(layout, W, H);
    for (const splitter of now.splitters) {
      if (splitter.target === SIDEBAR) continue;
      const root = resize(layout.root, splitter.target, splitter.max);
      const after = arrange({ ...layout, root }, W, H);
      const same = after.splitters.find((s) => s.key === splitter.key);
      expect(same?.value).toBe(splitter.max);
      expect(box(after, "tools").width).toBeGreaterThanOrEqual(TOOLS_MIN.row);
    }
  });
});

describe("dock", () => {
  it("moves one tool below the thread", () => {
    const { layout, now, pane } = move(
      preset("classic"),
      { tool: "terminal" },
      { pane: THREAD, side: "bottom" },
    );
    expectSound(layout);
    expect(paneOf(layout, "terminal")?.id).toBe(pane);
    expect(box(now, pane).y).toBe(box(now, THREAD).height);
    expect(box(now, pane).width).toBe(box(now, THREAD).width);
    expect(box(now, "tools").width).toBe(480);
  });

  it("docks across the whole window at an outer edge", () => {
    const { now, pane } = move(preset("classic"), { tool: "terminal" }, { edge: "bottom" });
    expect(box(now, pane).width).toBe(W - 256);
  });

  it("puts a pane in the middle, and the thread where the pane came from", () => {
    const { layout, now } = move(
      preset("classic"),
      { pane: "tools" },
      { pane: THREAD, side: "center" },
    );
    expect(shapeOf(layout)).toBe(shapeOf(preset("middle")));
    expect(box(now, THREAD).x).toBeGreaterThan(box(now, "tools").x);
    const back = move(layout, { pane: "tools" }, { edge: "right" });
    expect(shapeOf(back.layout)).toBe(shapeOf(preset("classic")));
  });

  it("joins another pane's tabs, and closes up the room it left", () => {
    const { layout, now } = move(
      preset("stacked"),
      { tool: "terminal" },
      { pane: "tools", side: "center" },
    );
    expect(shapeOf(layout)).toBe(shapeOf(preset("classic")));
    expect(box(now, "tools").height).toBe(H);
  });

  it("does nothing on a pane itself", () => {
    const layout = preset("stacked");
    const now = arrange(layout, W, H);
    const target: DockTarget = { pane: "terminal", side: "left" };
    expect(dock(layout, { tool: "terminal" }, target, now)).toBeNull();
    expect(dock(layout, { pane: "terminal" }, target, now)).toBeNull();
  });

  it("keeps every layout sound, wherever anything goes", () => {
    const sides: (Side | "center")[] = ["left", "right", "top", "bottom", "center"];
    for (const { layout } of PRESETS) {
      const ids = leaves(layout.root).map((leaf) => leaf.id);
      const items: DockItem[] = [
        ...TOOLS.map((tool) => ({ tool })),
        ...ids.map((pane) => ({ pane })),
      ];
      const targets: DockTarget[] = [
        ...sides.flatMap((side) => (side === "center" ? [] : [{ edge: side }])),
        ...ids.flatMap((pane) => sides.map((side) => ({ pane, side }))),
      ];
      const now = arrange(layout, W, H);
      for (const item of items) {
        for (const target of targets) {
          const moved = dock(layout, item, target, now);
          if (!moved) continue;
          expectSound(moved.layout);
          const after = arrange(moved.layout, W, H);
          if (!after.compact) expectTiled(moved.layout);
          expect(after.panes[moved.pane]?.open).toBe(true);
        }
      }
    }
  });
});

describe("dropTarget", () => {
  const layout = preset("classic");
  const now = arrange(layout, W, H);
  const at = (x: number, y: number, item: DockItem = { tool: "terminal" }) =>
    dropTarget(layout, item, now, x, y);

  it("tells edges, sides and the middle apart", () => {
    expect(at(700, H - 5)).toEqual({ edge: "bottom" });
    expect(at(700, H - 100)).toEqual({ pane: THREAD, side: "bottom" });
    expect(at(300, 500)).toEqual({ pane: THREAD, side: "left" });
    expect(at(700, 500)).toEqual({ pane: THREAD, side: "center" });
  });

  it("splits the pane a tool is in, but can't join it again", () => {
    expect(at(1360, 800)).toEqual({ pane: "tools", side: "bottom" });
    expect(at(1360, 500)).toBeNull();
  });

  it("ignores the sidebar, and a pane over itself", () => {
    expect(at(100, 500)).toBeNull();
    expect(at(1360, 800, { pane: "tools" })).toBeNull();
  });
});

describe("mendLayout", () => {
  it("adds tools it doesn't have yet to the first pane", () => {
    const old = setOpen(preset("classic"), () => true);
    const [pane] = toolPanes(old);
    if (!pane) throw new Error("No pane");
    pane.tools = ["changes"];
    const mended = mendLayout(old);
    expect(mended && toolPanes(mended)[0]?.tools).toHaveLength(TOOLS.length);
  });

  it("refuses what isn't a layout", () => {
    const { root, ...rest } = preset("classic");
    expect(mendLayout(null)).toBeNull();
    expect(mendLayout({ ...rest, root: { id: THREAD, size: 1 } })).toBeNull();
    expect(
      mendLayout({ ...rest, root: { axis: "row", size: 0, children: [root, root] } }),
    ).toBeNull();
  });
});
