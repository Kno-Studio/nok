import type { AgentEvent } from "@nok/contracts";
import { describe, expect, it } from "vitest";
import { createAppServerPool } from "../../src/adapters/codex/app-server.ts";
import { codexCopy } from "../../src/adapters/codex/copy.ts";
import { createCodexAdapter } from "../../src/adapters/codex/run-turn.ts";
import { parseFixture, replaySpawn } from "../../src/adapters/replay.ts";
import type { ApprovalRequest } from "../../src/adapters/types.ts";
import { createMcpHost } from "../../src/mcp/host.ts";
import { codexFixture, collect } from "../helpers/fixtures.ts";

const THREAD = "019b3c1e-0000-7000-8000-000000000001";
const REPOS = [
  { name: "repo", path: "/tmp/nok-fixture-repo" },
  { name: "types", path: "/dev/types" },
];

function setUp(...names: string[]) {
  const spawn = replaySpawn(parseFixture(names.map(codexFixture).join("")));
  const pool = createAppServerPool({ spawn });
  const run = createCodexAdapter({ pool, killAfterMs: 50 });
  const sent = () => spawn.servers.flatMap((s) => s.sent);
  const request = (method: string) => sent().find((m) => m.method === method);
  return { spawn, pool, run, sent, request };
}

const allowEdits = async (req: ApprovalRequest) => ({ allow: req.toolName === "ApplyPatch" });

