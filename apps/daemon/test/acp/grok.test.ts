import { mkdir, mkdtemp, realpath, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AgentEvent } from "@nok/contracts";
import { describe, expect, it, vi } from "vitest";
import { detectAcp } from "../../src/adapters/acp/detect.ts";
import { editsStayInRepos } from "../../src/adapters/acp/edits.ts";
import { grok } from "../../src/adapters/acp/profiles/grok.ts";
import { createAcpAdapter } from "../../src/adapters/acp/run-turn.ts";
import { createAcpSessions } from "../../src/adapters/acp/session.ts";
import { mapTool } from "../../src/adapters/acp/tools.ts";
import { parseFixture, replaySpawn } from "../../src/adapters/replay.ts";
import type { TurnInput } from "../../src/adapters/types.ts";
import { collect, grokFixture } from "../helpers/fixtures.ts";

const REPOS = [{ name: "shop-api", path: "/dev/shop-api" }];
const README = "/dev/shop-api/README.md";

function setUp(change = (text: string) => text) {
  const spawn = replaySpawn(parseFixture(change(grokFixture("edit-and-command.jsonl"))), {
    answers: [{ _for: "session/set_mode", result: {} }],
  });
  const sessions = createAcpSessions({ profile: grok, spawn, killAfterMs: 20 });
  const run = createAcpAdapter({ profile: grok, sessions });
  const sent = () => spawn.servers.flatMap((s) => s.sent);
  const turn = (input: Partial<TurnInput> = {}) =>
    collect(run({ prompt: "Go on", repos: REPOS, ...input }));
  return { sent, turn };
}

const allow = async () => ({ allow: true });
const ofType = <T extends AgentEvent["type"]>(events: AgentEvent[], type: T) =>
  events.filter((e): e is Extract<AgentEvent, { type: T }> => e.type === type);

describe("Grok Build over ACP", () => {
  it("runs a turn: a read, an edit you approve, a command and the answer", async () => {
    const { turn, sent } = setUp();
    const requestApproval = vi.fn(allow);
    const events = await turn({ systemPrompt: "Use tabs.", requestApproval });

    expect(ofType(events, "tool_call").map((e) => [e.name, e.input])).toEqual([
      ["Read", { file_path: README }],
      [
        "Edit",
        {
          file_path: README,
          old_string: "# shop-api\n\n- Orders",
          new_string: "# shop-api\n\n- Orders\n- Open daily",
        },
      ],
      ["Bash", { command: "touch made.txt && ls .", cwd: "/dev/shop-api" }],
    ]);
    expect(requestApproval).toHaveBeenCalledOnce();
    expect(ofType(events, "file_edit").map((e) => e.path)).toEqual([README]);
    expect(ofType(events, "tool_result").at(-1)).toMatchObject({
      output: "README.md\nmade.txt\n",
      isError: false,
    });
    expect(ofType(events, "message").map((m) => m.text)).toEqual([
      "I'll add that line to the README, then run the shell command.",
      "done",
    ]);
    expect(ofType(events, "usage")).toEqual([
      { type: "usage", inputTokens: 55_163, outputTokens: 360 },
    ]);
    expect(events.at(-1)).toEqual({ type: "done", reason: "completed" });
    expect(sent().find((m) => m.method === "session/new")?.params).toMatchObject({
      _meta: { rules: "Use tabs." },
    });
  });

  it("asks about edits in Supervised, and accepts them itself in Auto-edit", async () => {
    const requestApproval = vi.fn(async () => ({ allow: false }));
    await setUp().turn({ permission: "supervised", requestApproval });
    expect(requestApproval).toHaveBeenCalledOnce();

    requestApproval.mockClear();
    const { turn, sent } = setUp();
    await turn({ permission: "auto_edit", requestApproval });
    expect(requestApproval).not.toHaveBeenCalled();
    expect(sent().find((m) => m.method === undefined)?.result).toEqual({
      outcome: { outcome: "selected", optionId: "allow-once" },
    });
  });

  it("says when the plan's limit is reached", async () => {
    const { turn } = setUp((text) =>
      text
        .split("\n")
        .filter((l) => l.includes('"_for": "initialize"') || l.includes('"_for": "session/new"'))
        .concat(
          '{"_for":"session/prompt","error":{"code":-32003,"message":"Rate limited","data":{"message":"You\'ve hit your usage limit"}}}',
        )
        .join("\n"),
    );
    expect((await turn()).slice(-2)).toEqual([
      { type: "error", message: "You've hit your usage limit" },
      { type: "done", reason: "failed" },
    ]);
  });

  it("names tools from MCP servers the way Nok does", () => {
    const call = (name: string, rawInput: unknown) =>
      mapTool(
        { toolCallId: "1", kind: "other", rawInput, _meta: { "x.ai/tool": { name } } },
        grok,
        "/dev/shop-api",
      );
    const expected = { name: "mcp__nok__nok_repo_map", input: { repo: "shop-api" } };
    const tool_input = { repo: "shop-api" };
    expect(call("use_tool", { tool_name: "nok__nok_repo_map", tool_input })).toEqual(expected);
    expect(call("nok__nok_repo_map", tool_input)).toEqual(expected);
    // Only the name Grok gives a tool counts, not what the model writes in its input.
    expect(call("other", { tool_name: "nok__nok_repo_map" }).name).toBe("Tool");
  });
});

describe("editsStayInRepos", () => {
  it("covers files in the repos, but not links out of them or hidden files", async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "nok-edits-")));
    const repo = join(root, "shop-api");
    await mkdir(join(repo, "src"), { recursive: true });
    await symlink(root, join(repo, "out"));
    await symlink(join(root, "missing"), join(repo, "broken"));
    const check = (...paths: string[]) => editsStayInRepos(paths, [{ path: repo }]);

    expect(await check(join(repo, "src/new/file.ts"))).toBe(true);
    expect(await check(join(repo, "a.ts"), join(root, "b.ts"))).toBe(false);
    expect(await check(join(repo, "src/../../b.ts"))).toBe(false);
    expect(await check(join(repo, "out/b.ts"))).toBe(false);
    expect(await check(join(repo, "broken"))).toBe(false);
    expect(await check(join(repo, ".git/hooks/pre-commit"))).toBe(false);
    expect(await check("a.ts")).toBe(false);
    expect(await check()).toBe(false);
  });
});

describe("Grok Build's status", () => {
  const detect = (models: string) =>
    detectAcp({
      profile: grok,
      listModels: async () => grok.parseModels(models),
      exec: async (_, args) =>
        args[0] === "--version" ? "grok 2.0.25 (d45bc0d81417, public 1.0.116) [unified]\n" : models,
    });

  it("reads the version, the sign-in and the models", async () => {
    const status = await detect(
      "You are logged in with cursor.com.\n\nDefault model: grok-4.7\n\nAvailable models:\n  * grok-4.7 (default)\n  - grok-4.7-fast\n",
    );
    expect(status).toMatchObject({ version: "2.0.25", signedIn: true });
    expect(status.models.map((m) => [m.id, m.label])).toEqual([
      ["default", "Default"],
      ["grok-4.7", "Grok 4.7"],
      ["grok-4.7-fast", "Grok 4.7 Fast"],
    ]);
  });

  it("notices it's signed out, though the CLI exits 0", async () => {
    expect(await detect("You are not authenticated.\n")).toMatchObject({
      signedIn: false,
      fix: "grok login",
    });
  });
});
