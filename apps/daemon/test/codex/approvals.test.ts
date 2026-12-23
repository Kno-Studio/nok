import { describe, expect, it } from "vitest";
import { createApprovalHandler } from "../../src/adapters/codex/approvals.ts";
import { createCodexNormalizer } from "../../src/adapters/codex/normalize.ts";
import type { ApprovalDecision, ApprovalRequest } from "../../src/adapters/types.ts";

function setUp(decision: ApprovalDecision) {
  const asked: ApprovalRequest[] = [];
  const steered: string[] = [];
  const handle = createApprovalHandler({
    requestApproval: async (request) => {
      asked.push(request);
      return decision;
    },
    inputFor: () => undefined,
    steer: (text) => steered.push(text),
  });
  return { handle, asked, steered };
}

const command = { threadId: "t", itemId: "c1", command: "rm a", cwd: "/r" };

describe("Codex approvals", () => {
  it("send the user's reason into the turn, since a decline can't carry it", async () => {
    const { handle, steered } = setUp({ allow: false, message: "…", reason: "Move it instead." });
    expect(await handle("item/commandExecution/requestApproval", command)).toEqual({
      decision: "decline",
    });
    expect(steered).toEqual(["Move it instead."]);
  });

  it("don't add to the turn without a reason", async () => {
    const { handle, steered } = setUp({ allow: false, message: "The user denied this action." });
    await handle("item/commandExecution/requestApproval", command);
    expect(steered).toEqual([]);
  });

  it("pass questions on and answer them by id", async () => {
    const { handle, asked } = setUp({ allow: true, answers: { drink: ["Coffee"] } });
    const params = {
      threadId: "t",
      turnId: "u",
      itemId: "i1",
      questions: [
        {
          id: "drink",
          header: "Drink",
          question: "Tea or coffee?",
          isOther: true,
          isSecret: false,
          options: [{ label: "Tea", description: "Leaves" }],
        },
      ],
    };
    expect(await handle("item/tool/requestUserInput", params)).toEqual({
      answers: { drink: { answers: ["Coffee"] } },
    });
    expect(asked[0]?.questions).toEqual([
      {
        id: "drink",
        header: "Drink",
        question: "Tea or coffee?",
        options: [{ label: "Tea", description: "Leaves" }],
        multiple: false,
        secret: false,
      },
    ]);
  });

  it("read the questions a message ends on", () => {
    const events = createCodexNormalizer({ threadId: "t", cwd: "/r" }).push("item/completed", {
      threadId: "t",
      turnId: "u",
      // As codex 0.179.0 sends it.
      item: {
        type: "agentMessage",
        id: "m1",
        text: "Tea or coffee?\n- Tea\n- Coffee",
        phase: "final_answer",
        delivery: "async",
        questions: [{ title: "Tea or coffee?", options: ["Tea", "Coffee"] }],
      },
    });
    expect(events).toMatchObject([
      {
        type: "message",
        questions: [
          {
            id: "q0",
            question: "Tea or coffee?",
            options: [
              { label: "Tea", description: "" },
              { label: "Coffee", description: "" },
            ],
          },
        ],
      },
    ]);
  });
});
