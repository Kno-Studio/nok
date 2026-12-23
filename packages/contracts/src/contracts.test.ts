import { describe, expect, it } from "vitest";
import {
  AgentEvent,
  AgentId,
  agentName,
  alwaysAllowRule,
  ClientRequest,
  ServerMessage,
} from "./index.ts";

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

describe("thread modes and changes", () => {
  it("starts threads in local mode unless asked for a worktree", () => {
    const start = (params: unknown) =>
      ClientRequest.parse({ id: "1", method: "thread.start", params });
    expect(start({ spaceId: "sp", prompt: "fix" })).toMatchObject({ params: { mode: "local" } });
    expect(start({ spaceId: "sp", prompt: "fix", mode: "worktree" })).toMatchObject({
      params: { mode: "worktree" },
    });
    expect(() => start({ spaceId: "sp", prompt: "fix", mode: "cloud" })).toThrow();
  });

  it("pushes a change list per repo", () => {
    const msg = ServerMessage.parse({
      kind: "thread_changes",
      seq: 3,
      threadId: "th_1",
      repos: [
        {
          name: "api",
          branch: "main",
          files: [
            {
              path: "a.ts",
              status: "modified",
              additions: 1,
              deletions: 0,
              patch: "",
              byThread: true,
            },
          ],
        },
      ],
    });
    expect(msg.kind).toBe("thread_changes");
  });

  it("needs a commit message", () => {
    const commit = (message: string) =>
      ClientRequest.safeParse({
        id: "1",
        method: "thread.commit",
        params: { threadId: "t", message },
      }).success;
    expect(commit("fix: a")).toBe(true);
    expect(commit("  ")).toBe(false);
  });
});

describe("agents", () => {
  it("accepts an agent it has no name for", () => {
    expect(AgentId.parse("antigravity")).toBe("antigravity");
    expect(agentName("some-agent")).toBe("some-agent");
    expect(agentName("constructor")).toBe("constructor");
    for (const id of ["", "Claude", "../x", "7"]) expect(AgentId.safeParse(id).success).toBe(false);
  });

  it("starts a thread on Claude unless told otherwise", () => {
    const req = ClientRequest.parse({
      id: "1",
      method: "thread.start",
      params: { spaceId: "sp_1", prompt: "hi" },
    });
    expect(req.method === "thread.start" && req.params.agent).toBe("claude");
  });

  it("switches agent through thread.model", () => {
    const req = ClientRequest.parse({
      id: "1",
      method: "thread.model",
      params: { threadId: "th_1", model: "gpt-6-luna", agent: "codex" },
    });
    expect(req.method === "thread.model" && req.params.agent).toBe("codex");
  });

  it("accepts a thread_agent push", () => {
    const msg = ServerMessage.parse({
      kind: "thread_agent",
      seq: 3,
      threadId: "th_1",
      agent: "codex",
      from: "claude",
    });
    expect(msg.kind).toBe("thread_agent");
  });
});

describe("messages with images", () => {
  const send = (params: unknown) =>
    ClientRequest.safeParse({ id: "1", method: "thread.send", params }).success;
  const image = `${"a".repeat(32)}.png`;

  it("takes text, images or both, but not neither", () => {
    expect(send({ threadId: "t", prompt: "hi" })).toBe(true);
    expect(send({ threadId: "t", prompt: "", images: [image] })).toBe(true);
    expect(send({ threadId: "t", prompt: "  " })).toBe(false);
  });

  it("takes only ids Nok made", () => {
    expect(send({ threadId: "t", prompt: "x", images: ["../../etc/passwd"] })).toBe(false);
    expect(send({ threadId: "t", prompt: "x", images: Array(9).fill(image) })).toBe(false);
  });
});

describe("alwaysAllowRule", () => {
  it("covers a command's family when what follows it can't change what it is", () => {
    expect(alwaysAllowRule("pnpm test src/a.test.ts")).toBe("prefix:pnpm test");
    expect(alwaysAllowRule("npm run build -- --watch")).toBe("prefix:npm run build");
    expect(alwaysAllowRule("git status --short")).toBe("prefix:git status");
  });

  it("covers only the command itself otherwise", () => {
    for (const command of [
      "pnpm test && rm -rf dist",
      "pnpm install left-pad",
      "pnpm exec tsc",
      "pnpm -r test",
      "npm run",
      "git push origin main",
      "git diff --output=notes.txt",
      "node build.mjs",
      "rm -rf dist",
    ]) {
      expect(alwaysAllowRule(command), command).toBe(command);
    }
  });
});
