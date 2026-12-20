import { describe, expect, it } from "vitest";
import { claudeCopy } from "../../src/adapters/claude/copy.ts";
import { detectClaude, type ExecText } from "../../src/adapters/claude/detect.ts";
import { CLAUDE_MODELS } from "../../src/adapters/claude/models.ts";

const exec =
  (responses: Record<string, string | Error>): ExecText =>
  async (_command, args) => {
    const response = responses[args.join(" ")];
    if (response === undefined || response instanceof Error) throw response ?? new Error("no");
    return response;
  };

describe("detectClaude", () => {
  it("reports installed and signed in, reading only loggedIn", async () => {
    const status = await detectClaude(
      exec({
        "--version": "2.1.347 (Claude Code)\n",
        "auth status --json": JSON.stringify({ loggedIn: true, email: "someone@example.com" }),
      }),
    );
    expect(status).toEqual({
      installed: true,
      version: "2.1.347",
      signedIn: true,
      message: null,
      models: CLAUDE_MODELS,
    });
    expect(CLAUDE_MODELS.map((m) => m.id)).toEqual(["default", "opus", "sonnet", "haiku"]);
  });

  it("reports signed out with the fix", async () => {
    const status = await detectClaude(
      exec({ "--version": "2.1.347", "auth status --json": '{"loggedIn":false}' }),
    );
    expect(status).toMatchObject({ signedIn: false, message: claudeCopy.notSignedIn });
  });

  it("reports not installed", async () => {
    const status = await detectClaude(exec({}));
    expect(status).toEqual({
      installed: false,
      version: null,
      signedIn: false,
      message: claudeCopy.notInstalled,
      models: CLAUDE_MODELS,
    });
  });
});
