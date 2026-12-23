import type { PermissionMode } from "@nok/contracts";
import { describe, expect, it } from "vitest";
import { buildClaudeArgs } from "../../src/adapters/claude/args.ts";
import { PLAN_INSTRUCTIONS } from "../../src/adapters/codex/modes.ts";
import { threadParams, turnParams } from "../../src/adapters/codex/params.ts";

const modeFlag = (args: string[]) => args[args.indexOf("--permission-mode") + 1];
const repos = [
  { name: "shop-api", path: "/r/shop-api" },
  { name: "shop-web", path: "/r/shop-web" },
];

describe("Claude permission modes", () => {
  it("maps each Nok mode to Claude's flag, supervised by default", () => {
    expect(modeFlag(buildClaudeArgs())).toBe("default");
    expect(modeFlag(buildClaudeArgs({ permission: "plan" }))).toBe("plan");
    expect(modeFlag(buildClaudeArgs({ permission: "auto_edit" }))).toBe("acceptEdits");
    expect(modeFlag(buildClaudeArgs({ permission: "auto" }))).toBe("auto");
    expect(modeFlag(buildClaudeArgs({ permission: "full_access" }))).toBe("bypassPermissions");
  });
});

describe("Codex permission modes", () => {
  const turn = (permission: PermissionMode) =>
    turnParams({ threadId: "t", prompt: "go", repos, permission });

  it("sends the approval policy and sandbox on every turn", () => {
    expect(turn("supervised")).toMatchObject({
      approvalPolicy: "untrusted",
      approvalsReviewer: "user",
      sandboxPolicy: { type: "workspaceWrite", writableRoots: ["/r/shop-web"] },
    });
    expect(turn("auto_edit")).toMatchObject({
      approvalPolicy: "on-request",
      approvalsReviewer: "user",
      sandboxPolicy: { type: "workspaceWrite" },
    });
    expect(turn("auto")).toMatchObject({
      approvalPolicy: "on-request",
      approvalsReviewer: "auto_review",
      sandboxPolicy: { type: "workspaceWrite", networkAccess: false },
    });
    expect(turn("full_access")).toMatchObject({
      approvalPolicy: "never",
      sandboxPolicy: { type: "dangerFullAccess" },
    });
  });

  it("plans read-only, with the plan ask only on plan turns", () => {
    const plan = turn("plan");
    expect(plan.sandboxPolicy).toEqual({ type: "readOnly", networkAccess: false });
    expect(plan.input[0]).toMatchObject({ type: "text", text: PLAN_INSTRUCTIONS });
    expect(turn("supervised").input).toHaveLength(1);
  });

  it("starts the thread in the mode it starts with", () => {
    expect(threadParams({ cwd: "/r", permission: "plan" })).toMatchObject({
      approvalPolicy: "untrusted",
      sandbox: "read-only",
    });
  });
});
