import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { UnsequencedPush as ThreadPush } from "@nok/contracts";
import { describe, expect, it } from "vitest";
import type { ApprovalDecision, ApprovalRequest } from "../../src/adapters/types.ts";
import { createThreadManager } from "../../src/orchestrator/threads.ts";
import {
  allowedInSession,
  noAllows,
  rememberForSession,
  rememberScopes,
} from "../../src/permissions/session.ts";
import { historyOf } from "../helpers/history.ts";

const repo = mkdtempSync(join(tmpdir(), "nok-session-"));
mkdirSync(join(repo, "src"));
const repos = [{ path: repo }];
const ask = (toolName: string, input: unknown): ApprovalRequest => ({
  toolName,
  input,
  toolCallId: null,
});
const edit = (path: string) => ask("Edit", { file_path: path });

describe("session allows", () => {
  const allowed = async (first: ApprovalRequest, next: ApprovalRequest) => {
    const allows = noAllows();
    rememberForSession(allows, first);
    return allowedInSession(allows, next, repos);
  };

  it("cover a command's family and nothing else", async () => {
    const test = ask("Bash", { command: "pnpm test" });
    expect(await allowed(test, ask("Bash", { command: "pnpm test src" }))).toBe(true);
    expect(await allowed(test, ask("Bash", { command: "rm -rf src" }))).toBe(false);
    expect(await allowed(test, ask("Bash", { command: "pnpm test && rm -rf src" }))).toBe(false);
    expect(await allowed(test, edit(join(repo, "src/a.ts")))).toBe(false);
  });

  it("cover edits in the thread's folders, but not hidden files or other folders", async () => {
    const first = edit(join(repo, "src/a.ts"));
    expect(await allowed(first, ask("Write", { file_path: join(repo, "b.ts") }))).toBe(true);
    expect(await allowed(first, edit(join(repo, ".env")))).toBe(false);
    expect(await allowed(first, edit("/etc/hosts"))).toBe(false);
    const patch = (...paths: string[]) =>
      ask("ApplyPatch", { file_path: paths[0], changes: paths.map((path) => ({ path })) });
    expect(await allowed(first, patch(join(repo, "a.ts"), join(repo, "b.ts")))).toBe(true);
    expect(await allowed(first, patch(join(repo, "a.ts"), "/etc/hosts"))).toBe(false);
  });

  it("cover one site or one tool of a server", async () => {
    const page = ask("WebFetch", { url: "https://docs.example.com/a" });
    expect(await allowed(page, ask("WebFetch", { url: "https://docs.example.com/b" }))).toBe(true);
    expect(await allowed(page, ask("WebFetch", { url: "https://example.org" }))).toBe(false);
    expect(await allowed(ask("mcp__db__read", {}), ask("mcp__db__read", { id: 1 }))).toBe(true);
    expect(await allowed(ask("mcp__db__read", {}), ask("mcp__db__drop", {}))).toBe(false);
  });

  it("are only offered where they would count", async () => {
    expect(await rememberScopes(ask("Bash", { command: "ls" }), repos)).toEqual([
      "session",
      "repo",
    ]);
    expect(await rememberScopes(edit(join(repo, "a.ts")), repos)).toEqual(["session"]);
    expect(await rememberScopes(edit(join(repo, ".env")), repos)).toEqual([]);
    // An agent's own title for a tool can leave out what it does.
    expect(await rememberScopes(ask("Run a script", {}), repos)).toEqual([]);
    expect(await rememberScopes(ask("mcp__nok__nok_terminal_write", {}), repos)).toEqual([]);
  });
});

const question = {
  id: "q0",
  header: "Drink",
  question: "Tea or coffee?",
  options: [
    { label: "Tea", description: "" },
    { label: "Coffee", description: "" },
  ],
  multiple: false,
  secret: false,
};

