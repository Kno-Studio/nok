import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { listCommits, parseRefs, readCommit } from "../../src/git/log.ts";
import { gitRepo, sh, tempDir } from "../helpers/git-repo.ts";

const near = { all: false, limit: 50 };

/** `main` with a merged branch, and an unmerged `feat/other`. */
function history() {
  const repo = gitRepo({ "a.ts": "1\n" });
  const commit = (path: string, ...message: string[]) => {
    writeFileSync(join(repo, path), `${path}\n`);
    sh(repo, "add", "-A");
    sh(repo, "commit", "-q", ...message.flatMap((m) => ["-m", m]));
  };
  sh(repo, "switch", "-q", "-c", "feat/cart");
  commit("cart.ts", "feat: cart", "Holds the items.");
  sh(repo, "switch", "-q", "main");
  sh(repo, "merge", "-q", "--no-ff", "-m", "Merge feat/cart", "feat/cart");
  sh(repo, "tag", "v1");
  sh(repo, "switch", "-q", "-c", "feat/other", "HEAD~1");
  commit("other.ts", "feat: other");
  sh(repo, "switch", "-q", "main");
  return repo;
}

describe("listCommits", () => {
  it("lists the branch with its merges, labels and what's checked out", async () => {
    const { commits, more } = await listCommits(history(), near);
    expect(more).toBe(false);
    expect(commits.map((c) => [c.subject, c.parents.length, c.head])).toEqual([
      ["Merge feat/cart", 2, true],
      ["feat: cart", 1, false],
      ["init", 0, false],
    ]);
    expect(commits[0]?.refs).toEqual([
      { kind: "branch", name: "main" },
      { kind: "tag", name: "v1" },
    ]);
    expect(commits[0]?.parents).toEqual([commits[2]?.sha, commits[1]?.sha]);
    expect(commits[0]).toMatchObject({ author: "Test" });
    expect(Math.abs((commits[0]?.at ?? 0) - Date.now())).toBeLessThan(60_000);
  });

  it("adds the other branches when asked for all", async () => {
    const { commits } = await listCommits(history(), { ...near, all: true });
    expect(commits.map((c) => c.subject)).toContain("feat: other");
  });

  it("shows how far the remote's main branch and the upstream are", async () => {
    const origin = history();
    const clone = join(tempDir(), "clone");
    sh(origin, "clone", "-q", origin, clone);
    sh(clone, "switch", "-q", "feat/other");
    const { commits } = await listCommits(clone, near);
    const labels = commits.flatMap((c) => c.refs.map((r) => r.name));
    expect(labels).toEqual(
      expect.arrayContaining(["feat/other", "origin/feat/other", "origin/main"]),
    );
    expect(labels).not.toContain("origin/HEAD");
  });

  it("says when there are more", async () => {
    const { commits, more } = await listCommits(history(), { all: false, limit: 2 });
    expect([commits.length, more]).toEqual([2, true]);
  });

  it("is empty before the first commit", async () => {
    const repo = tempDir();
    sh(repo, "init", "-q");
    expect(await listCommits(repo, near)).toEqual({ commits: [], more: false });
  });
});

describe("readCommit", () => {
  it("gives the rest of the message and the files, for a merge against its first parent", async () => {
    const repo = history();
    const files = [{ path: "cart.ts", additions: 1, deletions: 0 }];
    expect(await readCommit(repo, sh(repo, "rev-parse", "feat/cart"))).toEqual({
      body: "Holds the items.",
      files,
    });
    expect(await readCommit(repo, sh(repo, "rev-parse", "main"))).toEqual({ body: "", files });
  });
});

describe("parseRefs", () => {
  it("knows a checkout that is on no branch", () => {
    expect(parseRefs("HEAD, refs/remotes/origin/HEAD, refs/remotes/origin/main")).toEqual({
      head: true,
      refs: [{ kind: "remote", name: "origin/main" }],
    });
  });
});
