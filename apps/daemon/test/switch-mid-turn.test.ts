import type { AgentEvent, AgentId, ThreadPush, UnsequencedPush } from "@nok/contracts";
import { describe, expect, it, vi } from "vitest";
import type { RunTurn, TurnInput } from "../src/adapters/types.ts";
import { createThreadManager } from "../src/orchestrator/threads.ts";
import { historyOf } from "./helpers/history.ts";

const started = (agent: AgentId): AgentEvent => ({
  type: "session_started",
  provider: agent,
  sessionId: `${agent}-1`,
});
const says = (text: string): AgentEvent => ({
  type: "message",
  messageId: text,
  role: "assistant",
  text,
});
const done = (reason: "completed" | "interrupted" | "failed" = "completed"): AgentEvent => ({
  type: "done",
  reason,
});

/** An agent that says only what the test tells it to, when it's told to. */
function puppet() {
  const inputs: TurnInput[] = [];
  let queue: AgentEvent[] = [];
  let wake = () => {};
  const run: RunTurn = async function* (input) {
    inputs.push(input);
    while (true) {
      const event = queue.shift();
      if (!event) {
        await new Promise<void>((resolve) => {
          wake = resolve;
        });
        continue;
      }
      yield event;
      if (event.type === "done") return;
    }
  };
  const emit = (...events: AgentEvent[]) => {
    queue = [...queue, ...events];
    wake();
  };
  return { run, inputs, emit };
}

function setup(history: UnsequencedPush[] = []) {
  const published: UnsequencedPush[] = [];
  const agents = { claude: puppet(), codex: puppet(), antigravity: puppet() };
  const threads = createThreadManager({
    adapters: {
      claude: agents.claude.run,
      codex: agents.codex.run,
      antigravity: agents.antigravity.run,
    },
    publish: (msg) => published.push(msg),
  });
  if (history.length > 0) {
    threads.restore(historyOf(history.map((push, i) => ({ ...push, seq: i + 1 }) as ThreadPush)));
  }
  const status = () => published.findLast((p) => p.kind === "thread_status")?.status;
  const settled = (as = "idle") => vi.waitFor(() => expect(status()).toBe(as));
  const asked = (agent: keyof typeof agents, times = 1) =>
    vi.waitFor(() => expect(agents[agent].inputs).toHaveLength(times));
  return { threads, published, settled, asked, ...agents };
}

/** A thread whose first Claude turn is waiting to begin. */
async function working() {
  const t = setup();
  const id = t.threads.start("Fix the header", "sp_1", "local", "opus");
  await t.asked("claude");
  return { ...t, id };
}

