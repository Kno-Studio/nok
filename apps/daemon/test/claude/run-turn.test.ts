import { describe, expect, it } from "vitest";
import { claudeCopy } from "../../src/adapters/claude/copy.ts";
import { createClaudeAdapter } from "../../src/adapters/claude/run-turn.ts";
import { fakeSpawn } from "../helpers/fake-process.ts";
import { claudeFixture, collect } from "../helpers/fixtures.ts";

describe("Claude adapter", () => {
  it("streams a recorded turn split into small chunks", async () => {
    const spawn = fakeSpawn({
      stdout: claudeFixture("read-search-denied-edit.jsonl"),
      chunkSize: 37,
    });
    const run = createClaudeAdapter({ cwd: "/repo", spawn });
    const events = await collect(run({ prompt: "fix the readme" }));

    expect(events[0]?.type).toBe("session_started");
    expect(events.at(-1)).toEqual({ type: "done", reason: "completed" });
    expect(spawn.calls[0]?.stdin).toBe("fix the readme");
    expect(spawn.calls[0]?.cwd).toBe("/repo");
    expect(spawn.calls[0]?.command).toBe("claude");
  });

  it("passes --resume for a follow-up", async () => {
    const spawn = fakeSpawn({ stdout: claudeFixture("resume-followup.jsonl") });
    const run = createClaudeAdapter({ cwd: "/repo", spawn });
    await collect(run({ prompt: "and?", resumeSessionId: "sess-1" }));
    expect(spawn.calls[0]?.args.slice(-2)).toEqual(["--resume", "sess-1"]);
  });

  it("says Claude isn't installed when the binary is missing", async () => {
    const spawnError = Object.assign(new Error("spawn claude ENOENT"), { code: "ENOENT" });
    const run = createClaudeAdapter({ cwd: "/repo", spawn: fakeSpawn({ spawnError }) });
    expect(await collect(run({ prompt: "hi" }))).toEqual([
      { type: "error", message: claudeCopy.notInstalled },
      { type: "done", reason: "failed" },
    ]);
  });

  it("reports a crash with the last stderr line", async () => {
    const spawn = fakeSpawn({ stderr: "boot\nInvalid API key\n", exitCode: 1 });
    const events = await collect(createClaudeAdapter({ cwd: "/repo", spawn })({ prompt: "hi" }));
    expect(events).toEqual([
      { type: "error", message: "Claude stopped unexpectedly: Invalid API key" },
      { type: "done", reason: "failed" },
    ]);
  });

  it("interrupts with SIGINT and ends as interrupted", async () => {
    const spawn = fakeSpawn({ hang: true });
    const controller = new AbortController();
    const run = createClaudeAdapter({ cwd: "/repo", spawn, killAfterMs: 1_000 });
    const pending = collect(run({ prompt: "long task", signal: controller.signal }));
    setTimeout(() => controller.abort(), 5);
    expect(await pending).toEqual([{ type: "done", reason: "interrupted" }]);
    expect(spawn.calls[0]?.signals).toEqual(["SIGINT"]);
  });
});
