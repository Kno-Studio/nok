import type { AgentEvent } from "@nok/contracts";
import { describe, expect, it, vi } from "vitest";
import { createClaudeAdapter } from "../../src/adapters/claude/run-turn.ts";
import type { Continuation, TurnInput } from "../../src/adapters/types.ts";
import { collect } from "../helpers/fixtures.ts";
import { AGENT, claudeSays, liveClaude, SERVER } from "../helpers/live-claude.ts";

const { init, text, tasks, result, report } = claudeSays;
const texts = (events: AgentEvent[]) =>
  events.flatMap((e) => (e.type === "message" ? [e.text] : []));

function setUp(options?: Parameters<typeof liveClaude>[0]) {
  const claude = liveClaude(options);
  const continued: Continuation[] = [];
  const run = createClaudeAdapter({ spawn: claude.spawn, killAfterMs: 50, reportWithinMs: 20 });
  const turn = (prompt: string, more: Partial<TurnInput> = {}) =>
    collect(
      run({
        repos: [{ name: "shop-web", path: "/shop-web" }],
        prompt,
        onContinue: (next) => {
          continued.push(next);
          return true;
        },
        ...more,
      }),
    );
  /** A first turn that leaves a server running. */
  const withServer = async (more?: Partial<TurnInput>) => {
    const first = turn("start it", more);
    await vi.waitFor(() => expect(claude.processes[0]?.sent).toHaveLength(1));
    claude.processes[0]?.print(init, tasks(SERVER), text("Started."), result);
    return first;
  };
  return { ...claude, turn, withServer, continued };
}

const requests = (process?: { sent: { request?: { subtype: string } }[] }) =>
  process?.sent.flatMap((s) => (s.request ? [s.request] : []));

describe("a Claude with a command left running", () => {
  it("ends the turn at the answer, and takes the next message in the same process", async () => {
    const { processes, withServer, turn } = setUp();
    const first = await withServer();
    expect(texts(first)).toEqual(["Started."]);
    expect(first.at(-1)).toMatchObject({ type: "done", reason: "completed" });

    const second = turn("and now?", { resumeSessionId: "sess-1" });
    await vi.waitFor(() => expect(processes[0]?.sent).toHaveLength(2));
    processes[0]?.print(init, text("Still up."), result);
    expect(texts(await second)).toEqual(["Still up."]);
    expect(processes).toHaveLength(1);
    expect(processes[0]?.closed).toBe(false);
  });

  it("closes with the turn when nothing is running", async () => {
    const { processes, turn } = setUp();
    const events = turn("hi");
    processes[0]?.print(init, text("Hello."), result);
    expect(texts(await events)).toEqual(["Hello."]);
    expect(processes[0]?.closed).toBe(true);
  });

  it("goes on by itself to report on one that ended, then closes", async () => {
    const { processes, withServer, continued } = setUp();
    await withServer();
    processes[0]?.print(tasks(), init, text("The build passed."), report);
    await vi.waitFor(() => expect(continued).toHaveLength(1));
    expect(continued[0]?.sessionId).toBe("sess-1");
    expect(texts(await collect((continued[0] as Continuation).events))).toEqual([
      "The build passed.",
    ]);
    expect(processes[0]?.closed).toBe(true);
  });

  it("closes when the last one is stopped and Claude has nothing to say", async () => {
    const { processes, withServer, continued } = setUp();
    await withServer();
    processes[0]?.print(tasks());
    await vi.waitFor(() => expect(processes[0]?.closed).toBe(true));
    expect(continued).toEqual([]);
  });

  it("keeps it running when the turn is interrupted", async () => {
    const { processes, withServer, turn } = setUp();
    await withServer();
    const controller = new AbortController();
    const second = turn("long", { resumeSessionId: "sess-1", signal: controller.signal });
    await vi.waitFor(() => expect(processes[0]?.sent).toHaveLength(2));
    controller.abort();
    await vi.waitFor(() => expect(requests(processes[0])).toEqual([{ subtype: "interrupt" }]));
    processes[0]?.print({ ...result, subtype: "error_during_execution", is_error: true });
    expect(await second).toEqual([{ type: "done", reason: "interrupted" }]);
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(processes[0]).toMatchObject({ closed: false, signals: [] });
  });

  it("never sends a message that was stopped at once", async () => {
    const { processes, withServer, turn } = setUp();
    await withServer();
    const events = await turn("go", { resumeSessionId: "sess-1", signal: AbortSignal.abort() });
    expect(events).toEqual([{ type: "done", reason: "interrupted" }]);
    expect(processes[0]?.sent).toHaveLength(1);
    expect(processes[0]?.closed).toBe(false);
  });

  it("switches model, effort and mode without starting again", async () => {
    const { processes, withServer, turn } = setUp();
    await withServer({ model: "haiku" });
    const second = turn("go", {
      resumeSessionId: "sess-1",
      model: "sonnet",
      effort: "high",
      permission: "auto_edit",
    });
    await vi.waitFor(() => expect(processes[0]?.sent).toHaveLength(5));
    expect(requests(processes[0])).toEqual([
      { subtype: "set_model", model: "sonnet" },
      { subtype: "apply_flag_settings", settings: { effortLevel: "high" } },
      { subtype: "set_permission_mode", mode: "acceptEdits" },
    ]);
    processes[0]?.print(init, result);
    await second;
  });

  it.each([
    ["Claude refuses the change", { model: "sonnet" }],
    ["full access is turned on", { permission: "full_access" as const }],
    ["the repos changed", { repos: [{ name: "shop-api", path: "/shop-api" }] }],
  ])("starts again when %s", async (_why, change) => {
    const { processes, withServer, turn } = setUp({ refuses: ["set_model"] });
    await withServer();
    const second = turn("go", { resumeSessionId: "sess-1", ...change });
    await vi.waitFor(() => expect(processes).toHaveLength(2));
    expect(processes[0]?.closed).toBe(true);
    expect(processes[1]?.args).toContain("--resume");
    processes[1]?.print(init, text("Back."), result);
    expect(texts(await second)).toEqual(["Back."]);
  });
});

describe("a Claude waiting on sub-agents", () => {
  it("keeps the turn open until it has reported on them", async () => {
    const { processes, turn } = setUp();
    const events = turn("check both");
    processes[0]?.print(init, tasks(AGENT), text("Started one."), result);
    processes[0]?.print(tasks(), init, text("It found nothing."), report);
    expect(texts(await events)).toEqual(["Started one.", "It found nothing."]);
  });

  it("stops them when the turn is interrupted", async () => {
    const { processes, turn } = setUp();
    const controller = new AbortController();
    const events = turn("check both", { signal: controller.signal });
    processes[0]?.print(init, tasks(AGENT), text("Started one."), result);
    await new Promise((resolve) => setTimeout(resolve, 5));
    controller.abort();
    await vi.waitFor(() =>
      expect(requests(processes[0])).toContainEqual({ subtype: "stop_task", task_id: "agent" }),
    );
    processes[0]?.print(tasks());
    expect((await events).at(-1)).toEqual({ type: "done", reason: "interrupted" });
  });
});