describe("switching agents while one is working", () => {
  it("lets the turn finish as its own agent, then hands over", async () => {
    const { threads, id, published, claude, codex, settled, asked } = await working();
    threads.setModel(id, "gpt-6-luna", "codex");
    expect(published).toContainEqual({
      kind: "thread_agent",
      threadId: id,
      agent: "codex",
      from: "claude",
    });
    claude.emit(started("claude"), says("Fixed."), done());
    await settled();

    threads.send(id, "Now the footer");
    await asked("codex");
    expect(codex.inputs[0]?.resumeSessionId).toBeUndefined();
    expect(codex.inputs[0]?.model).toBe("gpt-6-luna");
    expect(codex.inputs[0]?.prompt).toContain("This thread ran on Claude until now");
    expect(codex.inputs[0]?.prompt).toContain("Claude: Fixed.");
  });

  it("keeps the model the turn was sent with", async () => {
    const t = setup();
    const id = t.threads.start("Fix the header", "sp_1", "local", "opus");
    t.threads.setModel(id, "gpt-6-luna", "codex");
    await t.asked("claude");
    expect(t.claude.inputs[0]?.model).toBe("opus");
    expect(t.codex.inputs).toEqual([]);
  });

  it("goes on in the same session when switched back before the turn ends", async () => {
    const { threads, id, claude, settled, asked } = await working();
    threads.setModel(id, "default", "codex");
    claude.emit(started("claude"));
    threads.setModel(id, "opus", "claude");
    claude.emit(says("Fixed."), done());
    await settled();
    threads.send(id, "Now the footer");
    await asked("claude", 2);
    expect(claude.inputs[1]?.resumeSessionId).toBe("claude-1");
    expect(claude.inputs[1]?.prompt).toBe("Now the footer");
  });

  it("goes back to the finished turn's session when switched back after it", async () => {
    const { threads, id, claude, settled, asked } = await working();
    threads.setModel(id, "default", "codex");
    claude.emit(started("claude"), says("Fixed."), done());
    await settled();
    threads.setModel(id, "opus", "claude");
    threads.send(id, "Now the footer");
    await asked("claude", 2);
    expect(claude.inputs[1]?.resumeSessionId).toBe("claude-1");
    expect(claude.inputs[1]?.prompt).toBe("Now the footer");
  });

  it("hands over once, to the last of several choices", async () => {
    const { threads, id, claude, codex, antigravity, settled, asked } = await working();
    threads.setModel(id, "default", "codex");
    claude.emit(started("claude"));
    threads.setModel(id, "default", "antigravity");
    claude.emit(says("Fixed."), done());
    await settled();
    threads.send(id, "Now the footer");
    await asked("antigravity");
    expect(codex.inputs).toEqual([]);
    expect(antigravity.inputs[0]?.resumeSessionId).toBeUndefined();
    expect(antigravity.inputs[0]?.prompt).toContain("This thread ran on Claude until now");
  });

  it.each([
    ["interrupted", "idle"],
    ["failed", "failed"],
  ] as const)("hands over after an %s turn", async (reason, as) => {
    const { threads, id, claude, codex, settled, asked } = await working();
    threads.setModel(id, "default", "codex");
    claude.emit(started("claude"), done(reason));
    await settled(as);
    threads.send(id, "Try again");
    await asked("codex");
    expect(codex.inputs[0]?.resumeSessionId).toBeUndefined();
    expect(codex.inputs[0]?.prompt).toContain("User: Fix the header");
  });

  it("doesn't make the next agent wait for a limit it didn't hit", async () => {
    const { threads, id, published, claude, settled } = await working();
    threads.setModel(id, "default", "codex");
    const limit = { status: "limited" as const, window: "5-hour", usedPercent: 100, resetsAt: 9 };
    const error: AgentEvent = { type: "error", message: "You've hit your limit." };
    claude.emit(started("claude"), { type: "rate_limit", ...limit }, error, done("failed"));
    await settled("failed");
    expect(published).toContainEqual({ kind: "event", threadId: id, event: error });
  });

  it("waits for a turn the agent started by itself", async () => {
    const { threads, id, claude, codex, settled, asked } = await working();
    claude.emit(started("claude"), says("Started."), done());
    await settled();
    const more = puppet();
    const events = more.run({} as TurnInput);
    const goOn = claude.inputs[0]?.onContinue;
    expect(goOn?.({ sessionId: "claude-1", events, interrupt() {} })).toBe(true);
    threads.setModel(id, "default", "codex");
    more.emit(started("claude"), says("The build passed."), done());
    await settled();
    expect(goOn?.({ sessionId: "claude-1", events, interrupt() {} })).toBe(false);

    threads.send(id, "Ship it");
    await asked("codex");
    expect(codex.inputs[0]?.resumeSessionId).toBeUndefined();
    expect(codex.inputs[0]?.prompt).toContain("Claude: The build passed.");
  });

  it("gives what the user ran meanwhile to the new agent", async () => {
    const { threads, id, claude, codex, asked } = await working();
    threads.setModel(id, "default", "codex");
    threads.report(id, "The tests passed.");
    claude.emit(started("claude"), says("Fixed."), done());
    await asked("codex");
    expect(codex.inputs[0]?.resumeSessionId).toBeUndefined();
    expect(codex.inputs[0]?.prompt).toMatch(/<nok-handoff>[\s\S]*The tests passed\.$/);
  });

  it("starts a sub-agent's thread with the agent and model that started it", async () => {
    const { threads, id, published, claude } = await working();
    threads.setModel(id, "gpt-6-luna", "codex");
    claude.inputs[0]?.startSubagent?.({ toolCallId: "t1", title: "Look", prompt: "Look" } as never);
    const child = published.find((p) => p.kind === "thread_parent")?.threadId;
    const of = (kind: string) => published.find((p) => p.kind === kind && p.threadId === child);
    expect(of("thread_agent")).toMatchObject({ agent: "claude" });
    expect(of("thread_model")).toMatchObject({ model: "opus" });
  });

  it("forks a working thread for the agent chosen next", async () => {
    const { threads, id, published, claude, codex, settled, asked } = await working();
    claude.emit(started("claude"), says("Fixed."), done());
    await settled();
    threads.send(id, "Now the footer");
    await asked("claude", 2);
    threads.setModel(id, "default", "codex");
    const last = published.findLast((p) => p.kind === "event" && p.event.type === "message");
    const messageId = (last as { event: { messageId: string } }).event.messageId;
    const fork = threads.fork(id, messageId);
    threads.send(fork, "The sidebar instead");
    await asked("codex");
    expect(codex.inputs[0]?.resumeSessionId).toBeUndefined();
    expect(codex.inputs[0]?.prompt).toContain("Claude: Fixed.");
  });

  it("hands over the same way after a restart", async () => {
    const before = await working();
    before.threads.setModel(before.id, "default", "codex");
    before.claude.emit(started("claude"), says("Fixed."), done());
    await before.settled();

    const { threads, codex, asked } = setup(before.published);
    threads.send(before.id, "Now the footer");
    await asked("codex");
    expect(codex.inputs[0]?.resumeSessionId).toBeUndefined();
    expect(codex.inputs[0]?.prompt).toContain("Claude: Fixed.");
  });

  it("hands over when the daemon stopped during the turn, however often it restarts", async () => {
    const before = await working();
    before.threads.setModel(before.id, "default", "codex");
    before.claude.emit(started("claude"), says("Half done."));
    await vi.waitFor(() =>
      expect(before.published.at(-1)).toMatchObject({ event: { text: "Half done." } }),
    );

    const once = setup(before.published);
    const { threads, codex, asked } = setup([...before.published, ...once.published]);
    threads.send(before.id, "Go on");
    await asked("codex");
    expect(codex.inputs[0]?.resumeSessionId).toBeUndefined();
    expect(codex.inputs[0]?.prompt).toContain("Claude: Half done.");
  });
});
