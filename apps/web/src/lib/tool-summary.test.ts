import { describe, expect, it } from "vitest";
import { summarizeTool } from "./tool-summary";

const ok = (output: string) => ({ output, isError: false, denied: false });

describe("summarizeTool", () => {
  it("reads a file relative to the repo, with a line count", () => {
    expect(summarizeTool("Read", { file_path: "/r/src/a.ts" }, ok("1\tx\n2\ty\n"), "/r")).toEqual({
      kind: "read",
      label: "Read src/a.ts",
      meta: "2 lines",
      tone: "default",
    });
  });

  it("marks a denied edit", () => {
    const s = summarizeTool(
      "Edit",
      { file_path: "/r/README.md" },
      { output: "no", isError: true, denied: true },
      "/r",
    );
    expect(s).toMatchObject({ label: "Edited README.md", meta: "denied", tone: "denied" });
  });

  it("shows a running command as pending until it has a result", () => {
    expect(summarizeTool("Bash", { command: "pnpm test" }, undefined)).toMatchObject({
      label: "Ran pnpm test",
      tone: "pending",
    });
  });

  it("falls back to the tool name for unknown tools", () => {
    expect(summarizeTool("mcp__nok__nok_search", {}, ok("x"))).toMatchObject({
      label: "mcp__nok__nok_search",
    });
  });
});
