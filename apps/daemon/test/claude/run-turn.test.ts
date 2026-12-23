import { describe, expect, it } from "vitest";
import { claudeCopy } from "../../src/adapters/claude/copy.ts";
import { createClaudeAdapter } from "../../src/adapters/claude/run-turn.ts";
import { fakeSpawn } from "../helpers/fake-process.ts";
import { claudeFixture, collect } from "../helpers/fixtures.ts";

const REPOS = [{ name: "repo", path: "/repo" }];

describe("Claude adapter", () => {
  it("streams a recorded turn split into small chunks", async () => {
    const spawn = fakeSpawn({
      stdout: claudeFixture("read-search-denied-edit.jsonl"),
      chunkSize: 37,
    });
    const run = createClaudeAdapter({ spawn });
    const events = await collect(run({ repos: REPOS, prompt: "fix the readme" }));

    expect(events[0]?.type).toBe("session_started");
    expect(events.at(-1)).toEqual({
      type: "done",
      reason: "completed",
      checkpoint: expect.any(String),
    });
    expect(spawn.calls[0]?.stdin).toContain('"content":"fix the readme"');
    expect(spawn.calls[0]?.cwd).toBe("/repo");
    expect(spawn.calls[0]?.command).toBe("claude");
  });

  it("passes --resume for a follow-up", async () => {
    const spawn = fakeSpawn({ stdout: claudeFixture("resume-followup.jsonl") });
    const run = createClaudeAdapter({ spawn });
    await collect(run({ repos: REPOS, prompt: "and?", resumeSessionId: "sess-1" }));
    expect(spawn.calls[0]?.args.slice(-2)).toEqual(["--resume", "sess-1"]);
  });

  it("shows the whole turn when Claude first reports on a job that was stopped", async () => {
    const spawn = fakeSpawn({ stdout: claudeFixture("resume-after-stopped-job.jsonl") });
    const run = createClaudeAdapter({ spawn });
    const events = await collect(run({ repos: REPOS, prompt: "go", resumeSessionId: "s" }));
    const kinds = events.map((e) => e.type).filter((t) => t !== "usage" && t !== "session_started");
    expect(kinds).toEqual(["tool_call", "tool_result", "message", "done"]);
    expect(events.at(-1)).toMatchObject({ reason: "completed", checkpoint: expect.any(String) });
  });

  it("isn't done when it stops after only that report", async () => {
    const [stopped, init, report] = claudeFixture("resume-after-stopped-job.jsonl").split("\n");
    const stdout = [stopped, init, report, init, ""].join("\n");
    const run = createClaudeAdapter({ spawn: fakeSpawn({ stdout, exitCode: 1 }) });
    const events = await collect(run({ repos: REPOS, prompt: "go" }));
    expect(events.at(-1)).toEqual({ type: "done", reason: "failed" });
  });

  it("passes the turn's model, and no --model for default", async () => {
    const spawn = fakeSpawn({ stdout: claudeFixture("resume-followup.jsonl") });
    const run = createClaudeAdapter({ spawn, model: "opus" });
    await collect(run({ repos: REPOS, prompt: "a", model: "haiku" }));
    await collect(run({ repos: REPOS, prompt: "b", model: "default" }));
    await collect(run({ repos: REPOS, prompt: "c" }));
    const modelArg = (i: number) => {
      const args = spawn.calls[i]?.args ?? [];
      const at = args.indexOf("--model");
      return at === -1 ? null : args[at + 1];
    };
    expect([modelArg(0), modelArg(1), modelArg(2)]).toEqual(["haiku", null, "opus"]);
  });

  it("says Claude isn't installed when the binary is missing", async () => {
    const spawnError = Object.assign(new Error("spawn claude ENOENT"), { code: "ENOENT" });
    const run = createClaudeAdapter({ spawn: fakeSpawn({ spawnError }) });
    expect(await collect(run({ repos: REPOS, prompt: "hi" }))).toEqual([
      { type: "error", message: claudeCopy.notInstalled },
      { type: "done", reason: "failed" },
    ]);
  });

  it("reports a crash with the last stderr line", async () => {
    const spawn = fakeSpawn({ stderr: "boot\nInvalid API key\n", exitCode: 1 });
    const events = await collect(createClaudeAdapter({ spawn })({ repos: REPOS, prompt: "hi" }));
    expect(events).toEqual([
      { type: "error", message: "Claude stopped unexpectedly: Invalid API key" },
      { type: "done", reason: "failed" },
    ]);
  });

  it("ends a Claude that doesn't answer an interrupt", async () => {
    const spawn = fakeSpawn({ hang: true });
    const controller = new AbortController();
    const run = createClaudeAdapter({ spawn, killAfterMs: 20 });
    const pending = collect(run({ repos: REPOS, prompt: "long task", signal: controller.signal }));
    setTimeout(() => controller.abort(), 5);
    expect(await pending).toEqual([{ type: "done", reason: "interrupted" }]);
    expect(spawn.calls[0]?.signals).toEqual(["SIGTERM"]);
  });

  it("runs in the first repo and adds the others with --add-dir", async () => {
    const spawn = fakeSpawn({ stdout: claudeFixture("resume-followup.jsonl") });
    const repos = [
      { name: "api", path: "/dev/api" },
      { name: "web", path: "/dev/web" },
      { name: "types", path: "/dev/types" },
    ];
    await collect(createClaudeAdapter({ spawn })({ repos, prompt: "go" }));
    expect(spawn.calls[0]?.cwd).toBe("/dev/api");
    expect(spawn.calls[0]?.args.join(" ")).toContain("--add-dir /dev/web --add-dir /dev/types");
    expect(spawn.calls[0]?.args).not.toContain("/dev/api");
  });

  it("fails without starting Claude when the space has no repos", async () => {
    const spawn = fakeSpawn({});
    expect(await collect(createClaudeAdapter({ spawn })({ repos: [], prompt: "go" }))).toEqual([
      { type: "error", message: claudeCopy.noRepos },
      { type: "done", reason: "failed" },
    ]);
    expect(spawn.calls).toHaveLength(0);
  });
});

describe("Claude adapter with images", () => {
  it("fails the turn when an image can't be read", async () => {
    const spawn = fakeSpawn({ hang: true });
    const run = createClaudeAdapter({ spawn });
    const events = await collect(
      run({ repos: REPOS, prompt: "look", images: [{ path: "/nope.png", mime: "image/png" }] }),
    );
    expect(events).toEqual([
      { type: "error", message: claudeCopy.imageMissing },
      { type: "done", reason: "failed" },
    ]);
    expect(spawn.calls[0]?.args).toContain("--input-format");
  });
});
