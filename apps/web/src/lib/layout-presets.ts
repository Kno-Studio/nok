import {
  type Axis,
  type Layout,
  type PaneNode,
  type Split,
  THREAD,
  type Tool,
  type ToolPane,
} from "./layout";

export interface LayoutPreset {
  id: string;
  name: string;
  layout: Layout;
}

const REVIEW: Tool[] = ["changes", "files", "file", "commits", "pulls"];
const thread = (size = 440): PaneNode => ({ id: THREAD, size });
const pane = (id: string, size: number, tools: Tool[], open = true): ToolPane => ({
  id,
  tools,
  open,
  size,
});
const split = (axis: Axis, size: number, ...children: PaneNode[]): Split => ({
  axis,
  size,
  children,
});
const row = (...children: PaneNode[]) => split("row", 0, ...children);
const layout = (root: PaneNode, fill: string = THREAD, sidebarOpen = true): Layout => ({
  sidebar: { side: "left", open: sidebarOpen, size: 256 },
  fill,
  root,
});

const classic = layout(row(thread(), pane("tools", 480, [...REVIEW, "terminal", "browser"])));

export const PRESETS: [LayoutPreset, ...LayoutPreset[]] = [
  { id: "classic", name: "Classic", layout: classic },
  {
    id: "middle",
    name: "Work in the middle",
    layout: layout(row(pane("tools", 640, [...REVIEW, "terminal", "browser"]), thread()), "tools"),
  },
  {
    id: "terminal-below",
    name: "Terminal below chat",
    layout: layout(
      row(
        split("column", 640, thread(), pane("terminal", 260, ["terminal"])),
        pane("tools", 480, [...REVIEW, "browser"]),
      ),
    ),
  },
  {
    id: "terminal-wide",
    name: "Wide terminal",
    layout: layout(
      split(
        "column",
        0,
        split("row", 540, thread(), pane("tools", 480, [...REVIEW, "browser"])),
        pane("terminal", 260, ["terminal"]),
      ),
    ),
  },
  {
    id: "stacked",
    name: "Stacked",
    layout: layout(
      row(
        thread(),
        split(
          "column",
          480,
          pane("tools", 480, [...REVIEW, "browser"]),
          pane("terminal", 300, ["terminal"]),
        ),
      ),
    ),
  },
  {
    id: "editor",
    name: "Editor",
    layout: layout(
      row(
        pane("files", 280, ["files"]),
        split(
          "column",
          560,
          pane("tools", 520, ["changes", "file", "commits", "pulls", "browser"]),
          pane("terminal", 240, ["terminal"]),
        ),
        thread(400),
      ),
      "tools",
    ),
  },
  {
    id: "preview",
    name: "Live preview",
    layout: layout(
      row(
        thread(400),
        split(
          "column",
          640,
          pane("browser", 560, ["browser"]),
          pane("tools", 260, [...REVIEW, "terminal"]),
        ),
      ),
      "browser",
    ),
  },
  {
    id: "focus",
    name: "Focus",
    layout: layout(
      row(thread(), pane("tools", 480, [...REVIEW, "terminal", "browser"], false)),
      THREAD,
      false,
    ),
  },
];
