import type { TranscriptItem } from "@nok/client-runtime";
import { describe, expect, it } from "vitest";
import { editsByTurn } from "./turn-edits";

const user = (id: string): TranscriptItem => ({ kind: "user", id, text: id, images: [] });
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

  it("waits for a running turn to finish", () => {
    expect([...editsByTurn(items, true).keys()]).toEqual([2]);
  });
});
