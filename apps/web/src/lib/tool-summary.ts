import type { LineCount } from "@nok/contracts";
import { countLines, type DiffLine, lineDiff } from "./line-diff";
import { describeNokTool } from "./nok-tools";

export type ToolKind = "read" | "edit" | "run" | "search" | "web" | "agent" | "plan" | "other";

export interface ToolSummary {
  kind: ToolKind;
  verb: string;
  /** What it acted on: a path, a command, a search. */
  target: string;
  /** Lines an edit added and removed, when that's known. */
  counts: LineCount | null;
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

export type RepoScope = readonly { name: string; path: string }[];

export function repoOf(path: string, repos: RepoScope = []) {
  return repos.find((r) => path.startsWith(`${r.path}/`));
}

export function relativePath(path: string, repos: RepoScope = []): string {
  const repo = repoOf(path, repos);
  if (!repo) return path;
  const rel = path.slice(repo.path.length + 1);
  return repos.length > 1 ? `${repo.name}/${rel}` : rel;
}

const lineCount = (text: string) => text.split("\n").filter((l) => l.trim()).length;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const clip = (text: string, max = 80) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

export function summarizeTool(
  name: string,
  input: unknown,
  result: Result | undefined,
  repos?: RepoScope,
): ToolSummary {
  const path = relativePath(str(input, "file_path") ?? str(input, "path") ?? "", repos);
  const ran = result && !result.isError ? result.output : null;
  let kind: ToolKind = "other";
  let verb = "";
  let target = name;
  let meta = "";
  let counts: LineCount | null = null;

  switch (name) {
    case "Read":
      kind = "read";
      [verb, target] = ["Read", path];
      if (ran !== null) meta = plural(lineCount(ran), "line");
      break;
    case "Edit":
    case "MultiEdit":
    case "Write":
    case "NotebookEdit":
    case "ApplyPatch":
      kind = "edit";
      verb = name === "Write" ? "Wrote" : "Edited";
      target = describeAction(name, input, repos).target;
      if (ran !== null) {
        counts = editCounts(name, input, ran);
        if (name === "Write" && !counts)
          meta = plural(lineCount(str(input, "content") ?? ""), "line");
      }
      break;
    case "Bash":
      kind = "run";
      [verb, target] = ["Ran", clip(str(input, "command") ?? "a command")];
      if (ran?.trim()) meta = plural(lineCount(ran), "line");
      break;
    case "Grep":
      kind = "search";
      [verb, target] = ["Searched for", clip(str(input, "pattern") ?? "", 60)];
      if (ran !== null) meta = plural(lineCount(ran), "hit");
      break;
    case "Glob":
      kind = "search";
      [verb, target] = ["Listed", str(input, "pattern") ?? "files"];
      if (ran !== null) meta = plural(lineCount(ran), "file");
      break;
    case "WebFetch":
      kind = "web";
      [verb, target] = ["Fetched", clip(str(input, "url") ?? "a page", 60)];
      break;
    case "WebSearch":
      kind = "web";
      [verb, target] = ["Searched the web for", clip(str(input, "query") ?? "", 50)];
      break;
    case "Task":
    case "Agent":
      kind = "agent";
      [verb, target] = ["Ran a subagent:", clip(str(input, "description") ?? "task", 60)];
      break;
    case "TodoWrite":
      kind = "plan";
      [verb, target] = ["Updated", "the plan"];
      break;
    default: {
      const own = describeNokTool(name, input);
      if (own) [kind, verb, target] = [own.kind, own.done, clip(own.target)];
    }
  }

  const done = { kind, verb, target, counts, meta };
  // Not run (pending, denied or stopped): say what it would do, not what it did.
  const action = describeAction(name, input, repos);
  const request =
    name === "Read" || action.kind === "other"
      ? { ...done, meta: "" }
      : { kind, verb: action.verb, target: clip(action.target), counts: null, meta: "" };
  if (!result) return { ...request, tone: "pending" };
  if (result.stopped) return { ...request, meta: "stopped", tone: "default" };
  if (result.denied) return { ...request, meta: "denied", tone: "denied" };
  if (result.isError) return { ...done, meta: "failed", tone: "failed" };
  return { ...done, tone: "default" };
}

/** Codex file changes: `{ file_path, changes: [{ path, kind, diff }] }`. */
function patchChanges(input: unknown): { path: string; diff: string }[] {
  const changes = (input as { changes?: unknown } | null)?.changes;
  if (!Array.isArray(changes)) return [];
  return changes.map((c) => ({ path: str(c, "path") ?? "", diff: str(c, "diff") ?? "" }));
}

/** One patch's lines, without its hunk headers. */
const patchLines = (diff: string): DiffLine[] =>
  diff
    .split("\n")
    .filter((l) => l && !l.startsWith("@@") && !l.startsWith("\\"))
    .map((l) => [l[0] === "+" || l[0] === "-" ? l[0] : " ", l.slice(1)]);

/** Every line an edit would remove, add or keep; null when its input doesn't say. */
export function editLines(name: string, input: unknown): DiffLine[] | null {
  if (name === "Write") {
    const content = str(input, "content");
    return content ? lineDiff("", content.replace(/\n$/, "")) : null;
  }
  if (name === "ApplyPatch") {
    const lines = patchChanges(input).flatMap((c) => patchLines(c.diff));
    return lines.length > 0 ? lines : null;
  }
  const many = (input as { edits?: unknown } | null)?.edits;
  const edits = name === "MultiEdit" && Array.isArray(many) ? many : [input];
  const lines = edits.flatMap((edit) => {
    const before = str(edit, "old_string");
    const after = str(edit, "new_string");
    return before === undefined || after === undefined ? [] : lineDiff(before, after);
  });
  return lines.length > 0 ? lines : null;
}

const replacesAll = (input: unknown) => {
  const { replace_all, edits } = (input ?? {}) as { replace_all?: unknown; edits?: unknown };
  return replace_all === true || (Array.isArray(edits) && edits.some((e) => e?.replace_all));
};

/** Null when it can't be known: a file that was overwritten, or a replace-all. */
function editCounts(name: string, input: unknown, output: string): LineCount | null {
  if (replacesAll(input) || (name === "Write" && !/created/i.test(output))) return null;
  const lines = editLines(name, input);
  return lines && countLines(lines);
}

export interface EditedFile {
  path: string;
  counts: LineCount | null;
}

/** The files a finished call changed, by absolute path. */
export function editedFiles(
  name: string,
  input: unknown,
  result: Result | undefined,
): EditedFile[] {
  if (!result || result.isError || result.denied || result.stopped) return [];
  if (name === "ApplyPatch") {
    return patchChanges(input).map((c) => ({
      path: c.path,
      counts: countLines(patchLines(c.diff)),
    }));
  }
  if (!["Edit", "MultiEdit", "Write", "NotebookEdit"].includes(name)) return [];
  const path = str(input, "file_path") ?? str(input, "notebook_path");
  return path ? [{ path, counts: editCounts(name, input, result.output) }] : [];
}

export interface ActionSummary {
  kind: ToolKind;
  verb: string;
  target: string;
  /** What the agent says the command is for. */
  description?: string;
  preview: DiffLine[] | null;
}

const PREVIEW_LINES = 40;

export function capped(lines: DiffLine[] | null, max = PREVIEW_LINES): DiffLine[] | null {
  if (!lines || lines.length <= max) return lines;
  return [...lines.slice(0, max), [" ", `… ${lines.length - max} more lines`]];
}

export function describeAction(name: string, input: unknown, repos?: RepoScope): ActionSummary {
  const path = relativePath(str(input, "file_path") ?? str(input, "notebook_path") ?? "", repos);
  switch (name) {
    case "Bash":
      return {
        kind: "run",
        verb: "Run",
        target: str(input, "command") ?? "",
        description: str(input, "description"),
        preview: null,
      };
    case "Edit":
    case "MultiEdit":
    case "Write":
    case "NotebookEdit":
    case "ApplyPatch": {
      const others = patchChanges(input).length - 1;
      return {
        kind: "edit",
        verb: name === "Write" ? "Write" : "Edit",
        target: others > 0 ? `${path} and ${plural(others, "more file")}` : path,
        preview: capped(editLines(name, input)),
      };
    }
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
      return (
        describeNokTool(name, input) ?? { kind: "other", verb: "Use", target: name, preview: null }
      );
  }
}
