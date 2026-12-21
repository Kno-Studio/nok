import { describe, expect, it, vi } from "vitest";
import { createAppServerPool } from "../../src/adapters/codex/app-server.ts";
import { BACKGROUND_OUTPUT } from "../../src/adapters/codex/normalize.ts";
import { parseFixture, replaySpawn } from "../../src/adapters/codex/replay.ts";
import { createCodexAdapter } from "../../src/adapters/codex/run-turn.ts";
import { codexFixture, collect } from "../helpers/fixtures.ts";
import { jobLog } from "../helpers/job-log.ts";

const REPOS = [{ name: "repo", path: "/tmp/nok-fixture-repo" }];

function setUp(lines = parseFixture(codexFixture("turn-background.jsonl"))) {
  const answers = [
    { _for: "thread/backgroundTerminals/terminate", result: { terminated: true } },
    {
      _for: "thread/backgroundTerminals/list",
      result: { data: [{ itemId: "exec-ticks", processId: "43708" }] },
    },
  ];
  const spawn = replaySpawn(lines, { answers });
  const run = createCodexAdapter({ pool: createAppServerPool({ spawn }) });
  return { spawn, run, ...jobLog() };
}

describe("Codex background jobs", () => {
  it("turns a command that outlives the turn into a job with all its output", async () => {
    const { run, jobs, startJob } = setUp();
    const events = await collect(run({ repos: REPOS, prompt: "go", startJob }));
    expect(events.slice(-2)).toMatchObject([
      { type: "tool_result", toolCallId: "exec-ticks", output: BACKGROUND_OUTPUT, isError: false },
      { type: "done", reason: "completed" },
    ]);
    await vi.waitFor(() => expect(jobs[0]?.exits).toEqual([null]));
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({
      command: "for i in $(seq 1 60); do echo tick $i; sleep 1; done",
      cwd: "/tmp/nok-fixture-repo",
      output: [2, 3, 4, 5, 6, 7, 8].map((n) => `tick ${n}\n`).join(""),
    });
  });

  it("stops one through Codex", async () => {
    const { run, spawn, jobs, startJob } = setUp();
    await collect(run({ repos: REPOS, prompt: "go", startJob }));
    jobs[0]?.stop?.();
    await vi.waitFor(() =>
      expect(spawn.servers[0]?.sent.at(-1)).toMatchObject({
        method: "thread/backgroundTerminals/terminate",
        params: { processId: "43708" },
      }),
    );
  });

  it("asks Codex for the process when the command was announced without one", async () => {
    const text = codexFixture("turn-background.jsonl").replaceAll(
      '"processId": "43708"',
      '"processId": null',
    );
    expect(text).toContain('"processId": null');
    const { run, spawn, jobs, startJob } = setUp(parseFixture(text));
    await collect(run({ repos: REPOS, prompt: "go", startJob }));
    jobs[0]?.stop?.();
    await vi.waitFor(() =>
      expect(spawn.servers[0]?.sent.at(-1)).toMatchObject({
        method: "thread/backgroundTerminals/terminate",
        params: { processId: "43708" },
      }),
    );
  });

  it("makes no job of a command that finished in the turn", async () => {
    const { run, jobs, startJob } = setUp(parseFixture(codexFixture("turn-edit.jsonl")));
    await collect(
      run({ repos: REPOS, prompt: "go", startJob, requestApproval: async () => ({ allow: true }) }),
    );
    expect(jobs).toEqual([]);
  });

  it("ends its jobs when the app-server dies", async () => {
    const lines = parseFixture(codexFixture("turn-background.jsonl")).slice(0, -1);
    const { run, spawn, jobs, startJob } = setUp(lines);
    await collect(run({ repos: REPOS, prompt: "go", startJob }));
    expect(jobs[0]?.exits).toEqual([]);
    spawn.crash();
    await vi.waitFor(() => expect(jobs[0]?.exits).toEqual([null]));
  });
});
