import type { ActionSummary, ToolKind } from "./tool-summary";

interface Wording {
  kind: ToolKind;
  /** To do, and done. */
  verbs: [string, string];
  target: (input: Record<string, unknown>) => string;
}

const str = (value: unknown) => (typeof value === "string" ? value : "");
const page = (url: unknown) =>
  str(url)
    .replace(/^https?:\/\//, "")
    .replace(/\/$/, "");

/** How Nok's own tools read in a thread. */
const TOOLS: Record<string, Wording> = {
  nok_search: {
    kind: "search",
    verbs: ["Search for", "Searched for"],
    target: (i) => str(i.query) || str(i.pattern) || "code",
  },
  nok_repo_map: { kind: "read", verbs: ["Look over", "Looked over"], target: () => "the repo" },
  nok_terminals: { kind: "read", verbs: ["List", "Listed"], target: () => "the terminals" },
  nok_terminal_read: {
    kind: "read",
    verbs: ["Read", "Read"],
    target: () => "the terminal",
  },
  nok_terminal_run: {
    kind: "run",
    verbs: ["Run", "Ran"],
    target: (i) => str(i.command) || "a command",
  },
  nok_terminal_write: {
    kind: "run",
    verbs: ["Type", "Typed"],
    target: (i) => str(i.text) || str(i.key) || "enter",
  },
  nok_dev_servers: { kind: "read", verbs: ["List", "Listed"], target: () => "running servers" },
  nok_browser_open: {
    kind: "web",
    verbs: ["Open", "Opened"],
    target: (i) => page(i.url) || "a page",
  },
  nok_browser_read: { kind: "web", verbs: ["Read", "Read"], target: () => "the page" },
  nok_browser_tabs: { kind: "web", verbs: ["List", "Listed"], target: () => "the browser tabs" },
  nok_browser_switch_tab: { kind: "web", verbs: ["Switch", "Switched"], target: () => "tabs" },
  nok_browser_close_tab: { kind: "web", verbs: ["Close", "Closed"], target: () => "a tab" },
  nok_browser_click: { kind: "web", verbs: ["Click", "Clicked"], target: () => "on the page" },
  nok_browser_type: {
    kind: "web",
    verbs: ["Fill in", "Filled in"],
    target: (i) => `“${str(i.text)}”`,
  },
  nok_browser_press: { kind: "web", verbs: ["Press", "Pressed"], target: (i) => str(i.key) },
  nok_browser_hover: { kind: "web", verbs: ["Point", "Pointed"], target: () => "at the page" },
  nok_browser_scroll: { kind: "web", verbs: ["Scroll", "Scrolled"], target: () => "the page" },
  nok_browser_drag: { kind: "web", verbs: ["Drag", "Dragged"], target: () => "on the page" },
  nok_browser_wait: {
    kind: "web",
    verbs: ["Wait for", "Waited for"],
    target: (i) => `“${str(i.text)}”`,
  },
  nok_browser_upload: {
    kind: "web",
    verbs: ["Upload", "Uploaded"],
    target: (i) => (Array.isArray(i.paths) ? i.paths.map(str).join(", ") : "a file"),
  },
  nok_browser_console: { kind: "web", verbs: ["Read", "Read"], target: () => "the console" },
  nok_browser_requests: {
    kind: "web",
    verbs: ["Look at", "Looked at"],
    target: (i) => (i.request ? "a network request" : "the network requests"),
  },
  nok_browser_screen_size: {
    kind: "web",
    verbs: ["Try", "Tried"],
    target: (i) => [str(i.screen), str(i.theme)].filter(Boolean).join(", ") || "another screen",
  },
  nok_browser_screenshot: {
    kind: "web",
    verbs: ["Take", "Took"],
    target: () => "a screenshot",
  },
};

/** Agents call them `mcp__nok__…`; Nok's own requests use the bare name. */
export const nokToolName = (name: string) => name.replace(/^mcp__nok__/, "");

export function describeNokTool(
  name: string,
  input: unknown,
): (ActionSummary & { done: string }) | null {
  const tool = TOOLS[nokToolName(name)];
  if (!tool) return null;
  const [verb, done] = tool.verbs;
  const target = tool.target((input ?? {}) as Record<string, unknown>);
  return { kind: tool.kind, verb, done, target, preview: null };
}
