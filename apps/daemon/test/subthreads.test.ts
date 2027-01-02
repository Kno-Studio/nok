import { appendFileSync } from "node:fs";
import { join } from "node:path";
import type { ThreadPush, UnsequencedPush } from "@nok/contracts";
import { describe, expect, it, vi } from "vitest";
import type { RunTurn, Subagent, SubagentHandle } from "../src/adapters/types.ts";
import { createThreadManager } from "../src/orchestrator/threads.ts";
import { gitRepo } from "./helpers/git-repo.ts";
import { historyOf } from "./helpers/history.ts";

const SUBAGENT: Subagent = { toolCallId: "call_1", title: "Check auth", prompt: "Check the auth." };

/** A main thread whose agent starts one sub-agent, then works until it's stopped. */
async function setUp({ stop, repo }: { stop?: () => void; repo?: string } = {}) {
  const published: UnsequencedPush[] = [];
  let handle: SubagentHandle | undefined;
  const runTurn: RunTurn = async function* (input) {
    handle = input.startSubagent?.({ ...SUBAGENT, stop });
    await new Promise((resolve) => input.signal?.addEventListener("abort", resolve));
    yield { type: "done", reason: "interrupted" };
  };
  const threads = createThreadManager({
    runTurn,
    publish: (msg) => published.push(msg),
    reposFor: () => (repo ? [{ name: "shop-api", path: repo }] : []),
  });
  const mainId = threads.start("go", "sp_1");
  const parentPush = () => published.find((m) => m.kind === "thread_parent");
  await vi.waitFor(() => expect(parentPush()).toBeDefined());
  const childId = parentPush()?.threadId as string;
  const statuses = (id: string) =>
    published.flatMap((m) => (m.kind === "thread_status" && m.threadId === id ? [m.status] : []));
  await vi.waitFor(() => expect(statuses(childId)).toEqual(["running"]));
  return { threads, published, mainId, childId, statuses, handle: handle as SubagentHandle };
}

describe("sub-threads", () => {
  it("gives a sub-agent its own thread, with its prompt, events and end", async () => {
    const { published, mainId, childId, statuses, handle } = await setUp();
    handle.push({ type: "message", messageId: "m1", role: "assistant", text: "All good." });
    handle.push({ type: "done", reason: "completed" });
    await vi.waitFor(() => expect(statuses(childId)).toEqual(["running", "idle"]));

    const own = published.filter((m) => m.threadId === childId);
    expect(own[0]).toMatchObject({ parentId: mainId, toolCallId: "call_1", canStop: false });
    expect(
      own.flatMap((m) => (m.kind === "event" && "text" in m.event ? [m.event.text] : [])),
    ).toEqual(["Check the auth.", "All good."]);
    expect(own.find((m) => m.kind === "thread_renamed")).toMatchObject({ title: "Check auth" });
    expect(statuses(mainId)).toEqual(["running"]);
  });

  it("asks for approval on the sub-thread, after the call it's about", async () => {
    const { threads, published, childId, statuses, handle } = await setUp();
    const input = { command: "ls" };
    handle.push({
      type: "tool_call",
      toolCallId: "t1",
      name: "Bash",
      input,
      parentToolUseId: null,
    });
    const answer = handle.requestApproval({ toolName: "Bash", input, toolCallId: "t1" });
    await vi.waitFor(() => expect(statuses(childId).at(-1)).toBe("waiting"));

    const asked = published.find((m) => m.kind === "approval_requested");
    expect(asked?.threadId).toBe(childId);
    if (asked?.kind === "approval_requested")
      threads.approve(childId, asked.approval.id, { decision: "allow" });
    expect(await answer).toEqual({ allow: true });
  });

  it("stops with the main thread, and alone only if its agent can", async () => {
    const stop = vi.fn();
    const able = await setUp({ stop });
    able.threads.interrupt(able.childId);
    expect(stop).toHaveBeenCalledTimes(1);
    expect(able.statuses(able.mainId)).toEqual(["running"]);

    const stopWithMain = vi.fn();
    const main = await setUp({ stop: stopWithMain });
    main.threads.interrupt(main.mainId);
    expect(stopWithMain).toHaveBeenCalledTimes(1);

    const unable = await setUp();
    expect(() => unable.threads.interrupt(unable.childId)).toThrow("Stop that instead");
  });

  it("takes no messages, and is deleted with its main thread once idle", async () => {
    const { threads, published, mainId, childId, statuses, handle } = await setUp();
    expect(() => threads.send(childId, "hi")).toThrow("main thread");
    threads.interrupt(mainId);
    await vi.waitFor(() => expect(statuses(mainId).at(-1)).toBe("idle"));
    expect(() => threads.delete(mainId)).toThrow("still working");
    handle.push({ type: "done", reason: "completed" });
    await vi.waitFor(() => expect(statuses(childId).at(-1)).toBe("idle"));
    threads.delete(mainId);
    expect(published.slice(-2)).toEqual([
      { kind: "thread_deleted", threadId: childId },
      { kind: "thread_deleted", threadId: mainId },
    ]);
  });

  it("counts a sub-thread's edits as its main thread's too", async () => {
    const repo = gitRepo({ "a.ts": "one\n" });
    const { threads, published, mainId, childId, statuses, handle } = await setUp({ repo });
    const call = { type: "tool_call", toolCallId: "t1", name: "Bash", input: {} } as const;
    handle.push({ ...call, parentToolUseId: null });
    await vi.waitFor(() =>
      expect(published.some((m) => m.kind === "event" && m.event.type === "tool_call")).toBe(true),
    );
    appendFileSync(join(repo, "a.ts"), "two\n");
    handle.push({
      type: "tool_result",
      toolCallId: "t1",
      output: "",
      isError: false,
      denied: false,
    });
    handle.push({ type: "done", reason: "completed" });
    await vi.waitFor(() => expect(statuses(childId).at(-1)).toBe("idle"));
    for (const id of [childId, mainId]) {
      const [changes] = await threads.changes(id);
      expect(changes?.files).toMatchObject([{ path: "a.ts", byThread: true }]);
    }
  });

  it("keeps its place after a restart, ending what was running", async () => {
    const { published, mainId, childId } = await setUp();
    const history = published.map((m, i) => ({ ...m, seq: i + 1 })) as ThreadPush[];
    const after: UnsequencedPush[] = [];
    const later = createThreadManager({ publish: (m) => after.push(m) });
    later.restore(historyOf(history));
    const failed = after.flatMap((m) => (m.kind === "thread_status" ? [m.threadId] : []));
    expect(failed.sort()).toEqual([mainId, childId].sort());
    expect(() => later.send(childId, "hi")).toThrow("main thread");
  });
});
