import { describe, expect, it } from "vitest";
import {
  activeIn,
  addTerminal,
  closeTab,
  DEFAULT_TABS,
  keepFile,
  movedPage,
  openBrowser,
  openFile,
  openTab,
  remember,
  replaceTerminal,
  syncTerminals,
  type Tab,
  type TabSet,
  tabId,
} from "./workbench-tabs";

const ids = (set: { tabs: Parameters<typeof tabId>[0][] }) => set.tabs.map(tabId);
const file = (path: string, line?: number) => ({ repo: "shop-api", path, line });

describe("files", () => {
  it("reuses the preview tab until it's kept", () => {
    let set = openFile(openFile(DEFAULT_TABS, file("a.ts")), file("b.ts"));
    expect(ids(set)).toEqual(["changes", "files", "file:shop-api/b.ts"]);
    set = openFile(keepFile(set, "file:shop-api/b.ts"), file("c.ts"));
    expect(ids(set).slice(2)).toEqual(["file:shop-api/b.ts", "file:shop-api/c.ts"]);
    expect(set.active).toBe("file:shop-api/c.ts");
  });

  it("goes to an open file at the new line, and keeps it if it was kept", () => {
    const kept = keepFile(openFile(DEFAULT_TABS, file("a.ts")), "file:shop-api/a.ts");
    const set = openFile(kept, file("a.ts", 12));
    expect(set.tabs).toHaveLength(3);
    expect(set.tabs[2]).toMatchObject({ line: 12, preview: false });
  });
});

describe("closeTab", () => {
  it("moves to the neighbour when the active tab closes", () => {
    const set = openTab(openFile(DEFAULT_TABS, file("a.ts")), { kind: "files" });
    expect(closeTab(set, "files").active).toBe("file:shop-api/a.ts");
    expect(closeTab(openFile(set, file("a.ts")), "file:shop-api/a.ts").active).toBe("files");
  });

  it("leaves the active tab alone when another closes, and none when all are closed", () => {
    expect(closeTab(DEFAULT_TABS, "files").active).toBe("changes");
    expect(closeTab(closeTab(DEFAULT_TABS, "files"), "changes")).toEqual({
      tabs: [],
      active: null,
    });
  });
});

describe("terminals", () => {
  it("numbers shells past the highest one open", () => {
    const two = addTerminal(addTerminal(DEFAULT_TABS, "x", false), "y", false);
    const set = addTerminal(closeTab(two, "terminal:x"), "z", false);
    expect(set.tabs.slice(2)).toMatchObject([{ number: 2 }, { number: 3 }]);
  });

  it("joins what's running, drops jobs that are gone and keeps shells to restart", () => {
    const before = addTerminal(addTerminal(DEFAULT_TABS, "shell", false), "job", true);
    const set = syncTerminals(before, [{ terminalId: "new", job: true }]);
    expect(ids(set).slice(2)).toEqual(["terminal:shell", "terminal:new"]);
    expect(set.active).toBe("changes");
  });

  it("restarts a shell in its own tab", () => {
    const set = openTab(addTerminal(DEFAULT_TABS, "old", false), {
      kind: "terminal",
      terminalId: "old",
      number: 1,
      job: false,
    });
    expect(replaceTerminal(set, "old", "new")).toMatchObject({ active: "terminal:new" });
  });
});

describe("the Browser tab", () => {
  it("is one per thread, and remembers its page", () => {
    const opened = openBrowser(DEFAULT_TABS, "http://localhost:3000/");
    const moved = movedPage(opened, "http://localhost:3000/cart", "Cart");
    const again = openBrowser(moved, null);
    expect(again.tabs.filter((t) => t.kind === "browser")).toEqual([
      { kind: "browser", url: "http://localhost:3000/cart", title: "Cart" },
    ]);
    expect(again.active).toBe("browser");
  });

  it("can open behind the tab on screen", () => {
    expect(openBrowser(DEFAULT_TABS, "http://localhost:3000/", true).active).toBe("changes");
  });
});

describe("tabs over several panes", () => {
  const panes: Tab["kind"][][] = [["changes", "files"], ["terminal"]];
  const together = (kind: Tab["kind"]) => panes.find((p) => p.includes(kind)) ?? [];
  const change = (before: TabSet, after: TabSet) => remember(before, after);
  const withTerminal = change(DEFAULT_TABS, {
    ...addTerminal(DEFAULT_TABS, "t1", false),
    active: "terminal:t1",
  });

  it("shows each pane's latest tab", () => {
    expect(activeIn(withTerminal, ["terminal"])?.kind).toBe("terminal");
    expect(activeIn(withTerminal, ["changes", "files"])?.kind).toBe("changes");
    expect(activeIn(withTerminal, ["browser"])).toBeUndefined();
  });

  it("leaves the other pane's tab alone when a pane's last one closes", () => {
    const files = change(withTerminal, { ...withTerminal, active: "files" });
    const back = change(files, { ...files, active: "terminal:t1" });
    const closed = change(back, closeTab(back, "terminal:t1", together));
    expect(closed.active).toBe("files");
    expect(activeIn(closed, ["terminal"])).toBeUndefined();
  });
});
