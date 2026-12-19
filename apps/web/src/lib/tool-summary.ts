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
}

const str = (input: unknown, key: string): string | undefined => {
  if (input && typeof input === "object" && key in input) {
    const value = (input as Record<string, unknown>)[key];
    return typeof value === "string" ? value : undefined;
  }
  return undefined;
};

/** Shows paths relative to the repo; anything outside stays absolute. */
export function relativePath(path: string, repoPath: string | undefined): string {
  if (repoPath && path.startsWith(`${repoPath}/`)) return path.slice(repoPath.length + 1);
  return path;
}

const lineCount = (text: string) => text.split("\n").filter((l) => l.trim()).length;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const clip = (text: string, max = 80) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

/** One flat row per tool call, in the design's voice: "Read …", "Ran …", "Edited …". */
export function summarizeTool(
  name: string,
  input: unknown,
  result: Result | undefined,
  repoPath?: string,
): ToolSummary {
  const path = relativePath(str(input, "file_path") ?? str(input, "path") ?? "", repoPath);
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

  if (!result) return { kind, label, meta: "", tone: "pending" };
  if (result.denied) return { kind, label, meta: "denied", tone: "denied" };
  if (result.isError) return { kind, label, meta: "failed", tone: "failed" };
  return { kind, label, meta, tone: "default" };
}
