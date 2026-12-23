import type { AgentEvent, UnsequencedPush } from "@nok/contracts";
import { describe, expect, it, vi } from "vitest";
import type { RunTurn, TurnInput } from "../src/adapters/types.ts";
import { createThreadManager } from "../src/orchestrator/threads.ts";

const says = (text: string): AgentEvent[] => [
  { type: "session_started", provider: "claude", sessionId: "s1" },
  { type: "message", messageId: text, role: "assistant", text },
  { type: "done", reason: "completed", checkpoint: `after ${text}` },
];

async function* play(events: AgentEvent[]) {
  yield* events;
}

/** A thread whose first turn took 10 seconds and is over. */
async function setUp() {
  const published: UnsequencedPush[] = [];
  const closed: string[] = [];
  let input: TurnInput | undefined;
  let clock = 0;
  const runTurn: RunTurn = async function* (turn) {
    input = turn;
    clock += 10_000;
    yield* says("Started.");
  };
  const threads = createThreadManager({
    runTurn,
    publish: (msg) => published.push(msg),
    closeTerminals: (id) => closed.push(id),
    now: () => clock,
  });
  const id = threads.start("build it", "sp_1");
  const statuses = () => published.flatMap((m) => (m.kind === "thread_status" ? [m] : []));
  await vi.waitFor(() => expect(statuses().at(-1)?.status).toBe("idle"));
  const goOn = (events = play(says("It passed.")), interrupt = () => {}) =>
    (input as TurnInput).onContinue?.({ sessionId: "s1", events, interrupt });
  return { threads, id, published, statuses, closed, goOn, pass: (ms: number) => (clock += ms) };
}

describe("an agent that goes on by itself", () => {
  it("adds to its last turn, without a message from the user", async () => {
    const { published, statuses, goOn, pass } = await setUp();
    pass(60_000);
    expect(goOn()).toBe(true);
    // The minute in between isn't work.
    expect(statuses().at(-1)).toMatchObject({ status: "running", turnStartedAt: 60_000 });
    await vi.waitFor(() => expect(statuses().at(-1)?.status).toBe("idle"));
    expect(statuses().at(-1)?.workedMs).toBe(10_000);
    const messages = published.flatMap((m) =>
      m.kind === "event" && m.event.type === "message" ? [m.event.text] : [],
    );
    expect(messages).toEqual(["build it", "Started.", "It passed."]);
  });

  it("can be stopped like any turn", async () => {
    const { threads, id, goOn } = await setUp();
    const interrupt = vi.fn();
    const forever = (async function* (): AsyncIterable<AgentEvent> {
      await new Promise(() => {});
    })();
    goOn(forever as ReturnType<typeof play>, interrupt);
    threads.interrupt(id);
    expect(interrupt).toHaveBeenCalledOnce();
  });

  it("is turned down once the thread went back or is gone", async () => {
    const { threads, id, published, closed, goOn } = await setUp();
    const second = await setUp();
    const first = published.find((m) => m.kind === "event" && m.event.type === "message");
    const messageId =
      first?.kind === "event" && "messageId" in first.event ? first.event.messageId : "";
    threads.rewind(id, messageId);
    expect(goOn()).toBe(false);

    second.threads.delete(second.id);
    expect(second.goOn()).toBe(false);
    expect(second.closed).toEqual([second.id]);
    expect(closed).toEqual([]);
  });
});
