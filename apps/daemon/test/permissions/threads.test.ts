import type { AllowRule, UnsequencedPush as ThreadPush } from "@nok/contracts";
import { describe, expect, it } from "vitest";
import type { ApprovalDecision, RunTurn, TurnInput } from "../../src/adapters/types.ts";
import { PLAN_APPROVED, PLAN_HOLD } from "../../src/orchestrator/permissions.ts";
import { createThreadManager } from "../../src/orchestrator/threads.ts";
import { historyOf } from "../helpers/history.ts";

/** A turn that asks once for `toolName` with `input` (null: asks nothing), then ends. */
function askingTurn(
  toolName: string | null,
  input: unknown,
  seen: { decisions: ApprovalDecision[]; inputs: TurnInput[] },
  { onlyInPlan = false } = {},
): RunTurn {
  return async function* (turn) {
    seen.inputs.push(turn);
    if (!toolName || (onlyInPlan && turn.permission !== "plan")) {
      yield { type: "done", reason: "completed" };
      return;
    }
    const decision = (await turn.requestApproval?.({ toolName, input, toolCallId: "c1" })) ?? {
      allow: false,
    };
    seen.decisions.push(decision);
    yield { type: "done", reason: "completed" };
  };
}

function setup(
  runTurn: RunTurn,
  { rules = [], fullAccess = false }: { rules?: AllowRule[]; fullAccess?: boolean } = {},
) {
  const pushes: ThreadPush[] = [];
  const saved: { repoPath: string; rule: AllowRule }[] = [];
  let n = 0;
  const trust = { full: fullAccess };
  const threads = createThreadManager({
    runTurn,
    publish: (p) => pushes.push(p),
    newId: () => `${++n}`,
    reposFor: () => [{ name: "shop-api", path: "/r/shop-api" }],
    rules: {
      list: async () => rules,
      add: (repoPath, rule) => saved.push({ repoPath, rule }),
    },
    canFullAccess: () => trust.full,
    gitIdentity: () => ({ name: "Sam Shop", email: "sam@example.com" }),
    readMemory: (spaceId) => `memory for ${spaceId}`,
  });
  const until = (pred: (p: ThreadPush) => boolean, count = 1) =>
    new Promise<void>((resolve) => {
      const check = () => (pushes.filter(pred).length >= count ? resolve() : setTimeout(check, 1));
      check();
    });
  const idle = (count = 1) =>
    until((p) => p.kind === "thread_status" && p.status === "idle", count);
  return { threads, pushes, saved, until, idle, trust };
}

const fresh = () => ({ decisions: [] as ApprovalDecision[], inputs: [] as TurnInput[] });

