import { describe, expect, it } from "vitest";
import { claudeCopy, claudeFix } from "../../src/adapters/claude/copy.ts";
import { detectClaude, type ExecText } from "../../src/adapters/claude/detect.ts";
import { DEFAULT_ONLY } from "../../src/adapters/claude/models.ts";

const SONNET = { id: "sonnet", label: "Sonnet 5.5", description: null, more: false };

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
        "auth status --json": JSON.stringify({
          loggedIn: true,
          email: "someone@example.com",
          subscriptionType: "max",
        }),
      }),
      "claude",
      async () => [SONNET],
    );
    expect(status).toEqual({
      installed: true,
      version: "2.1.347",
      signedIn: true,
      message: null,
      fix: null,
      update: null,
      models: [SONNET],
      plan: "Claude Max",
      reportsLimits: true,
    });
  });

  it("offers only Default when Claude Code can't list its models", async () => {
    const status = await detectClaude(
      exec({ "--version": "2.1.347", "auth status --json": '{"loggedIn":true}' }),
      "claude",
      async () => [],
    );
    expect(status.models).toEqual(DEFAULT_ONLY);
  });

  it("says when a newer release is out, with the command that installs it", async () => {
    const check = (latest: string) =>
      detectClaude(
        exec({ "--version": "2.1.347", "auth status --json": '{"loggedIn":true}' }),
        "claude",
        async () => [SONNET],
        async () => latest,
      );
    expect((await check("2.1.356")).update).toEqual({
      version: "2.1.356",
      command: claudeFix.update,
    });
    expect((await check("2.1.347")).update).toBeNull();
  });

  it("reports signed out with the fix", async () => {
    const status = await detectClaude(
      exec({ "--version": "2.1.347", "auth status --json": '{"loggedIn":false}' }),
    );
    expect(status).toMatchObject({
      signedIn: false,
      message: claudeCopy.notSignedIn,
      fix: claudeFix.signIn,
    });
  });

  it("reports not installed", async () => {
    const status = await detectClaude(exec({}));
    expect(status).toEqual({
      installed: false,
      version: null,
      signedIn: false,
      message: claudeCopy.notInstalled,
      fix: claudeFix.install,
      update: null,
      models: DEFAULT_ONLY,
      plan: null,
      reportsLimits: true,
    });
  });
});
