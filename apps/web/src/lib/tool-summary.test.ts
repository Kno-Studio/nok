import { describe, expect, it } from "vitest";
import { describeAction, editedFiles, relativePath, summarizeTool } from "./tool-summary";

const R = [{ name: "r", path: "/r" }];

const ok = (output: string) => ({ output, isError: false, denied: false });

describe("summarizeTool", () => {
  it("reads a file relative to the repo, with a line count", () => {
    expect(summarizeTool("Read", { file_path: "/r/src/a.ts" }, ok("1\tx\n2\ty\n"), R)).toEqual({
      kind: "read",
      verb: "Read",
      target: "src/a.ts",
      counts: null,
      meta: "2 lines",
      tone: "default",
    });
  });

  it("marks a denied edit", () => {
    const s = summarizeTool(
      "Edit",
      { file_path: "/r/README.md" },
      { output: "no", isError: true, denied: true },
      R,
    );
    expect(s).toMatchObject({ verb: "Edit", target: "README.md", meta: "denied", tone: "denied" });
  });

  it("phrases a call that hasn't run yet as what it will do", () => {
    expect(summarizeTool("Bash", { command: "pnpm test" }, undefined)).toMatchObject({
      verb: "Run",
      target: "pnpm test",
      tone: "pending",
    });
    expect(summarizeTool("Edit", { file_path: "/r/a.ts" }, undefined, R)).toMatchObject({
      verb: "Edit",
      target: "a.ts",
    });
  });

  it("falls back to the tool name for unknown tools", () => {
    expect(summarizeTool("mcp__other__lookup", {}, ok("x"))).toMatchObject({
      target: "mcp__other__lookup",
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
        description: "Build the app",
        preview: null,
      },
    );
  });

  it("previews an edit as removed and added lines, relative to the repo", () => {
    const a = describeAction(
      "Edit",
      { file_path: "/r/README.md", old_string: "# Demo app", new_string: "# Hello Nok" },
      R,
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
    const a = describeAction("Write", { file_path: "/r/notes.txt", content }, R);
    expect(a.preview).toHaveLength(41);
    expect(a.preview?.at(-1)).toEqual([" ", "… 10 more lines"]);
  });

  it("falls back to the tool name", () => {
    expect(describeAction("mcp__x__y", {})).toMatchObject({ verb: "Use", target: "mcp__x__y" });
  });
});

describe("relativePath", () => {
  it("prefixes the repo name when the space has several repos", () => {
    const repos = [
      { name: "api", path: "/dev/api" },
      { name: "web", path: "/dev/web" },
    ];
    expect(relativePath("/dev/web/src/a.ts", repos)).toBe("web/src/a.ts");
    expect(relativePath("/dev/web/src/a.ts", [repos[1] as (typeof repos)[number]])).toBe(
      "src/a.ts",
    );
    expect(relativePath("/etc/hosts", repos)).toBe("/etc/hosts");
  });
});

describe("Codex file changes", () => {
  const input = {
    file_path: "/r/README.md",
    changes: [
      { path: "/r/README.md", kind: "update", diff: "@@ -1 +1 @@\n-# Demo\n+# Hello\n" },
      { path: "/r/CHANGELOG.md", kind: "add", diff: "+# Changes\n" },
    ],
  };
  const repos = [{ name: "r", path: "/r" }];

  it("labels an applied patch as an edit", () => {
    const done = { output: "", isError: false, denied: false };
    expect(summarizeTool("ApplyPatch", input, done, repos)).toMatchObject({
      kind: "edit",
      verb: "Edited",
      target: "README.md and 1 more file",
      counts: { additions: 2, deletions: 1 },
    });
  });

  it("previews the diff when asking", () => {
    expect(describeAction("ApplyPatch", input, repos).preview).toEqual([
      ["-", "# Demo"],
      ["+", "# Hello"],
      ["+", "# Changes"],
    ]);
  });
});

describe("line counts", () => {
  const edit = { file_path: "/r/a.ts", old_string: "a\nb", new_string: "a\nc\nd" };

  it("counts what an edit added and removed, not the lines it kept", () => {
    expect(summarizeTool("Edit", edit, ok("done"), R).counts).toEqual({
      additions: 2,
      deletions: 1,
    });
  });

  it("counts a new file, but not an overwritten one or a replace-all", () => {
    const write = { file_path: "/r/a.ts", content: "x\ny\n" };
    expect(summarizeTool("Write", write, ok("File created successfully"), R).counts).toEqual({
      additions: 2,
      deletions: 0,
    });
    expect(summarizeTool("Write", write, ok("The file has been updated"), R)).toMatchObject({
      counts: null,
      meta: "2 lines",
    });
    expect(summarizeTool("Edit", { ...edit, replace_all: true }, ok("done"), R).counts).toBeNull();
  });

  it("lists files only once a call has changed them", () => {
    expect(editedFiles("Edit", edit, ok("done"))).toEqual([
      { path: "/r/a.ts", counts: { additions: 2, deletions: 1 } },
    ]);
    expect(editedFiles("Edit", edit, undefined)).toEqual([]);
    expect(editedFiles("Edit", edit, { output: "", isError: true, denied: true })).toEqual([]);
    expect(editedFiles("Read", edit, ok("x"))).toEqual([]);
  });
});

describe("Nok's own tools", () => {
  it("reads as an action, whichever agent called it", () => {
    const input = { url: "http://localhost:3000/" };
    expect(summarizeTool("mcp__nok__nok_browser_open", input, ok("…"), R)).toMatchObject({
      kind: "web",
      verb: "Opened",
      target: "localhost:3000",
    });
    expect(describeAction("nok_browser_open", input)).toMatchObject({
      verb: "Open",
      target: "localhost:3000",
    });
    expect(
      summarizeTool("mcp__nok__nok_terminal_write", { key: "ctrl-c" }, undefined),
    ).toMatchObject({ kind: "run", verb: "Type", target: "ctrl-c" });
    expect(
      summarizeTool("mcp__nok__nok_terminal_run", { command: "pnpm dev" }, undefined),
    ).toMatchObject({ kind: "run", verb: "Run", target: "pnpm dev" });
  });
});