describe("permission modes in threads", () => {
  it("passes the mode, profile memory and git identity to the agent", async () => {
    const seen = fresh();
    const { threads, idle } = setup(askingTurn(null, {}, seen));
    threads.start("go", "sp_1", "local", "default", undefined, "claude", "auto_edit");
    await idle();
    expect(seen.inputs[0]).toMatchObject({
      permission: "auto_edit",
      systemPrompt: expect.stringMatching(/\n\nmemory for sp_1$/),
      env: { GIT_AUTHOR_NAME: "Sam Shop", GIT_COMMITTER_EMAIL: "sam@example.com" },
    });
  });

  it("runs a command an always-allow rule covers without asking", async () => {
    const seen = fresh();
    const { threads, pushes, idle } = setup(
      askingTurn("Bash", { command: "pnpm test src" }, seen),
      { rules: [{ tool: "Bash", command: "prefix:pnpm test" }] },
    );
    threads.start("go", "sp_1");
    await idle();
    expect(seen.decisions).toEqual([{ allow: true }]);
    expect(pushes.some((p) => p.kind === "approval_requested")).toBe(false);
  });

  it("still asks for a command no rule covers, and saves it on Always allow", async () => {
    const seen = fresh();
    const { threads, pushes, saved, until, idle } = setup(
      askingTurn("Bash", { command: "pnpm lint", cwd: "/r/shop-api/src" }, seen),
      { rules: [{ tool: "Bash", command: "prefix:pnpm test" }] },
    );
    const threadId = threads.start("go", "sp_1");
    await until((p) => p.kind === "approval_requested");
    const asked = pushes.find((p) => p.kind === "approval_requested");
    if (asked?.kind !== "approval_requested") throw new Error("no approval");
    threads.approve(threadId, asked.approval.id, { decision: "allow", remember: "repo" });
    await idle();
    expect(seen.decisions).toEqual([{ allow: true }]);
    expect(saved).toEqual([
      { repoPath: "/r/shop-api", rule: { tool: "Bash", command: "prefix:pnpm lint" } },
    ]);
  });

  it("holds the plan in Plan mode, then carries it out once approved", async () => {
    const seen = fresh();
    const { threads, pushes, idle } = setup(
      askingTurn("ExitPlanMode", { plan: "1. Do" }, seen, { onlyInPlan: true }),
    );
    const threadId = threads.start(
      "plan it",
      "sp_1",
      "local",
      "default",
      undefined,
      "claude",
      "auto_edit",
      [],
      null,
      true,
    );
    await idle();
    expect(seen.decisions).toEqual([{ allow: false, message: PLAN_HOLD }]);
    expect(pushes.some((p) => p.kind === "approval_requested")).toBe(false);

    threads.approvePlan(threadId);
    await idle(2);
    expect(seen.inputs[1]).toMatchObject({ prompt: PLAN_APPROVED, permission: "auto_edit" });
    expect(pushes.filter((p) => p.kind === "thread_permission")).toMatchObject([
      { mode: "auto_edit", planning: true },
      { mode: "auto_edit", planning: false },
    ]);
    expect(() => threads.approvePlan(threadId)).toThrow(/isn't in Plan mode/);
  });

  it("never auto-allows commands in Plan mode", async () => {
    const seen = fresh();
    const { threads, until } = setup(askingTurn("Bash", { command: "pnpm test" }, seen), {
      rules: [{ tool: "Bash", command: "pnpm test" }],
    });
    threads.start(
      "go",
      "sp_1",
      "local",
      "default",
      undefined,
      "claude",
      "supervised",
      [],
      null,
      true,
    );
    await until((p) => p.kind === "approval_requested");
  });

  it("refuses Full access unless the space's repos are trusted", async () => {
    const seen = fresh();
    const locked = setup(askingTurn(null, {}, seen));
    expect(() =>
      locked.threads.start("go", "sp_1", "local", "default", undefined, "claude", "full_access"),
    ).toThrow(/trusted/);
    const threadId = locked.threads.start("go", "sp_1");
    expect(() => locked.threads.setPermission(threadId, "full_access")).toThrow(/trusted/);

    const open = setup(askingTurn(null, {}, fresh()), { fullAccess: true });
    const id = open.threads.start("go", "sp_1");
    open.threads.setPermission(id, "full_access");
    expect(open.pushes.at(-1)).toMatchObject({ kind: "thread_permission", mode: "full_access" });
  });

  it("restores each thread's mode", async () => {
    const seen = fresh();
    const first = setup(askingTurn(null, {}, seen));
    const threadId = first.threads.start(
      "go",
      "sp_1",
      "local",
      "default",
      undefined,
      "claude",
      "auto_edit",
      [],
      null,
      true,
    );
    await first.idle();

    const second = setup(askingTurn(null, {}, seen));
    second.threads.restore(historyOf(first.pushes.map((p, seq) => ({ ...p, seq }) as never)));
    second.threads.send(threadId, "again");
    await second.idle();
    expect(seen.inputs.at(-1)).toMatchObject({
      permission: "plan",
      systemPrompt: expect.stringMatching(/\n\nmemory for sp_1$/),
    });
  });

  it("drops full access on the next turn once a repo is no longer trusted", async () => {
    const seen = fresh();
    const { threads, idle, trust, pushes } = setup(askingTurn(null, null, seen), {
      fullAccess: true,
    });
    const id = threads.start("go", "sp_1", "local", "default", undefined, "claude", "full_access");
    await idle();
    trust.full = false;
    threads.send(id, "more");
    await idle(2);
    expect(seen.inputs.map((i) => i.permission)).toEqual(["full_access", "supervised"]);
    expect(pushes).toContainEqual({
      kind: "thread_permission",
      threadId: id,
      mode: "supervised",
      planning: false,
    });
  });
});
