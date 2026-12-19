import { describe, expect, it } from "vitest";
import { describeAction, summarizeTool } from "./tool-summary";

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
    expect(s).toMatchObject({ label: "Edit README.md", meta: "denied", tone: "denied" });
  });

  it("phrases a call that hasn't run yet as what it will do", () => {
    expect(summarizeTool("Bash", { command: "pnpm test" }, undefined)).toMatchObject({
      label: "Run pnpm test",
      tone: "pending",
    });
    expect(summarizeTool("Edit", { file_path: "/r/a.ts" }, undefined, "/r")).toMatchObject({
      label: "Edit a.ts",
    });
  });

  it("falls back to the tool name for unknown tools", () => {
    expect(summarizeTool("mcp__nok__nok_search", {}, ok("x"))).toMatchObject({
      label: "mcp__nok__nok_search",
    });
  });
});

describe("describeAction", () => {
  it("phrases a command as a request", () => {
    expect(describeAction("Bash", { command: "pnpm build", description: "Build the app" })).toEqual(
      {
        kind: "run",
        verb: "Run",
        target: "pnpm build",
        preview: [[" ", "Build the app"]],
      },
    );
  });

  it("previews an edit as removed and added lines, relative to the repo", () => {
    const a = describeAction(
      "Edit",
      { file_path: "/r/README.md", old_string: "# Demo app", new_string: "# Hello Nok" },
      "/r",
    );
    expect(a).toEqual({
      kind: "edit",
      verb: "Edit",
      target: "README.md",
      preview: [
        ["-", "# Demo app"],
        ["+", "# Hello Nok"],
      ],
    });
  });

  it("previews a new file and caps long content", () => {
    const content = Array.from({ length: 50 }, (_, i) => `line ${i}`).join("\n");
    const a = describeAction("Write", { file_path: "/r/notes.txt", content }, "/r");
    expect(a.preview).toHaveLength(41);
    expect(a.preview?.at(-1)).toEqual([" ", "… 10 more lines"]);
  });

  it("falls back to the tool name", () => {
    expect(describeAction("mcp__x__y", {})).toMatchObject({ verb: "Use", target: "mcp__x__y" });
  });
});
