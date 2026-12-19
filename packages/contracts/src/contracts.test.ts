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
      ClientRequest.safeParse({ id: "1", method: "thread.start", params: { prompt: "   " } })
        .success,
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
      threadId: "th_1",
      event: { type: "done", reason: "completed" },
    });
    expect(msg.kind).toBe("event");
  });
});
