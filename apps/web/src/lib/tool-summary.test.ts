import { describe, expect, it } from "vitest";
import { describeAction, relativePath, summarizeTool } from "./tool-summary";

const R = [{ name: "r", path: "/r" }];

const ok = (output: string) => ({ output, isError: false, denied: false });

describe("summarizeTool", () => {
  it("reads a file relative to the repo, with a line count", () => {
    expect(summarizeTool("Read", { file_path: "/r/src/a.ts" }, ok("1\tx\n2\ty\n"), R)).toEqual({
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
      R,
    );
    expect(s).toMatchObject({ label: "Edit README.md", meta: "denied", tone: "denied" });
  });

  it("phrases a call that hasn't run yet as what it will do", () => {
    expect(summarizeTool("Bash", { command: "pnpm test" }, undefined)).toMatchObject({
      label: "Run pnpm test",
      tone: "pending",
    });
    expect(summarizeTool("Edit", { file_path: "/r/a.ts" }, undefined, R)).toMatchObject({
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
      label: "Edited README.md and 1 more file",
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
