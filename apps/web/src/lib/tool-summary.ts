export type ToolKind = "read" | "edit" | "run" | "search" | "web" | "agent" | "plan" | "other";

export interface ToolSummary {
  kind: ToolKind;
  /** e.g. "Read src/auth/session.ts" */
  label: string;
  /** Short mono note on the right: "88 lines", "denied", "failed". */
  meta: string;
  tone: "default" | "denied" | "failed" | "pending";
}

interface Result {
  output: string;
  isError: boolean;
  denied: boolean;
  stopped?: boolean;
}

const str = (input: unknown, key: string): string | undefined => {
  if (input && typeof input === "object" && key in input) {
    const value = (input as Record<string, unknown>)[key];
    return typeof value === "string" ? value : undefined;
  }
  return undefined;
};

/** The thread's repos, for showing paths: the first is the working folder. */
export type RepoScope = readonly { name: string; path: string }[];

/** The repo a path is in, if any. */
export function repoOf(path: string, repos: RepoScope = []) {
  return repos.find((r) => path.startsWith(`${r.path}/`));
}

/**
 * Shows paths relative to their repo, prefixed with the repo's name when the space has several.
 * Anything outside the repos stays absolute.
 */
export function relativePath(path: string, repos: RepoScope = []): string {
  const repo = repoOf(path, repos);
  if (!repo) return path;
  const rel = path.slice(repo.path.length + 1);
  return repos.length > 1 ? `${repo.name}/${rel}` : rel;
}

const lineCount = (text: string) => text.split("\n").filter((l) => l.trim()).length;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const clip = (text: string, max = 80) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

/** One flat row per tool call, in the design's voice: "Read …", "Ran …", "Edited …". */
export function summarizeTool(
  name: string,
  input: unknown,
  result: Result | undefined,
  repos?: RepoScope,
): ToolSummary {
  const path = relativePath(str(input, "file_path") ?? str(input, "path") ?? "", repos);
  let kind: ToolKind = "other";
  let label = name;
  let meta = "";

  switch (name) {
    case "Read":
      kind = "read";
      label = `Read ${path}`;
      if (result && !result.isError) meta = plural(lineCount(result.output), "line");
      break;
    case "Edit":
    case "MultiEdit":
    case "Write":
    case "NotebookEdit":
      kind = "edit";
      label = `${name === "Write" ? "Wrote" : "Edited"} ${path}`;
      break;
    case "Bash":
      kind = "run";
      label = `Ran ${clip(str(input, "command") ?? "a command")}`;
      if (result && !result.isError && result.output.trim())
        meta = plural(lineCount(result.output), "line");
      break;
    case "Grep":
      kind = "search";
      label = `Searched for ${clip(str(input, "pattern") ?? "", 60)}`;
      if (result && !result.isError) meta = plural(lineCount(result.output), "hit");
      break;
    case "Glob":
      kind = "search";
      label = `Listed ${str(input, "pattern") ?? "files"}`;
      if (result && !result.isError) meta = plural(lineCount(result.output), "file");
      break;
    case "WebFetch":
      kind = "web";
      label = `Fetched ${clip(str(input, "url") ?? "a page", 60)}`;
      break;
    case "WebSearch":
      kind = "web";
      label = `Searched the web for ${clip(str(input, "query") ?? "", 50)}`;
      break;
    case "Task":
    case "Agent":
      kind = "agent";
      label = `Ran a subagent: ${clip(str(input, "description") ?? "task", 60)}`;
      break;
    case "TodoWrite":
      kind = "plan";
      label = "Updated the plan";
      break;
  }

  // Not run (pending, denied or stopped): say what it would do, not what it did.
  const action = describeAction(name, input, repos);
  const request =
    name === "Read" || action.kind === "other" ? label : `${action.verb} ${clip(action.target)}`;
  if (!result) return { kind, label: request, meta: "", tone: "pending" };
  if (result.stopped) return { kind, label: request, meta: "stopped", tone: "default" };
  if (result.denied) return { kind, label: request, meta: "denied", tone: "denied" };
  if (result.isError) return { kind, label, meta: "failed", tone: "failed" };
  return { kind, label, meta, tone: "default" };
}

export interface ActionSummary {
  kind: ToolKind;
  /** What the agent wants to do, as a request: "Edit", "Run", "Write". */
  verb: string;
  /** The target, shown as code: a path, a command, a URL. */
  target: string;
  /** A preview of the change, line by line: [sign, text] where sign is "+", "-" or " ". */
  preview: [string, string][] | null;
}

const PREVIEW_LINES = 40;

function previewLines(sign: string, value: string): [string, string][] {
  return value.split("\n").map((line): [string, string] => [sign, line]);
}

function capped(lines: [string, string][]): [string, string][] {
  if (lines.length <= PREVIEW_LINES) return lines;
  return [...lines.slice(0, PREVIEW_LINES), [" ", `… ${lines.length - PREVIEW_LINES} more lines`]];
}

/** An action waiting for approval, phrased as the request it is. */
export function describeAction(name: string, input: unknown, repos?: RepoScope): ActionSummary {
  const path = relativePath(str(input, "file_path") ?? str(input, "notebook_path") ?? "", repos);
  switch (name) {
    case "Bash": {
      const command = str(input, "command") ?? "";
      const description = str(input, "description");
      return {
        kind: "run",
        verb: "Run",
        target: command,
        preview: description ? [[" ", description]] : null,
      };
    }
    case "Edit":
    case "MultiEdit": {
      const before = str(input, "old_string");
      const after = str(input, "new_string");
      const preview =
        before !== undefined && after !== undefined
          ? capped([...previewLines("-", before), ...previewLines("+", after)])
          : null;
      return { kind: "edit", verb: "Edit", target: path, preview };
    }
    case "Write": {
      const content = str(input, "content");
      return {
        kind: "edit",
        verb: "Write",
        target: path,
        preview: content ? capped(previewLines("+", content.replace(/\n$/, ""))) : null,
      };
    }
    case "NotebookEdit":
      return { kind: "edit", verb: "Edit", target: path, preview: null };
    case "WebFetch":
      return { kind: "web", verb: "Fetch", target: str(input, "url") ?? "", preview: null };
    case "WebSearch":
      return {
        kind: "web",
        verb: "Search the web for",
        target: str(input, "query") ?? "",
        preview: null,
      };
    default:
      return { kind: "other", verb: "Use", target: name, preview: null };
  }
}
