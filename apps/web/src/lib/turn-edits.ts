import type { TranscriptItem } from "@nok/client-runtime";
import { type EditedFile, editedFiles } from "./tool-summary";

/** What each finished turn changed, keyed by the index of the turn's last item. */
export function editsByTurn(items: TranscriptItem[], running: boolean): Map<number, EditedFile[]> {
  const turns = new Map<number, EditedFile[]>();
  let files = new Map<string, EditedFile>();
  const finish = (index: number) => {
    if (files.size > 0) turns.set(index, [...files.values()]);
    files = new Map();
  };
  items.forEach((item, index) => {
    if (item.kind === "user") finish(index - 1);
    if (item.kind !== "tools") return;
    for (const call of item.calls) {
      // An edit tool's input shows its lines; for a command, the daemon reports what changed.
      const edited =
        call.name === "Bash" ? (call.edits ?? []) : editedFiles(call.name, call.input, call.result);
      for (const file of edited) {
        files.set(file.path, add(files.get(file.path), file));
      }
    }
  });
  if (!running) finish(items.length - 1);
  return turns;
}

/** Counts add up over a turn; once one edit's are unknown, so is the file's total. */
function add(before: EditedFile | undefined, now: EditedFile): EditedFile {
  if (!before) return now;
  if (!before.counts || !now.counts) return { ...now, counts: null };
  return {
    path: now.path,
    counts: {
      additions: before.counts.additions + now.counts.additions,
      deletions: before.counts.deletions + now.counts.deletions,
    },
  };
}
