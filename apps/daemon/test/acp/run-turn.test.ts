import type { AgentEvent } from "@nok/contracts";
import { describe, expect, it, vi } from "vitest";
import { antigravity } from "../../src/adapters/acp/profiles/antigravity.ts";
import { createAcpAdapter } from "../../src/adapters/acp/run-turn.ts";
import { createAcpSessions } from "../../src/adapters/acp/session.ts";
import { parseFixture, replaySpawn } from "../../src/adapters/replay.ts";
import type { ApprovalRequest, BackgroundJob, TurnInput } from "../../src/adapters/types.ts";
import { createMcpHost } from "../../src/mcp/host.ts";
import { antigravityFixture, collect } from "../helpers/fixtures.ts";

const REPOS = [
  { name: "shop-api", path: "/dev/shop-api" },
  { name: "shop-web", path: "/dev/shop-web" },
];
const OK = ["session/set_model", "session/set_mode"].map((_for) => ({ _for, result: {} }));
const opened = (text: string) => {
  const line = text.split("\n").find((l) => l.includes('"session/new"')) ?? "{}";
  return { ...JSON.parse(line), _for: "session/resume" };
};

function setUp(name: string, change = (text: string) => text) {
  const recorded = antigravityFixture(name);
  const fixture = parseFixture(change(recorded));
  const resume = opened(recorded);
  const fresh = fixture.some((l) => l._for === "session/new")
    ? []
    : [{ ...resume, _for: "session/new" }];
  const spawn = replaySpawn(fixture, { answers: [...OK, resume, ...fresh] });
  const mcp = { host: createMcpHost(), url: () => "http://127.0.0.1:1/mcp" };
  const sessions = createAcpSessions({ profile: antigravity, spawn, mcp, killAfterMs: 20 });
  const run = createAcpAdapter({ profile: antigravity, sessions, cancelAfterMs: 50 });
  const sent = () => spawn.servers.flatMap((s) => s.sent);
  const params = (method: string) => sent().find((m) => m.method === method)?.params;
  const turn = (input: Partial<TurnInput> = {}) =>
    collect(run({ prompt: "Go on", repos: REPOS, ...input }));
  return { spawn, sessions, run, sent, params, turn };
}

const allow = async () => ({ allow: true });
const ofType = <T extends AgentEvent["type"]>(events: AgentEvent[], type: T) =>
  events.filter((e): e is Extract<AgentEvent, { type: T }> => e.type === type);

