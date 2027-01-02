import { mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AgentEvent, ThreadPush, UnsequencedPush } from "@nok/contracts";
import { beforeEach, describe, expect, it } from "vitest";
import { createFakeAdapter } from "../../src/adapters/fake.ts";
import { createEventStore } from "../../src/db/event-store.ts";
import { type Db, openDb } from "../../src/db/open.ts";
import { threadEvents, threads as threadsTable } from "../../src/db/schema.ts";
import { createPushLog } from "../../src/orchestrator/push-log.ts";
import { createThreadManager } from "../../src/orchestrator/threads.ts";

const image = (n: number) => `${String(n).repeat(32)}.png`;

const said = (threadId: string, messageId: string, text: string, images?: string[]) =>
  ({
    kind: "event",
    threadId,
    event: { type: "message", messageId, role: "user", text, ...(images && { images }) },
  }) satisfies UnsequencedPush;
const edited = (threadId: string, path: string) =>
  ({
    kind: "event",
    threadId,
    event: { type: "file_edit", toolCallId: "t1", path },
  }) satisfies UnsequencedPush;
const forked = (threadId: string, fromId: string, messageId: string) =>
  ({
    kind: "thread_forked",
    threadId,
    fromId,
    messageId,
    title: "Fork",
    plan: null,
    at: 1,
  }) satisfies UnsequencedPush;
const child = (threadId: string, parentId: string) =>
  ({
    kind: "thread_parent",
    threadId,
    parentId,
    toolCallId: "t1",
    canStop: true,
  }) satisfies UnsequencedPush;
const deleted = (threadId: string) =>
  ({ kind: "thread_deleted", threadId }) satisfies UnsequencedPush;

let db: Db;
let removed: string[];
const open = () => createPushLog(createEventStore(db), (ids) => removed.push(...ids));
const savedThreads = () =>
  db
    .select()
    .from(threadsTable)
    .all()
    .map((t) => t.id);
const savedRows = () => db.select().from(threadEvents).all();

beforeEach(() => {
  db = openDb(":memory:");
  removed = [];
});

describe("deleting a thread", () => {
  it("erases its events and leaves other threads alone", () => {
    const log = open();
    log.append(said("a", "m1", "secret"));
    log.append(said("b", "m2", "other"));
    log.append(deleted("a"));

    expect(savedThreads()).toEqual(["b"]);
    expect(savedRows().map((r) => r.threadId)).toEqual(["b"]);
    expect(log.snapshot().pushes.map((p) => p.threadId)).toEqual(["b"]);
  });

  it("leaves nothing to read in the database's files", () => {
    const dir = mkdtempSync(join(tmpdir(), "nok-erase-"));
    db = openDb(join(dir, "nok.db"));
    const onDisk = () =>
      readdirSync(dir).some((f) => readFileSync(join(dir, f)).includes("marker-7f3a"));
    const log = open();
    log.append(said("a", "m1", `marker-7f3a ${"x".repeat(20_000)}`));
    expect(onDisk()).toBe(true);
    log.append(deleted("a"));
    expect(onDisk()).toBe(false);
    db.$client.close();
  });

  it("cleans up threads an older version only hid", () => {
    const old = createEventStore(db);
    old.append({ ...said("a", "m1", "secret", [image(1)]), seq: 1 } as ThreadPush);
    old.append({ ...said("b", "m2", "other"), seq: 2 } as ThreadPush);
    old.append({ ...deleted("a"), seq: 3 } as ThreadPush);

    const log = open();
    expect(savedThreads()).toEqual(["b"]);
    expect(removed).toEqual([image(1)]);
    expect(log.append(said("b", "m3", "next"))?.seq).toBe(4);
  });

  it("erases events this version doesn't know", () => {
    const log = open();
    log.append(said("a", "m1", "secret"));
    db.insert(threadEvents)
      .values({ seq: 50, threadId: "a", push: '{"kind":"from_the_future"}', createdAt: 1 })
      .run();
    log.append(deleted("a"));
    expect(savedRows()).toEqual([]);
  });

  it("doesn't come back when something finishes late", () => {
    const log = open();
    log.append(said("a", "m1", "hi"));
    log.append(deleted("a"));
    log.append({ kind: "thread_committed", threadId: "a", commits: [] });
    expect(savedRows()).toEqual([]);
    expect(open().snapshot().pushes).toEqual([]);
  });

  it("tells clients about the delete, and nothing about the thread after it", () => {
    const log = open();
    const { seq } = log.append(said("a", "m1", "hi")) as ThreadPush;
    expect(log.append(deleted("a"))).toEqual({ ...deleted("a"), seq: seq + 1 });
    expect(log.append({ kind: "thread_committed", threadId: "a", commits: [] })).toBeNull();
  });

  it("removes its images, except those another thread uses", () => {
    const log = open();
    log.append(said("a", "m1", "look", [image(1), image(2)]));
    log.append(said("b", "m2", "look", [image(2)]));
    log.append(deleted("a"));
    expect(removed).toEqual([image(1)]);
  });
});

