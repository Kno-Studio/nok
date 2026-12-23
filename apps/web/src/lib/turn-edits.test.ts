import type { TranscriptItem } from "@nok/client-runtime";
import { describe, expect, it } from "vitest";
import { editsByTurn } from "./turn-edits";

const user = (id: string): TranscriptItem => ({ kind: "user", id, text: id, images: [], at: null });
const edit = (id: string, path: string, after: string): TranscriptItem => ({
  kind: "tools",
  id,
  calls: [
    {
      id,
      name: "Edit",
      input: { file_path: path, old_string: "a", new_string: after },
      parentToolUseId: null,
      result: { output: "done", isError: false, denied: false },
    },
  ],
});

describe("editsByTurn", () => {
  const items = [
    user("1"),
    edit("e1", "/r/a", "b"),
    edit("e2", "/r/a", "b\nc"),
    user("2"),
    edit("e3", "/r/b", "b"),
  ];

  it("adds up a file's edits at the end of its turn", () => {
    const turns = editsByTurn(items, false);
    expect(turns.get(2)).toEqual([{ path: "/r/a", counts: { additions: 3, deletions: 2 } }]);
    expect(turns.get(4)).toHaveLength(1);
  });

  it("includes files a command changed, even one that failed", () => {
    const counts = { additions: 2, deletions: 0 };
    const command: TranscriptItem = {
      kind: "tools",
      id: "c1",
      calls: [
        {
          id: "c1",
          name: "Bash",
          input: { command: "printf x >> /r/a" },
          parentToolUseId: null,
          result: { output: "", isError: true, denied: false },
          edits: [
            { path: "/r/a", counts },
            { path: "/r/logo.png", counts: null },
          ],
        },
      ],
    };
    expect(editsByTurn([user("1"), edit("e1", "/r/a", "b"), command], false).get(2)).toEqual([
      { path: "/r/a", counts: { additions: 3, deletions: 1 } },
      { path: "/r/logo.png", counts: null },
    ]);
  });

  it("waits for a running turn to finish", () => {
    expect([...editsByTurn(items, true).keys()]).toEqual([2]);
  });
});