describe("ACP adapter with Antigravity", () => {
  it("runs a turn: edits, commands, approvals and the answer", async () => {
    const { turn, params } = setUp("edit-and-command.jsonl");
    const asked: ApprovalRequest[] = [];
    const events = await turn({
      model: "gemini-helium-low",
      systemPrompt: "Use tabs.",
      requestApproval: (request) => {
        asked.push(request);
        return allow();
      },
    });

    expect(events[0]).toEqual({
      type: "session_started",
      provider: "antigravity",
      sessionId: "session-1",
    });
    expect(ofType(events, "tool_call").map((e) => [e.name, e.input])).toEqual([
      ["Read", { file_path: "/dev/shop-api/README.md" }],
      [
        "Edit",
        {
          file_path: "/dev/shop-api/README.md",
          old_string: "# Shop",
          new_string: "# Shop\nOpen daily.",
        },
      ],
      ["Bash", { command: "wc -l README.md" }],
    ]);
    expect(asked.map((a) => a.toolName)).toEqual(["Edit", "Bash"]);
    expect(ofType(events, "file_edit").map((e) => e.path)).toEqual(["/dev/shop-api/README.md"]);
    expect(ofType(events, "tool_result").at(-1)?.output.trim()).toBe("2 README.md");
    expect(ofType(events, "message")).toEqual([
      { type: "message", messageId: "session-1:step-7", role: "assistant", text: "done" },
    ]);
    expect(ofType(events, "usage")).toEqual([
      { type: "usage", inputTokens: 54_212, outputTokens: 282 },
    ]);
    expect(events.at(-1)).toEqual({ type: "done", reason: "completed" });

    expect(params("session/new")).toMatchObject({
      cwd: "/dev/shop-api",
      additionalDirectories: ["/dev/shop-web"],
      mcpServers: [{ type: "http", name: "nok" }],
      _meta: { antigravity: { systemPrompt: { append: "Use tabs." } } },
    });
    expect(params("session/set_model")).toMatchObject({ modelId: "gemini-helium-low" });
  });

  it("says no when nobody can approve, and shows the command as denied", async () => {
    const { turn, sent } = setUp("denied.jsonl");
    const events = await turn();
    expect(sent().find((m) => m.method === undefined)?.result).toEqual({
      outcome: { outcome: "selected", optionId: "deny" },
    });
    expect(ofType(events, "tool_result")).toMatchObject([{ denied: true, isError: false }]);
  });

  it("sends the reason for a no as the next message, in the same turn", async () => {
    const { turn, sent } = setUp("denied.jsonl", (text) => {
      const lines = text.trim().split("\n");
      return [
        ...lines,
        lines.findLast(
          (l) => l.includes('"_for": "session/prompt"') || l.includes('"_for":"session/prompt"'),
        ),
      ].join("\n");
    });
    const events = await turn({
      requestApproval: async () => ({ allow: false, reason: "Use ls instead." }),
    });
    const prompts = sent().filter((m) => m.method === "session/prompt");
    expect(prompts.map((m) => (m.params as { prompt: unknown }).prompt)).toEqual([
      [{ type: "text", text: "Go on" }],
      [{ type: "text", text: "Use ls instead." }],
    ]);
    expect(ofType(events, "done")).toEqual([{ type: "done", reason: "completed" }]);
  });

  it("asks its questions even with Full access, and sends back the option", async () => {
    const { turn, sent } = setUp("denied.jsonl", (text) =>
      text
        .trim()
        .split("\n")
        .map((line) => {
          const msg = JSON.parse(line);
          if (msg.method !== "session/request_permission") return line;
          msg.params.toolCall = { toolCallId: "interaction_1", title: "Tea or coffee?" };
          msg.params.options = [
            { optionId: "a", kind: "allow_once", name: "Tea" },
            { optionId: "b", kind: "allow_once", name: "Coffee" },
          ];
          return JSON.stringify(msg);
        })
        .join("\n"),
    );
    const asked: ApprovalRequest[] = [];
    await turn({
      permission: "full_access",
      requestApproval: async (request) => {
        asked.push(request);
        return { allow: true, answers: { interaction_1: ["Coffee"] } };
      },
    });
    expect(asked[0]?.questions).toMatchObject([
      { question: "Tea or coffee?", options: [{ label: "Tea" }, { label: "Coffee" }] },
    ]);
    expect(sent().find((m) => m.method === undefined)?.result).toEqual({
      outcome: { outcome: "selected", optionId: "b" },
    });
  });

  it("shows its steps as the plan, and a new file with its lines", async () => {
    const { turn, params } = setUp("plan-and-new-file.jsonl");
    const events = await turn({ permission: "auto_edit", requestApproval: allow });
    expect(params("session/set_mode")).toMatchObject({ modeId: "accept-edits" });
    const plans = ofType(events, "plan");
    expect(plans).toHaveLength(2);
    expect(plans[0]?.steps[0]).toEqual({ text: "Create hello.txt file", status: "in_progress" });
    expect(ofType(events, "tool_call")).toMatchObject([
      { name: "Write", input: { file_path: "/dev/shop-api/hello.txt", content: "hi" } },
    ]);
    const [message] = ofType(events, "message");
    const deltas = ofType(events, "message_delta").map((d) => d.text);
    expect(deltas.length).toBeGreaterThan(1);
    expect(message?.text).toBe(deltas.join(""));
  });

  it("lets Nok's own tools through, since they ask by themselves", async () => {
    const { turn } = setUp("nok-tool.jsonl");
    const requestApproval = vi.fn(allow);
    const events = await turn({ requestApproval });
    expect(requestApproval).not.toHaveBeenCalled();
    expect(ofType(events, "tool_call").at(-1)?.name).toBe("mcp__nok__nok_repo_map");
    expect(ofType(events, "tool_result").at(-1)).toMatchObject({ denied: false, isError: false });
  });

  it("answers yes to everything only in full access", async () => {
    const { turn, sent } = setUp("denied.jsonl");
    await turn({ permission: "full_access" });
    expect(sent().find((m) => m.method === undefined)?.result).toMatchObject({
      outcome: { optionId: "allow" },
    });
  });

  it("ends the turn while a server runs, and stopping the server closes the process", async () => {
    const { turn, spawn } = setUp("background.jsonl");
    const jobs: BackgroundJob[] = [];
    const exit = vi.fn();
    const events = await turn({
      requestApproval: allow,
      startJob: (job) => {
        jobs.push(job);
        return { output: () => {}, exit };
      },
    });
    expect(events.at(-1)).toEqual({ type: "done", reason: "completed" });
    expect(jobs).toMatchObject([{ command: "python3 -m http.server 38917", cwd: "/dev/shop-api" }]);
    expect(exit).not.toHaveBeenCalled();
    expect(spawn.servers).toHaveLength(1);

    jobs[0]?.stop?.();
    await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(null));
  });

  it("tells the agent to stop, and ends as interrupted", async () => {
    const { turn, sent } = setUp("cancelled.jsonl");
    const controller = new AbortController();
    const events = await turn({
      signal: controller.signal,
      requestApproval: async () => {
        controller.abort();
        return { allow: true };
      },
    });
    expect(sent().some((m) => m.method === "session/cancel")).toBe(true);
    expect(sent().find((m) => m.method === undefined)?.result).toEqual({
      outcome: { outcome: "cancelled" },
    });
    expect(events.at(-1)).toEqual({ type: "done", reason: "interrupted" });
  });

  it("closes an agent that ignores a stop", async () => {
    const { turn } = setUp("cancelled.jsonl", (text) =>
      text.replace(/^.*"_for": "session\/prompt".*$/m, ""),
    );
    const controller = new AbortController();
    const events = await turn({
      signal: controller.signal,
      requestApproval: async () => {
        controller.abort();
        return { allow: false };
      },
    });
    expect(events.at(-1)).toEqual({ type: "done", reason: "interrupted" });
  });

  it("keeps the process for the next turn, and starts another when the repos change", async () => {
    // Two turns in a row, whether the session is new or resumed.
    const { turn, spawn } = setUp("denied.jsonl", (text) => {
      const lines = text
        .trim()
        .split("\n")
        .filter((l) => !l.includes('"session/new"'));
      return [...lines, ...lines.slice(1)].join("\n");
    });
    await turn();
    await turn({ resumeSessionId: "session-1" });
    expect(spawn.servers).toHaveLength(1);
    await turn({ resumeSessionId: "session-1", repos: REPOS.slice(0, 1) });
    expect(spawn.servers).toHaveLength(2);
  });

  it("says what to do when it's signed out", async () => {
    const { turn } = setUp("denied.jsonl", (text) =>
      text.replace(
        /^.*"_for": "session\/new".*$/m,
        '{"_for":"session/new","error":{"code":-32000,"message":"Authentication required"}}',
      ),
    );
    expect(await turn()).toEqual([
      { type: "error", message: "Antigravity isn't signed in. Sign in, then retry." },
      { type: "done", reason: "failed" },
    ]);
  });

  it("refuses to run when the agent lacks the mode the user picked", async () => {
    const { turn, params } = setUp("denied.jsonl", (text) =>
      text.replace('"id": "plan"', '"id": "other"'),
    );
    const events = await turn({ permission: "plan" });
    expect(events.at(-1)).toEqual({ type: "done", reason: "failed" });
    expect(params("session/prompt")).toBeUndefined();
  });
});
