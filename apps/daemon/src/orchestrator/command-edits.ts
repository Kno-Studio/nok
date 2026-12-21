import { dirtyFiles } from "../git/dirty.ts";
import { COMMAND_TOOL } from "./permissions.ts";

/**
 * Finds the files a turn's shell commands change. Agents report the edits they make with their
 * edit tools, but `sed -i` or a code generator leaves only a changed checkout behind.
 */
export function createCommandEdits(repoPaths: string[]) {
  const running = new Set<string>();
  let before = new Map<string, string>();

  const read = async () => {
    const maps = await Promise.all(
      repoPaths.map((path) => dirtyFiles(path).catch(() => new Map<string, string>())),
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
    /** The files changed since the last check, when the finished tool was a command. */
    async toolFinished(toolCallId: string): Promise<string[]> {
      if (!running.delete(toolCallId)) return [];
      const after = await read();
      const changed = [...after].filter(([path, stamp]) => before.get(path) !== stamp);
      before = after;
      return changed.map(([path]) => path);
    },
  };
}

export type CommandEdits = ReturnType<typeof createCommandEdits>;
