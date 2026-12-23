import { describe, expect, it, vi } from "vitest";
import { createAppServerPool } from "../../src/adapters/codex/app-server.ts";
import { parseFixture, replaySpawn } from "../../src/adapters/codex/replay.ts";
import { createCodexAdapter } from "../../src/adapters/codex/run-turn.ts";
import { codexFixture, collect } from "../helpers/fixtures.ts";
import { replies, subagentLog } from "../helpers/subagent-log.ts";

const REPOS = [{ name: "repo", path: "/tmp/nok-fixture-repo" }];

function setUp(lines = parseFixture(codexFixture("turn-subagents.jsonl"))) {
  const spawn = replaySpawn(lines);
  const run = createCodexAdapter({ pool: createAppServerPool({ spawn }) });
  const log = subagentLog();
  const turn = () => collect(run({ prompt: "go", repos: REPOS, startSubagent: log.startSubagent }));
  return { spawn, turn, ...log };
}

describe("Codex sub-agents", () => {
  it("follows each one past the end of the turn that started it", async () => {
    const { turn, subagents } = setUp();
    const main = await turn();
    expect(main.at(-1)).toEqual({
      type: "done",
      reason: "completed",
      checkpoint: expect.any(String),
    });
    expect(replies(main)).toEqual(["Both agents are spawned."]);
    expect(subagents.map((s) => s.title)).toEqual(["Touch file", "Notes total"]);
    const calls = main.flatMap((e) => (e.type === "tool_call" ? [e.toolCallId] : []));
    expect(calls).toEqual(subagents.map((s) => s.toolCallId));

    await vi.waitFor(() =>
      expect(subagents.map((s) => s.events.at(-1)?.type)).toEqual(["done", "done"]),
    );
    expect(replies(subagents[0]?.events ?? [])).toEqual(["Done — `a.txt` was created."]);
  });

  it("asks for each one's commands on its own thread", async () => {
    const { turn, subagents, spawn } = setUp();
    await turn();
    await vi.waitFor(() => expect(subagents[1]?.asked).toHaveLength(1));
    expect(subagents[0]?.asked[0]?.input).toMatchObject({ command: "touch a.txt" });
    const answers = spawn.servers[0]?.sent.filter((m) => !m.method && m.id !== undefined);
    expect(answers?.map((a) => a.result)).toEqual([{ decision: "accept" }, { decision: "accept" }]);
  });

  it("stops one with its own turn, and fails the rest if Codex exits", async () => {
    const all = parseFixture(codexFixture("turn-subagents.jsonl"));
    // Up to the first one's request: it's still working there.
    const { turn, subagents, spawn } = setUp(
      all.slice(
        0,
        all.findIndex((l) => l.id !== undefined),
      ),
    );
    const pending = turn();
    await vi.waitFor(() => expect(subagents).toHaveLength(2));
    await vi.waitFor(() => expect(subagents[0]?.events.at(-1)?.type).toBe("tool_call"));

    subagents[0]?.stop?.();
    await vi.waitFor(() =>
      expect(spawn.servers[0]?.sent.find((m) => m.method === "turn/interrupt")?.params).toEqual({
        threadId: "019b3c1e-0000-7000-8000-000000000002",
        turnId: expect.any(String),
      }),
    );
    spawn.crash();
    await pending;
    await vi.waitFor(() =>
      expect(subagents[1]?.events.at(-1)).toEqual({ type: "done", reason: "failed" }),
    );
  });
});
