import { EventEmitter } from "node:events";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { UnsequencedPush } from "@nok/contracts";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createClaudeAdapter, type SpawnClaude } from "../../src/adapters/claude/run-turn.ts";
import type { ClaudeProcess } from "../../src/adapters/claude/session.ts";
import { createHub } from "../../src/hub.ts";
import { createMcpHost, type McpHost } from "../../src/mcp/host.ts";
import { createThreadManager } from "../../src/orchestrator/threads.ts";
import { type DaemonServer, startServer } from "../../src/server.ts";
import { claudeFixture } from "../helpers/fixtures.ts";

/**
 * Stands in for `claude`: replays a recording, and at the approval point does what the real
 * CLI does: reads its --mcp-config and calls Nok's approve tool over HTTP with the recorded payload.
 */
function replayingClaude(
  fixture: string,
  raw: { tool_use_id: string },
  seen: { answer?: string; env?: NodeJS.ProcessEnv; configPath?: string },
): SpawnClaude {
  return (_command, args, { env }) => {
    const emitter = new EventEmitter();
    const stdout = new PassThrough();
    const proc = {
      stdout,
      stderr: new PassThrough(),
      stdin: new PassThrough(),
      on: emitter.on.bind(emitter),
      kill: () => true,
    };
    seen.env = env;
    void (async () => {
      const configPath = args[args.indexOf("--mcp-config") + 1] as string;
      seen.configPath = configPath;
      const server = JSON.parse(readFileSync(configPath, "utf8")).mcpServers.nok;
      const lines = claudeFixture(fixture).split("\n").filter(Boolean);
      const resultAt = lines.findIndex(
        (l) => l.includes('"type":"tool_result"') && l.includes(raw.tool_use_id),
      );
      for (const line of lines.slice(0, resultAt)) stdout.write(`${line}\n`);

      const client = new Client({ name: "fake-claude", version: "0" });
      await client.connect(
        new StreamableHTTPClientTransport(new URL(server.url), {
          requestInit: { headers: server.headers },
        }),
      );
      const result = (await client.callTool({ name: "approve", arguments: raw })) as {
        content: { text: string }[];
      };
      seen.answer = result.content[0]?.text;
      await client.close();

      for (const line of lines.slice(resultAt)) stdout.write(`${line}\n`);
      stdout.end();
      setImmediate(() => emitter.emit("close", 0));
    })();
    return proc as unknown as ClaudeProcess;
  };
}

const [allowRequest, denyRequest] = (
  JSON.parse(claudeFixture("approval-requests.json")) as { raw: { tool_use_id: string } }[]
).map((r) => r.raw) as [{ tool_use_id: string }, { tool_use_id: string }];

let server: DaemonServer;
let mcp: McpHost;
let configDir: string;

beforeEach(async () => {
  mcp = createMcpHost();
  server = await startServer({
    port: 0,
    hub: createHub(),
    mcp,
    handle: async () => ({}) as never,
    token: "t",
  });
  configDir = mkdtempSync(join(tmpdir(), "nok-run-"));
});
afterEach(() => server.close());

function setup(fixture: string, raw: { tool_use_id: string }) {
  const seen: { answer?: string; env?: NodeJS.ProcessEnv; configPath?: string } = {};
  const pushes: UnsequencedPush[] = [];
  const threads = createThreadManager({
    runTurn: createClaudeAdapter({
      spawn: replayingClaude(fixture, raw, seen),
      mcp: { host: mcp, url: () => `http://127.0.0.1:${server.port}/mcp`, configDir },
    }),
    publish: (p) => pushes.push(p),
    reposFor: () => [{ name: "nok-fixture-repo", path: "/tmp/nok-fixture-repo" }],
  });
  const waitFor = <K extends UnsequencedPush["kind"]>(
    kind: K,
    pred: (p: Extract<UnsequencedPush, { kind: K }>) => boolean = () => true,
  ) =>
    new Promise<Extract<UnsequencedPush, { kind: K }>>((resolve) => {
      const check = () => {
        const hit = pushes.find(
          (p) => p.kind === kind && pred(p as Extract<UnsequencedPush, { kind: K }>),
        );
        if (hit) resolve(hit as Extract<UnsequencedPush, { kind: K }>);
        else setTimeout(check, 2);
      };
      check();
    });
  return { threads, pushes, seen, waitFor };
}

describe("approvals end to end (fake claude, real MCP over HTTP)", () => {
  it("allows the recorded edit and the turn completes", async () => {
    const { threads, seen, waitFor, pushes } = setup("approve-allow-edit.jsonl", allowRequest);
    const threadId = threads.start("Change the README title", "sp_1");
    const { approval } = await waitFor("approval_requested");
    expect(approval).toMatchObject({
      toolName: "Edit",
      toolCallId: "toolu_015dBkZKWkLmm8pgNNBMR4ZF",
    });

    threads.approve(threadId, approval.id, { decision: "allow" });
    await waitFor("thread_status", (p) => p.status === "idle");
    expect(seen.answer).toBe('{"behavior":"allow"}');
    expect(seen.env).toMatchObject({
      CLAUDE_CODE_MCP_TOOL_IDLE_TIMEOUT: "0",
      CLAUDE_CODE_MCP_AUTO_BACKGROUND_MS: "0",
    });
    // The turn's config file and token are gone once the turn ends.
    expect(existsSync(seen.configPath as string)).toBe(false);
    const edit = pushes.find(
      (p) =>
        p.kind === "event" &&
        p.event.type === "tool_result" &&
        p.event.toolCallId === approval.toolCallId,
    );
    expect(edit).toMatchObject({ event: { isError: false, denied: false } });
  });

  it("denies the recorded write and tells Claude why", async () => {
    const { threads, seen, waitFor } = setup("approve-deny-write.jsonl", denyRequest);
    const threadId = threads.start("Create notes.txt", "sp_1");
    const { approval } = await waitFor("approval_requested");
    threads.approve(threadId, approval.id, { decision: "deny" });
    await waitFor("thread_status", (p) => p.status === "idle");
    expect(JSON.parse(seen.answer as string)).toEqual({
      behavior: "deny",
      message: "The user denied this action.",
    });
  });
});