describe("numbering", () => {
  const delta = {
    kind: "event",
    threadId: "b",
    event: { type: "message_delta", messageId: "m9", text: "…" },
  } satisfies UnsequencedPush;

  it.each([
    ["the newest thread was deleted", deleted("a")],
    ["the last push wasn't saved", delta],
  ])("never goes back after a restart when %s", (_, last) => {
    const log = open();
    log.append(said("b", "m1", "one"));
    log.append(said("a", "m2", "two"));
    const before = log.append(last)?.seq as number;

    const again = open();
    expect(again.snapshot().seq).toBeGreaterThanOrEqual(before);
    expect(again.append(said("b", "m3", "three"))?.seq).toBeGreaterThan(before);
  });

  it("never goes back when many pushes weren't saved", () => {
    const log = open();
    let last = 0;
    for (let i = 0; i < 2_500; i++) last = log.append(delta)?.seq as number;
    expect(open().snapshot().seq).toBeGreaterThanOrEqual(last);
  });
});

describe("deleting a thread others are built from", () => {
  it("keeps what a fork was copied from until the fork is deleted", () => {
    const log = open();
    log.append(said("a", "m1", "shared", [image(1)]));
    log.append(said("a", "m2", "asked again"));
    log.append(forked("f", "a", "m2"));
    log.append(said("a", "m3", "after the fork", [image(2)]));
    log.append(deleted("a"));

    const text = JSON.stringify(savedRows());
    expect(text).toContain("shared");
    expect(text).not.toContain("after the fork");
    expect(removed).toEqual([image(2)]);

    log.append(deleted("f"));
    expect(savedRows()).toEqual([]);
    expect(savedThreads()).toEqual([]);
    expect(removed).toEqual([image(2), image(1)]);
  });

  it("follows forks of forks", () => {
    const log = open();
    log.append(said("a", "m1", "one"));
    log.append(said("a", "m2", "two"));
    log.append(forked("f", "a", "m2"));
    log.append(said("f", "m3", "three"));
    log.append(forked("g", "f", "m3"));
    log.append(deleted("a"));
    log.append(deleted("f"));
    expect(savedThreads()).toEqual(["a", "f", "g"]);
    log.append(deleted("g"));
    expect(savedThreads()).toEqual([]);
  });

  it("lets a fork go on after a restart", async () => {
    const turn: AgentEvent[] = [
      { type: "session_started", provider: "claude", sessionId: "s1" },
      { type: "message", messageId: "r1", role: "assistant", text: "Done." },
      { type: "done", reason: "completed" },
    ];
    const run = () => {
      const log = open();
      const adapter = createFakeAdapter(turn);
      const threads = createThreadManager({ runTurn: adapter, publish: (p) => log.append(p) });
      threads.restore(log.snapshot().pushes);
      const turns = (n: number) =>
        expect
          .poll(
            () =>
              log.snapshot().pushes.filter((p) => p.kind === "thread_status" && p.status === "idle")
                .length,
          )
          .toBe(n);
      return { log, adapter, threads, turns };
    };

    const first = run();
    const id = first.threads.start("first question", "sp_1");
    await first.turns(1);
    first.threads.send(id, "second question");
    await first.turns(2);
    const second = first.log
      .snapshot()
      .pushes.flatMap((p) =>
        p.kind === "event" && p.event.type === "message" && p.event.text === "second question"
          ? [p.event.messageId]
          : [],
      )[0] as string;
    const fork = first.threads.fork(id, second);
    first.threads.delete(id);

    const again = run();
    expect(() => again.threads.workspace(id)).toThrow();
    again.threads.send(fork, "third question");
    await expect.poll(() => again.adapter.inputs.length).toBe(1);
    expect(JSON.stringify(again.adapter.inputs[0])).toContain("first question");
  });

  it("keeps only the edited paths of a sub-thread while its parent lives", () => {
    const log = open();
    log.append(said("a", "m1", "go"));
    log.append(child("s", "a"));
    log.append(said("s", "m2", "secret"));
    log.append(edited("s", "/repo/a.ts"));
    log.append(deleted("s"));
    expect(
      log
        .snapshot()
        .pushes.filter((p) => p.threadId === "s")
        .map((p) => (p.kind === "event" ? p.event.type : p.kind)),
    ).toEqual(["thread_parent", "file_edit", "thread_deleted"]);

    log.append(deleted("a"));
    expect(savedRows()).toEqual([]);
  });
});
