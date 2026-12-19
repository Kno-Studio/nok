import { describe, expect, it } from "vitest";
import { AgentEvent, ClientRequest, ServerMessage } from "./index.ts";

describe("AgentEvent", () => {
  it("accepts a tool call", () => {
    const event = AgentEvent.parse({
      type: "tool_call",
      toolCallId: "t1",
      name: "Read",
      input: { file_path: "README.md" },
      parentToolUseId: null,
    });
    expect(event.type).toBe("tool_call");
  });

  it("rejects an unknown event type", () => {
    expect(AgentEvent.safeParse({ type: "telepathy" }).success).toBe(false);
  });
});

describe("ClientRequest", () => {
  it("accepts hello", () => {
    const req = ClientRequest.parse({ id: "1", method: "hello", params: { client: "web" } });
    expect(req.method).toBe("hello");
  });

  it("rejects a request without an id", () => {
    expect(ClientRequest.safeParse({ method: "ping", params: {} }).success).toBe(false);
  });
});

describe("thread RPCs", () => {
  it("rejects an empty prompt", () => {
    expect(
      ClientRequest.safeParse({
        id: "1",
        method: "thread.start",
        params: { spaceId: "sp_1", prompt: "   " },
      }).success,
    ).toBe(false);
  });

  it("accepts thread.send", () => {
    const req = ClientRequest.parse({
      id: "2",
      method: "thread.send",
      params: { threadId: "th_1", prompt: "go on" },
    });
    expect(req.method).toBe("thread.send");
  });
});

describe("ServerMessage", () => {
  it("accepts an event envelope", () => {
    const msg = ServerMessage.parse({
      kind: "event",
      seq: 1,
      threadId: "th_1",
      event: { type: "done", reason: "completed" },
    });
    expect(msg.kind).toBe("event");
  });
});

describe("approvals", () => {
  it("accepts thread.approve with allow or deny only", () => {
    const base = { id: "3", method: "thread.approve", params: { threadId: "t", approvalId: "a" } };
    expect(
      ClientRequest.safeParse({ ...base, params: { ...base.params, decision: "allow" } }).success,
    ).toBe(true);
    expect(
      ClientRequest.safeParse({ ...base, params: { ...base.params, decision: "always" } }).success,
    ).toBe(false);
  });

  it("carries approval pushes in ServerMessage", () => {
    const msg = ServerMessage.parse({
      kind: "approval_requested",
      seq: 2,
      threadId: "t",
      approval: {
        id: "a",
        toolName: "Edit",
        input: { file_path: "x" },
        toolCallId: null,
        requestedAt: 1,
      },
    });
    expect(msg.kind).toBe("approval_requested");
    expect(
      ServerMessage.safeParse({
        kind: "thread_status",
        seq: 3,
        threadId: "t",
        status: "waiting",
        turnStartedAt: 1,
      }).success,
    ).toBe(true);
  });
});

describe("space RPCs", () => {
  it("needs a name and at least one repo", () => {
    const create = (params: unknown) =>
      ClientRequest.safeParse({ id: "1", method: "space.create", params }).success;
    expect(create({ name: "Storefront", repoPaths: ["/a"] })).toBe(true);
    expect(create({ name: " ", repoPaths: ["/a"] })).toBe(false);
    expect(create({ name: "Storefront", repoPaths: [] })).toBe(false);
  });

  it("pushes the space list outside the thread log", () => {
    const msg = ServerMessage.parse({ kind: "spaces_changed", spaces: [] });
    expect(msg.kind).toBe("spaces_changed");
  });
});
