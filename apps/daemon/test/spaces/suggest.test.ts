import { mkdirSync, mkdtempSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { suggestRepos } from "../../src/spaces/suggest.ts";

function session(projects: string, folder: string, cwd: string, ageSeconds: number) {
  const dir = join(projects, folder);
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${folder}.jsonl`);
  writeFileSync(
    file,
    `${JSON.stringify({ type: "custom-title", customTitle: "x" })}\n${JSON.stringify({ type: "user", cwd, message: { content: "secret prompt" } })}\n`,
  );
  const t = Date.now() / 1000 - ageSeconds;
  utimesSync(file, t, t);
  utimesSync(dir, t, t);
}

describe("suggestRepos", () => {
  it("lists repos from recent sessions, newest first, skipping temp and non-repos", async () => {
    const projects = mkdtempSync(join(tmpdir(), "nok-projects-"));
    session(projects, "old", "/dev/old", 300);
    session(projects, "new", "/dev/new", 10);
    session(projects, "dupe", "/dev/new/src", 20);
    session(projects, "plain", "/dev/plain", 15);
    session(projects, "gone", "/dev/gone", 30);
    session(projects, "temp", "/private/var/folders/x/T/fixture", 5);
    const repos = await suggestRepos({
      projectsDir: projects,
      inspect: async (path) => {
        if (path === "/dev/gone") throw new Error("not a repo");
        const top = path.replace(/\/src$/, "");
        return {
          path: top,
          name: top.split("/").pop() ?? top,
          branch: "main",
          git: top !== "/dev/plain",
        };
      },
    });
    expect(repos.map((r) => r.path)).toEqual(["/dev/new", "/dev/old"]);
  });

  it("returns nothing when Claude Code has no sessions", async () => {
    expect(await suggestRepos({ projectsDir: "/definitely/not/here" })).toEqual([]);
  });
});
