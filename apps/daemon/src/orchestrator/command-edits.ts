import type { LineCount } from "@nok/contracts";
import { committedText, countLines, type DirtyFile, dirtyFiles } from "../git/dirty.ts";
import { COMMAND_TOOL } from "../permissions/session.ts";

export interface CommandEdit {
  path: string;
  counts: LineCount | null;
}

/**
 * Finds the files a turn's shell commands change. Agents report the edits they make with their
 * edit tools, but `sed -i` or a code generator leaves only a changed checkout behind.
 */
export function createCommandEdits(repoPaths: string[]) {
  const running = new Set<string>();
  let before = new Map<string, DirtyFile>();

  const read = async () => {
    const maps = await Promise.all(
      repoPaths.map((path) => dirtyFiles(path, before).catch(() => new Map<string, DirtyFile>())),
    );
    return new Map(maps.flatMap((m) => [...m]));
  };

  return {
    /** Call at the turn's start. */
    async begin() {
      before = await read();
    },
    toolStarted(toolCallId: string, name: string) {
      if (name === COMMAND_TOOL) running.add(toolCallId);
    },
    /** Call before letting a command run, so edits the user made until then stay theirs. */
    async allowed(toolCallId: string | null) {
      // Another command may have changed files already; those must still count as its own.
      if ([...running].every((id) => id === toolCallId)) before = await read();
    },
    /** Call when an edit tool changed a file, so the next command isn't credited with it. */
    async edited(path: string) {
      const now = await read();
      if (running.size === 0) before = now;
      else {
        const file = now.get(path);
        if (file) before.set(path, file);
      }
    },
    /** The files changed since the last check, when the finished tool was a command. */
    async toolFinished(toolCallId: string): Promise<CommandEdit[]> {
      if (!running.delete(toolCallId)) return [];
      const last = before;
      const after = await read();
      before = after;
      const changed = await Promise.all(
        [...after]
          .filter(([path, file]) => last.get(path)?.stamp !== file.stamp)
          .map(async ([path, file]) => {
            const was = last.get(path);
            const text = was ? was.text : await committedText(file.repoPath, path);
            return { path, before: text, after: file.text };
          }),
      );
      const known = changed.filter(
        (c): c is { path: string; before: string; after: string } =>
          c.before !== null && c.after !== null,
      );
      const counts = await countLines(known).catch(() => []);
      const byPath = new Map(known.map((c, i) => [c.path, counts[i] ?? null]));
      return changed.map(({ path }) => ({ path, counts: byPath.get(path) ?? null }));
    },
  };
}

export type CommandEdits = ReturnType<typeof createCommandEdits>;
