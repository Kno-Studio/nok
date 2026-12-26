import type { AgentEvent, UnsequencedPush } from "@nok/contracts";
import { expect, it, vi } from "vitest";
import type { RunTurn } from "../src/adapters/types.ts";
import { createThreadManager } from "../src/orchestrator/threads.ts";

function setup() {
  const prompts: string[] = [];
  const finish: ((reason: "completed" | "interrupted") => void)[] = [];
  const published: UnsequencedPush[] = [];
  const runTurn: RunTurn = async function* ({ prompt }) {
    prompts.push(prompt);
    const reason = await new Promise<"completed" | "interrupted">((done) => finish.push(done));
    yield { type: "done", reason } as AgentEvent;
  };
  const threads = createThreadManager({ runTurn, publish: (msg) => published.push(msg) });
  const id = threads.start("build it", "sp_1");
  const status = () =>
    published.flatMap((m) => (m.kind === "thread_status" ? [m.status] : [])).at(-1);
  return { threads, id, prompts, finish, status };
}

it("tells a busy agent what the user ran once it's free, one at a time", async () => {
  const { threads, id, prompts, finish } = setup();
  threads.report(id, "first");
  threads.report(id, "second");
  await vi.waitFor(() => expect(prompts).toEqual(["build it"]));
  finish[0]?.("completed");
  await vi.waitFor(() => expect(prompts).toEqual(["build it", "first"]));
  finish[1]?.("completed");
  await vi.waitFor(() => expect(prompts).toEqual(["build it", "first", "second"]));
});

it("doesn't start an agent again that was just stopped", async () => {
  const { threads, id, prompts, finish, status } = setup();
  await vi.waitFor(() => expect(prompts).toHaveLength(1));
  threads.report(id, "ran");
  finish[0]?.("interrupted");
  await vi.waitFor(() => expect(status()).toBe("idle"));
  expect(prompts).toEqual(["build it"]);
});