describe("Codex adapter", () => {
  it("starts a Codex thread, runs the turn and answers approvals through Nok", async () => {
    const { run, request, sent } = setUp("turn-edit.jsonl");
    const asked: ApprovalRequest[] = [];
    const events = await collect(
      run({
        prompt: "retitle the readme",
        repos: REPOS,
        model: "gpt-6-luna",
        effort: "high",
        systemPrompt: "Use tabs.",
        requestApproval: (req) => {
          asked.push(req);
          return allowEdits(req);
        },
      }),
    );

    expect(events[0]).toEqual({ type: "session_started", provider: "codex", sessionId: THREAD });
    expect(events.at(-1)).toEqual({
      type: "done",
      reason: "completed",
      checkpoint: expect.any(String),
    });
    expect(asked.map((a) => [a.toolName, a.toolCallId])).toEqual([
      ["Bash", "call_ls"],
      ["ApplyPatch", "call_patch"],
    ]);
    expect(asked[0]?.input).toMatchObject({ command: "ls" });
    expect(asked[1]?.input).toMatchObject({ file_path: "/tmp/nok-fixture-repo/README.md" });
    const answers = sent().filter((m) => m.method === undefined && m.id !== undefined);
    expect(answers.map((a) => a.result)).toEqual([{ decision: "decline" }, { decision: "accept" }]);

    expect(request("turn/start")?.params).toMatchObject({ effort: "high" });
    expect(request("thread/start")?.params).toMatchObject({
      cwd: "/tmp/nok-fixture-repo",
      model: "gpt-6-luna",
      approvalPolicy: "untrusted",
      approvalsReviewer: "user",
      developerInstructions: "Use tabs.",
    });
    expect(request("turn/start")?.params).toMatchObject({
      threadId: THREAD,
      input: [{ type: "text", text: "retitle the readme" }],
      sandboxPolicy: { type: "workspaceWrite", writableRoots: ["/dev/types"] },
    });
  });

  it("branches off a thread at an earlier turn, as a new thread", async () => {
    const fixture = codexFixture("turn-edit.jsonl").replace('"thread/start"', '"thread/fork"');
    const spawn = replaySpawn(parseFixture(fixture));
    const run = createCodexAdapter({ pool: createAppServerPool({ spawn }), killAfterMs: 50 });
    const input = { prompt: "again", repos: REPOS, resumeSessionId: "old", branchAt: "turn-1" };
    const events = await collect(run({ ...input, requestApproval: allowEdits }));
    expect(events[0]).toMatchObject({ type: "session_started", sessionId: THREAD });
    const fork = spawn.servers.flatMap((s) => s.sent).find((m) => m.method === "thread/fork");
    expect(fork?.params).toMatchObject({ threadId: "old", lastTurnId: "turn-1" });
  });

  it("keeps the thread loaded for a follow-up, and resumes it after a restart", async () => {
    const { run, sent, pool } = setUp("turn-edit.jsonl", "turn-followup.jsonl");
    await collect(run({ prompt: "one", repos: REPOS, requestApproval: allowEdits }));
    const followUp = await collect(run({ prompt: "two", repos: REPOS, resumeSessionId: THREAD }));
    expect(followUp.find((e) => e.type === "session_started")).toBeUndefined();
    expect(followUp.at(-1)).toEqual({
      type: "done",
      reason: "completed",
      checkpoint: expect.any(String),
    });
    expect(sent().filter((m) => m.method === "thread/resume")).toHaveLength(0);
    pool.close();

    const later = setUp("turn-edit.jsonl", "turn-followup.jsonl");
    await collect(later.run({ prompt: "again", repos: REPOS, resumeSessionId: THREAD }));
    expect(later.request("thread/resume")?.params).toMatchObject({ threadId: THREAD });
    expect(later.request("thread/start")).toBeUndefined();
  });

  it("sends no model for default", async () => {
    const { run, request } = setUp("turn-edit.jsonl");
    await collect(run({ prompt: "x", repos: REPOS, model: "default" }));
    expect(request("turn/start")?.params).toMatchObject({ model: null, effort: null });
  });

  it("denies approvals when nobody can answer", async () => {
    const { run, sent } = setUp("turn-edit.jsonl");
    await collect(run({ prompt: "x", repos: REPOS }));
    const answers = sent().filter((m) => m.method === undefined && m.id !== undefined);
    expect(answers.map((a) => a.result)).toEqual([
      { decision: "decline" },
      { decision: "decline" },
    ]);
  });

  it("interrupts with turn/interrupt", async () => {
    const { run, request } = setUp("turn-interrupt.jsonl");
    const controller = new AbortController();
    const seen: AgentEvent[] = [];
    for await (const event of run({ prompt: "sleep", repos: REPOS, signal: controller.signal })) {
      seen.push(event);
      if (event.type === "tool_call") controller.abort();
    }
    expect(request("turn/interrupt")?.params).toMatchObject({ threadId: THREAD });
    expect(seen.at(-1)).toEqual({ type: "done", reason: "interrupted" });
  });

  it("gives up waiting on an interrupt Codex never confirms", async () => {
    const controller = new AbortController();
    const fixture = parseFixture(codexFixture("turn-interrupt.jsonl")).slice(0, 5);
    const pool = createAppServerPool({ spawn: replaySpawn(fixture) });
    const stuck = createCodexAdapter({ pool, killAfterMs: 20 });
    const pending = collect(stuck({ prompt: "sleep", repos: REPOS, signal: controller.signal }));
    setTimeout(() => controller.abort(), 20);
    expect((await pending).at(-1)).toEqual({ type: "done", reason: "interrupted" });
  });

  it("reports a crash with the last stderr line", async () => {
    const fixture = parseFixture(codexFixture("turn-interrupt.jsonl")).slice(0, 5);
    const spawn = replaySpawn(fixture);
    const run = createCodexAdapter({ pool: createAppServerPool({ spawn }) });
    const pending = collect(run({ prompt: "x", repos: REPOS }));
    setTimeout(() => spawn.crash(1, "boot\nauth expired\n"), 20);
    expect(await pending).toContainEqual({
      type: "error",
      message: "Codex stopped unexpectedly: auth expired",
    });
  });

  it("says Codex isn't installed when the binary is missing", async () => {
    const pool = createAppServerPool({
      spawn: () => {
        throw Object.assign(new Error("spawn codex ENOENT"), { code: "ENOENT" });
      },
    });
    const events = await collect(createCodexAdapter({ pool })({ prompt: "x", repos: REPOS }));
    expect(events.at(-1)).toEqual({ type: "done", reason: "failed" });
  });

  it("needs a repo", async () => {
    const { run } = setUp("turn-edit.jsonl");
    expect(await collect(run({ prompt: "x", repos: [] }))).toEqual([
      { type: "error", message: codexCopy.noRepos },
      { type: "done", reason: "failed" },
    ]);
  });

  it("passes the Nok MCP server in the thread config, with a token for this thread", async () => {
    const spawn = replaySpawn(parseFixture(codexFixture("turn-edit.jsonl")));
    const host = createMcpHost();
    const run = createCodexAdapter({
      pool: createAppServerPool({ spawn }),
      mcp: { host, url: () => "http://127.0.0.1:1/mcp" },
    });
    await collect(run({ prompt: "x", repos: REPOS }));
    const start = spawn.servers[0]?.sent.find((m) => m.method === "thread/start");
    const params = start?.params as {
      config: Record<string, { url: string; http_headers: object }>;
    };
    const nok = params.config["mcp_servers.nok"];
    expect(nok?.url).toBe("http://127.0.0.1:1/mcp");
    expect(nok?.http_headers).toEqual({ Authorization: expect.stringMatching(/^Bearer .{20,}/) });
  });
});
