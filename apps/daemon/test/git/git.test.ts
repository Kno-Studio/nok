import { existsSync, lstatSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { readChanges } from "../../src/git/changes.ts";
import { commitAll, commitPaths, discardChanges } from "../../src/git/commit.ts";
import { addWorktree, branchName } from "../../src/git/worktree.ts";
import { gitRepo, sh, tempDir } from "../helpers/git-repo.ts";

const all = () => true;

describe("readChanges", () => {
  it("lists modified, added, deleted and untracked files with counts and patches", async () => {
    const repo = gitRepo({ "a.ts": "one\ntwo\n", "b.ts": "gone\n", "c.ts": "same\n" });
    writeFileSync(join(repo, "a.ts"), "one\n2\nthree\n");
    rmSync(join(repo, "b.ts"));
    writeFileSync(join(repo, "new.ts"), "x\ny\n");
    const files = await readChanges(repo, (p) => p === "a.ts");
    expect(files.map((f) => [f.path, f.status, f.additions, f.deletions, f.byThread])).toEqual([
      ["a.ts", "modified", 2, 1, true],
      ["b.ts", "deleted", 0, 1, false],
      ["new.ts", "added", 2, 0, false],
    ]);
    expect(files[0]?.patch).toContain("+three");
    expect(files[2]?.patch).toContain("@@ -0,0 +1,2 @@\n+x\n+y");
  });

  it("is empty for a clean checkout", async () => {
    expect(await readChanges(gitRepo({ "a.ts": "1\n" }), all)).toEqual([]);
  });
});

describe("commits", () => {
  it("commitPaths commits only the given files and leaves the user's changes", async () => {
    const repo = gitRepo({ "a.ts": "1\n", "mine.ts": "1\n" });
    writeFileSync(join(repo, "a.ts"), "2\n");
    writeFileSync(join(repo, "mine.ts"), "mine\n");
    const sha = await commitPaths(repo, "fix: a", ["a.ts"]);
    expect(sh(repo, "rev-parse", "--short", "HEAD")).toBe(sha);
    expect(sh(repo, "show", "--name-only", "--format=", "HEAD")).toBe("a.ts");
    expect(sh(repo, "status", "--porcelain")).toBe("M mine.ts");
    expect(sh(repo, "log", "-1", "--format=%B")).toBe("fix: a");
  });

  it("commitAll commits new and deleted files too", async () => {
    const repo = gitRepo({ "a.ts": "1\n" });
    rmSync(join(repo, "a.ts"));
    writeFileSync(join(repo, "b.ts"), "b\n");
    await commitAll(repo, "swap");
    expect(sh(repo, "status", "--porcelain")).toBe("");
  });
});

describe("worktrees", () => {
  it("names branches from the thread title", () => {
    expect(branchName("Fix the Safari login redirect!", "a1b2")).toBe(
      "nok/fix-the-safari-login-redirect-a1b2",
    );
    expect(branchName("???", "a1b2")).toBe("nok/thread-a1b2");
  });

  it("adds a worktree on a new branch, links node_modules and copies .env files", async () => {
    const repo = gitRepo({ "a.ts": "1\n", ".gitignore": "node_modules\n.env\n" });
    mkdirSync(join(repo, "node_modules"));
    writeFileSync(join(repo, ".env"), "KEY=1\n");
    const dir = join(tempDir(), "repo");
    await addWorktree(repo, dir, "nok/test-1");
    expect(sh(dir, "branch", "--show-current")).toBe("nok/test-1");
    expect(lstatSync(join(dir, "node_modules")).isSymbolicLink()).toBe(true);
    expect(readFileSync(join(dir, ".env"), "utf8")).toBe("KEY=1\n");
    expect(sh(repo, "branch", "--show-current")).toBe("main");
  });

  it("discardChanges resets the worktree but keeps its setup", async () => {
    const repo = gitRepo({ "a.ts": "1\n", ".gitignore": "node_modules\n.env\n" });
    writeFileSync(join(repo, ".env"), "KEY=1\n");
    const dir = join(tempDir(), "repo");
    await addWorktree(repo, dir, "nok/test-2");
    writeFileSync(join(dir, "a.ts"), "2\n");
    writeFileSync(join(dir, "junk.ts"), "x\n");
    await discardChanges(dir);
    expect(readFileSync(join(dir, "a.ts"), "utf8")).toBe("1\n");
    expect(existsSync(join(dir, "junk.ts"))).toBe(false);
    expect(existsSync(join(dir, ".env"))).toBe(true);
  });

  it("refuses a repo with no commits", async () => {
    const empty = join(tempDir(), "empty");
    mkdirSync(empty);
    sh(empty, "init", "-q");
    await expect(addWorktree(empty, join(tempDir(), "x"), "nok/x")).rejects.toThrow(
      "has no commits yet",
    );
  });
});
