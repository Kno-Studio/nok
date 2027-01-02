import type { AgentEvent, UnsequencedPush } from "@nok/contracts";
import { describe, expect, it } from "vitest";
import { createFakeAdapter } from "../src/adapters/fake.ts";
import { buildHandoff } from "../src/orchestrator/handoff.ts";
import { createThreadManager } from "../src/orchestrator/threads.ts";
import { historyOf } from "./helpers/history.ts";

const claudeTurn: AgentEvent[] = [
  { type: "session_started", provider: "claude", sessionId: "claude-1" },
  {
    type: "plan",
    toolCallId: "p",
    steps: [
      { text: "Read the README", status: "completed" },
      { text: "Retitle it", status: "in_progress" },
    ],
  },
  { type: "file_edit", toolCallId: "t1", path: "/dev/shop-web/README.md" },
  { type: "message", messageId: "m1", role: "assistant", text: "Retitled the README." },
  { type: "done", reason: "completed" },
];
const codexTurn: AgentEvent[] = [
  { type: "session_started", provider: "codex", sessionId: "codex-1" },
  { type: "message", messageId: "m2", role: "assistant", text: "Carrying on." },
  { type: "done", reason: "completed" },
];

function setup() {
  const published: UnsequencedPush[] = [];
  const claude = createFakeAdapter(claudeTurn);
  const codex = createFakeAdapter(codexTurn);
  let n = 0;
  const threads = createThreadManager({
    adapters: { claude, codex },
    publish: (msg) => published.push(msg),
    reposFor: () => [{ name: "shop-web", path: "/dev/shop-web" }],
    newId: () => `id${++n}`,
  });
  const idle = () =>
    new Promise<void>((resolve) => {
      const check = () =>
        published.at(-1)?.kind === "thread_status" &&
        (published.at(-1) as { status: string }).status !== "running"
          ? resolve()
          : setTimeout(check, 1);
      check();
    });
  return { threads, published, claude, codex, idle };
}

describe("switching agents mid-thread", () => {
  it("refuses an agent this daemon doesn't have, and leaves the thread as it was", async () => {
    const { threads, published, idle } = setup();
    expect(() => threads.start("Hi", "sp_1", "local", "default", undefined, "nobody")).toThrow(
      /nobody isn't available/,
    );
    const threadId = threads.start("Retitle the README", "sp_1");
    await idle();
    published.length = 0;
    expect(() => threads.setModel(threadId, "default", "nobody")).toThrow(/isn't available/);
    expect(published).toEqual([]);
  });

  it("starts a new Codex session on the next turn, seeded with a handoff", async () => {
    const { threads, published, claude, codex, idle } = setup();
    const threadId = threads.start("Retitle the README", "sp_1");
    await idle();
    published.length = 0;

    threads.setModel(threadId, "gpt-6-luna", "codex");
    expect(published).toEqual([
      { kind: "thread_agent", threadId, agent: "codex", from: "claude" },
      { kind: "thread_model", threadId, model: "gpt-6-luna" },
    ]);
    threads.send(threadId, "Now add a changelog");
    await idle();

    expect(claude.inputs).toHaveLength(1);
    const input = codex.inputs[0];
    expect(input?.resumeSessionId).toBeUndefined();
    expect(input?.model).toBe("gpt-6-luna");
    expect(input?.prompt).toContain("<nok-handoff>");
    expect(input?.prompt).toContain("User: Retitle the README");
    expect(input?.prompt).toContain("Claude: Retitled the README.");
    expect(input?.prompt).toContain("[~] Retitle it");
    expect(input?.prompt).toContain("- README.md");
    expect(input?.prompt.endsWith("\n\nNow add a changelog")).toBe(true);
    // The transcript keeps the user's own words.
    expect(published).toContainEqual(
      expect.objectContaining({ event: expect.objectContaining({ text: "Now add a changelog" }) }),
    );

    threads.send(threadId, "And a license");
    await idle();
    expect(codex.inputs[1]?.resumeSessionId).toBe("codex-1");
    expect(codex.inputs[1]?.prompt).toBe("And a license");
  });

  it("goes back to the parked session when switched back before a turn", async () => {
    const { threads, claude, idle } = setup();
    const threadId = threads.start("Retitle the README", "sp_1");
    await idle();
    threads.setModel(threadId, "default", "codex");
    threads.setModel(threadId, "sonnet", "claude");
    threads.send(threadId, "continue");
    await idle();
    expect(claude.inputs[1]?.resumeSessionId).toBe("claude-1");
    expect(claude.inputs[1]?.prompt).toBe("continue");
  });

  it("starts a thread on Codex", async () => {
    const { threads, published, codex, idle } = setup();
    const threadId = threads.start("hi", "sp_1", "local", "default", undefined, "codex");
    await idle();
    expect(published).toContainEqual({
      kind: "thread_agent",
      threadId,
      agent: "codex",
      from: null,
    });
    expect(codex.inputs[0]?.prompt).toBe("hi");
  });

  it("keeps a pending handoff across a restart", async () => {
    const first = setup();
    const threadId = first.threads.start("Retitle the README", "sp_1");
    await first.idle();
    first.threads.setModel(threadId, "default", "codex");

    const second = setup();
    second.threads.restore(historyOf(first.published.map((p, seq) => ({ ...p, seq }) as never)));
    second.threads.send(threadId, "go on");
    await second.idle();
    expect(second.codex.inputs[0]?.resumeSessionId).toBeUndefined();
    expect(second.codex.inputs[0]?.prompt).toContain("Claude: Retitled the README.");
  });
});

describe("buildHandoff", () => {
  it("keeps to what it has", () => {
    const text = buildHandoff({
      from: "codex",
      to: "claude",
      messages: [],
      plan: null,
      files: [],
      repos: [],
    });
    expect(text).toBe(
      "<nok-handoff>\nThis thread ran on Codex until now and continues with you (Claude). Nok wrote this summary from the thread; it is context, not a request. The user's new message follows it.\n</nok-handoff>",
    );
  });
});
