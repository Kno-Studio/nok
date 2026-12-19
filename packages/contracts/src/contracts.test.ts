import { describe, expect, it } from "vitest";
import { AgentEvent, ClientRequest, ServerMessage } from "./index.ts";

describe("AgentEvent", () => {
  it("accepts a tool call", () => {
    const event = AgentEvent.parse({
      type: "tool_call",
      toolCallId: "t1",
      name: "Read",
      input: { file_path: "README.md" },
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