/** A thread whose agent makes `requests` all at once in every turn. */
function setup(requests: ApprovalRequest[]) {
  const pushes: ThreadPush[] = [];
  const decisions: ApprovalDecision[] = [];
  let n = 0;
  const threads = createThreadManager({
    runTurn: async function* (turn) {
      const all = requests.map((r) => turn.requestApproval?.(r));
      for (const d of await Promise.all(all)) if (d) decisions.push(d);
      yield { type: "done", reason: "completed" };
    },
    publish: (p) => pushes.push(p),
    newId: () => `${++n}`,
    reposFor: () => [{ name: "shop-api", path: repo }],
  });
  const asked = () => pushes.flatMap((p) => (p.kind === "approval_requested" ? [p.approval] : []));
  const idle = () => pushes.filter((p) => p.kind === "thread_status" && p.status === "idle").length;
  const threadId = threads.start("go", "sp_1");
  return { threads, threadId, pushes, decisions, asked, idle };
}

describe("answers in a thread", () => {
  it("settle what's already waiting and later turns, until Nok restarts", async () => {
    const t = setup([
      ask("Bash", { command: "pnpm test" }),
      ask("Bash", { command: "pnpm test a" }),
    ]);
    await expect.poll(() => t.asked().length).toBe(2);
    const [first] = t.asked();
    t.threads.approve(t.threadId, first?.id ?? "", { decision: "allow", remember: "session" });
    await expect.poll(t.idle).toBe(1);
    expect(t.decisions).toEqual([{ allow: true }, { allow: true }]);
    t.threads.send(t.threadId, "again");
    await expect.poll(t.idle).toBe(2);
    expect(t.asked()).toHaveLength(2);
  });

  it("don't last when the approval didn't offer it", async () => {
    const t = setup([edit(join(repo, ".env"))]);
    await expect.poll(() => t.asked().length).toBe(1);
    t.threads.approve(t.threadId, t.asked()[0]?.id ?? "", {
      decision: "allow",
      remember: "session",
    });
    await expect.poll(t.idle).toBe(1);
    t.threads.send(t.threadId, "again");
    await expect.poll(() => t.asked().length).toBe(2);
  });

  it("carry the reason for a no", async () => {
    const t = setup([ask("Bash", { command: "rm a" })]);
    await expect.poll(() => t.asked().length).toBe(1);
    t.threads.approve(t.threadId, t.asked()[0]?.id ?? "", {
      decision: "deny",
      reason: "Move it instead.",
    });
    await expect.poll(t.idle).toBe(1);
    expect(t.decisions).toEqual([
      {
        allow: false,
        message: "The user denied this action. They said:\nMove it instead.",
        reason: "Move it instead.",
      },
    ]);
    expect(t.pushes).toContainEqual(
      expect.objectContaining({ kind: "approval_resolved", reply: "Move it instead." }),
    );
  });

  it("answer questions, and keep secret answers out of the log", async () => {
    const secret = { ...question, id: "q1", question: "Password?", options: [], secret: true };
    const t = setup([{ ...ask("AskUserQuestion", {}), questions: [question, secret] }]);
    await expect.poll(() => t.asked().length).toBe(1);
    expect(t.asked()[0]).toMatchObject({ remember: [], questions: [question, secret] });
    const answers = { q0: ["Coffee"], q1: ["hunter2"] };
    t.threads.approve(t.threadId, t.asked()[0]?.id ?? "", { decision: "allow", answers });
    await expect.poll(t.idle).toBe(1);
    expect(t.decisions).toEqual([{ allow: true, answers }]);
    expect(t.pushes).toContainEqual(expect.objectContaining({ reply: "Coffee" }));
    expect(JSON.stringify(t.pushes)).not.toContain("hunter2");
  });
});

describe("planning", () => {
  it("reads threads saved with Plan as their mode", async () => {
    const t = setup([]);
    await expect.poll(t.idle).toBe(1);
    const seen: unknown[] = [];
    const threads = createThreadManager({
      runTurn: async function* ({ permission }) {
        seen.push(permission);
        yield { type: "done", reason: "completed" };
      },
      publish: () => {},
      reposFor: () => [{ name: "shop-api", path: repo }],
    });
    const saved = t.pushes.map((p, seq) =>
      p.kind === "thread_permission"
        ? { ...p, seq, mode: "plan", planning: undefined }
        : { ...p, seq },
    );
    threads.restore(historyOf(saved as never));
    threads.send(t.threadId, "again");
    await expect.poll(() => seen).toEqual(["plan"]);
  });
});
