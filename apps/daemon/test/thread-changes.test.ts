import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { AgentEvent, ThreadPush, UnsequencedPush } from "@nok/contracts";
import { describe, expect, it, vi } from "vitest";
import type { RunTurn } from "../src/adapters/types.ts";
import { createThreadManager } from "../src/orchestrator/threads.ts";
import { gitRepo, sh, tempDir } from "./helpers/git-repo.ts";

/** A turn that edits `file` in the first repo through an "edit tool". */
const editing = (file: string, content: string): RunTurn =>
  async function* ({ repos }): AsyncGenerator<AgentEvent> {
    const path = join(repos[0]?.path as string, file);
    yield { type: "tool_call", toolCallId: "t1", name: "Edit", input: {}, parentToolUseId: null };
    writeFileSync(path, content);
    yield { type: "tool_result", toolCallId: "t1", output: "ok", isError: false, denied: false };
    yield { type: "file_edit", toolCallId: "t1", path };
    yield { type: "done", reason: "completed" };
  };

function setup(runTurn: RunTurn, repo: string) {
  const published: UnsequencedPush[] = [];
  let n = 0;
  const options = {
    runTurn,
    publish: (msg: UnsequencedPush) => published.push(msg),
    reposFor: () => [{ name: "api", path: repo }],
    worktreesDir: tempDir(),
    newId: () => `id${++n}`,
  };
  const threads = createThreadManager(options);
  const settled = () =>
    new Promise<void>((resolve) => {
      const check = () =>
        published.some((m) => m.kind === "thread_status" && m.status === "idle")
          ? resolve()
          : setTimeout(check, 2);
      check();
    });
  const last = <K extends UnsequencedPush["kind"]>(kind: K) =>
    published.filter((m) => m.kind === kind).at(-1) as Extract<UnsequencedPush, { kind: K }>;
  return { threads, published, settled, last, options };
}

describe("local mode", () => {
  it("edits the user's checkout and marks only the thread's files", async () => {
    const repo = gitRepo({ "a.ts": "1\n", "mine.ts": "1\n" });
    writeFileSync(join(repo, "mine.ts"), "mine\n");
    const { threads, settled, last } = setup(editing("a.ts", "2\n"), repo);
    const id = threads.start("fix a", "sp_1");
    await settled();

    expect(last("thread_workspace")).toMatchObject({
      mode: "local",
      repos: [{ name: "api", path: repo, repoPath: repo, branch: "main" }],
    });
    const files = last("thread_changes").repos[0]?.files ?? [];
    expect(files.map((f) => [f.path, f.byThread])).toEqual([
      ["a.ts", true],
      ["mine.ts", false],
    ]);

    const commits = await threads.commit(id, "fix: a");
    expect(commits).toEqual([{ repo: "api", sha: sh(repo, "rev-parse", "--short", "HEAD") }]);
    expect(sh(repo, "show", "--name-only", "--format=", "HEAD")).toBe("a.ts");
    expect(sh(repo, "status", "--porcelain")).toBe("M mine.ts");
    expect(last("thread_committed")).toMatchObject({ commits });
  });

  it("counts files a shell command changed, but not ones the user edits meanwhile", async () => {
    const repo = gitRepo({ "a.ts": "1\n", "mine.ts": "1\n", "late.ts": "1\n" });
    writeFileSync(join(repo, "mine.ts"), "mine\n");
    const input = { command: "sed -i '' s/1/2/ a.ts" };
    const command: RunTurn = async function* ({ requestApproval }) {
      yield { type: "tool_call", toolCallId: "c1", name: "Bash", input, parentToolUseId: null };
      await requestApproval?.({ toolName: "Bash", input, toolCallId: "c1" });
      writeFileSync(join(repo, "a.ts"), "2\n");
      writeFileSync(join(repo, "new.ts"), "new\n");
      yield { type: "tool_result", toolCallId: "c1", output: "", isError: false, denied: false };
      yield { type: "done", reason: "completed" };
    };
    const { threads, published, settled, last } = setup(command, repo);
    const id = threads.start("fix a", "sp_1");
    await vi.waitFor(() => expect(last("approval_requested")).toBeDefined());
    writeFileSync(join(repo, "late.ts"), "mine too\n");
    threads.approve(id, last("approval_requested").approval.id, "allow");
    await settled();

    const files = last("thread_changes").repos[0]?.files ?? [];
    expect(files.map((f) => [f.path, f.byThread])).toEqual([
      ["a.ts", true],
      ["late.ts", false],
      ["mine.ts", false],
      ["new.ts", true],
    ]);
    // Saved as events, so it still holds after a restart.
    const edits = published.flatMap((p) =>
      p.kind === "event" && p.event.type === "file_edit" ? [p.event.path] : [],
    );
    expect(edits.sort()).toEqual([join(repo, "a.ts"), join(repo, "new.ts")]);
  });

  it("refuses to commit when the thread changed nothing, and has no discard", async () => {
    const repo = gitRepo({ "a.ts": "1\n" });
    writeFileSync(join(repo, "a.ts"), "mine\n");
    const quiet: RunTurn = async function* () {
      yield { type: "done", reason: "completed" };
    };
    const { threads, settled } = setup(quiet, repo);
    const id = threads.start("look around", "sp_1");
    await settled();
    await expect(threads.commit(id, "x")).rejects.toThrow("hasn’t changed any files");
    await expect(threads.discard(id)).rejects.toThrow("Only worktree threads");
  });
});

describe("worktree mode", () => {
  it("works in a worktree on a nok/ branch and leaves the checkout alone", async () => {
    const repo = gitRepo({ "a.ts": "1\n" });
    const { threads, settled, last } = setup(editing("a.ts", "2\n"), repo);
    const id = threads.start("Fix login", "sp_1", "worktree");
    await settled();

    const [where] = last("thread_workspace").repos;
    expect(where?.branch).toBe("nok/fix-login-id1");
    expect(where?.path).not.toBe(repo);
    expect(sh(repo, "status", "--porcelain")).toBe("");
    expect(last("thread_changes").repos[0]?.files).toMatchObject([
      { path: "a.ts", byThread: true },
    ]);

    await threads.commit(id, "fix: login");
    expect(sh(repo, "log", "-1", "--format=%s", "nok/fix-login-id1")).toBe("fix: login");
    expect(sh(repo, "log", "-1", "--format=%s", "main")).toBe("init");
  });

  it("discard resets the worktree", async () => {
    const repo = gitRepo({ "a.ts": "1\n" });
    const { threads, settled, last } = setup(editing("a.ts", "2\n"), repo);
    const id = threads.start("try", "sp_1", "worktree");
    await settled();
    await threads.discard(id);
    expect(last("thread_changes").repos[0]?.files).toEqual([]);
  });

  it("keeps using the same worktree after a daemon restart", async () => {
    const repo = gitRepo({ "a.ts": "1\n" });
    const first = setup(editing("a.ts", "2\n"), repo);
    const id = first.threads.start("Fix login", "sp_1", "worktree");
    await first.settled();
    const history = first.published.map((p, i) => ({ ...p, seq: i + 1 }) as ThreadPush);

    const second = setup(editing("b.ts", "b\n"), repo);
    const threads = createThreadManager({
      ...second.options,
      worktreesDir: first.options.worktreesDir,
    });
    threads.restore(history);
    threads.send(id, "more");
    await second.settled();
    expect(second.published.some((p) => p.kind === "thread_workspace")).toBe(false);
    const files = second.last("thread_changes").repos[0]?.files ?? [];
    expect(files.map((f) => f.path)).toEqual(["a.ts", "b.ts"]);
  });
});
