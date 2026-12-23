import { isAbsolute, resolve } from "node:path";
import type { AcpProfile, MappedTool } from "./profile.ts";
import type { ToolCall, ToolContent } from "./schema.ts";

type Diff = Extract<ToolContent, { newText: string }>;

export const isDiff = (part: ToolContent): part is Diff =>
  part.type === "diff" && typeof (part as Partial<Diff>).newText === "string";

export const diffsOf = (call: ToolCall): Diff[] => (call.content ?? []).filter(isDiff);

const CONTEXT = 3;

/** The lines that differ, with a little around them: agents may send the whole file twice. */
export function changedPart(before: string, after: string): { before: string; after: string } {
  const a = before.split("\n");
  const b = after.split("\n");
  const shortest = Math.min(a.length, b.length);
  let start = 0;
  while (start < shortest && a[start] === b[start]) start++;
  let end = 0;
  while (end < shortest - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  const from = Math.max(0, start - CONTEXT);
  const keep = Math.max(0, end - CONTEXT);
  return {
    before: a.slice(from, a.length - keep).join("\n"),
    after: b.slice(from, b.length - keep).join("\n"),
  };
}

const field = (input: unknown, key: string): string | undefined => {
  const value = (input as Record<string, unknown> | null | undefined)?.[key];
  return typeof value === "string" ? value : undefined;
};

export function mapTool(call: ToolCall, profile: AcpProfile, cwd: string): MappedTool {
  const absolute = (path: string) => (isAbsolute(path) ? path : resolve(cwd, path));
  const [diff] = diffsOf(call);
  if (diff) {
    const file_path = absolute(diff.path);
    if (typeof diff.oldText !== "string")
      return { name: "Write", input: { file_path, content: diff.newText } };
    const { before, after } = changedPart(diff.oldText, diff.newText);
    return { name: "Edit", input: { file_path, old_string: before, new_string: after } };
  }
  const own = profile.mapTool?.(call);
  if (own) return own;

  const title = call.title || call.name || "Tool";
  const path = call.locations?.[0]?.path;
  if (call.kind === "edit" && path) return { name: "Edit", input: { file_path: absolute(path) } };
  if (call.kind === "read" && path) return { name: "Read", input: { file_path: absolute(path) } };
  const command = field(call.rawInput, "command");
  if (call.kind === "execute" && command) return { name: "Bash", input: { command, cwd } };
  // Not "Bash": always-allow rules match on the command, and a title may leave part of it out.
  return { name: title, input: (call.rawInput ?? {}) as Record<string, unknown> };
}

export function outputOf(call: ToolCall, profile: AcpProfile): string {
  const written = diffsOf(call);
  if (written.length > 0) {
    return written.map((d) => (typeof d.oldText === "string" ? "Edited." : "Created.")).join("\n");
  }
  const text = (call.content ?? [])
    .map((part) => {
      const block = "content" in part ? (part.content as { type?: string; text?: string }) : {};
      return block.type === "image" ? "[image]" : (block.text ?? "");
    })
    .filter(Boolean)
    .join("\n");
  const raw = typeof call.rawOutput === "string" ? call.rawOutput : "";
  const output = text || raw;
  return profile.cleanOutput?.(output) ?? output;
}

export function exitCodeOf(call: ToolCall): number | null {
  const code = (call.rawOutput as { exit_code?: unknown } | null | undefined)?.exit_code;
  return typeof code === "number" ? code : null;
}
