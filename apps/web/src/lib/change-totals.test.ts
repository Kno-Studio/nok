import type { ChangedFile } from "@nok/contracts";
import { describe, expect, it } from "vitest";
import { changeTotals } from "./change-totals";

const file = (path: string, additions: number | null, deletions: number | null) =>
  ({
    path,
    status: "modified" as const,
    additions,
    deletions,
    patch: "",
    byThread: true,
  }) satisfies ChangedFile;

describe("changeTotals", () => {
  it("adds up every repo and counts binary files without lines", () => {
    const repos = [
      {
        name: "shop-api",
        branch: "main",
        files: [file("a.ts", 3, 1), file("logo.png", null, null)],
      },
      { name: "shop-web", branch: null, files: [file("b.ts", 4, 0)] },
    ];
    expect(changeTotals(repos)).toEqual({ files: 3, additions: 7, deletions: 1 });
  });
});
