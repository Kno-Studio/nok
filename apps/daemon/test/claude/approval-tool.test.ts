import { mkdtempSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { formatDecision, parseApprovalRequest } from "../../src/adapters/claude/approval-tool.ts";
import { writeMcpConfig } from "../../src/adapters/claude/mcp-config.ts";
import { claudeFixture } from "../helpers/fixtures.ts";

const recorded = JSON.parse(claudeFixture("approval-requests.json")) as { raw: unknown }[];

describe("approve tool", () => {
  it("reads what Claude actually sends", () => {
    expect(parseApprovalRequest(recorded[0]?.raw)).toEqual({
      toolName: "Edit",
      input: {
        file_path: "/tmp/nok-fixture-repo/README.md",
        old_string: "# Demo app",
        new_string: "# Hello Nok",
        replace_all: false,
      },
      toolCallId: "toolu_015dBkZKWkLmm8pgNNBMR4ZF",
    });
    expect(parseApprovalRequest(recorded[1]?.raw)).toMatchObject({
      toolName: "Write",
      toolCallId: "toolu_01Uh8C1KyfCEsuwS1cfDmFXu",
    });
  });

  it("tolerates a payload it doesn't recognise", () => {
    expect(parseApprovalRequest({ something: "else" })).toEqual({
      toolName: "unknown",
      input: {},
      toolCallId: null,
    });
    expect(parseApprovalRequest(null)).toEqual({
      toolName: "unknown",
      input: {},
      toolCallId: null,
    });
  });

  it("answers with exactly one text block of JSON and no structured content", () => {
    expect(formatDecision({ allow: true })).toEqual({
      content: [{ type: "text", text: '{"behavior":"allow"}' }],
    });
    const deny = formatDecision({ allow: false, message: "No." });
    expect(deny).toEqual({
      content: [{ type: "text", text: '{"behavior":"deny","message":"No."}' }],
    });
    expect(Object.keys(deny)).toEqual(["content"]);
  });
});

describe("Claude's questions", () => {
  // As claude 2.1.357 sends them.
  const raw = {
    tool_name: "AskUserQuestion",
    input: {
      questions: [
        {
          question: "Do you prefer tea or coffee?",
          header: "Drink",
          options: [
            { label: "Tea", description: "Reply with tea as your answer." },
            { label: "Coffee", description: "Reply with coffee as your answer." },
          ],
          multiSelect: false,
        },
      ],
    },
    tool_use_id: "toolu_01QLtFPA1fdqiS4RVPa95Y2T",
  };

  it("are read, and answered in the tool's own input", () => {
    const request = parseApprovalRequest(raw);
    expect(request.questions).toMatchObject([
      { id: "q0", header: "Drink", question: "Do you prefer tea or coffee?", multiple: false },
    ]);
    const { content } = formatDecision({ allow: true, answers: { q0: ["Coffee"] } }, request);
    expect(JSON.parse(content[0]?.text ?? "")).toEqual({
      behavior: "allow",
      updatedInput: { ...raw.input, answers: { "Do you prefer tea or coffee?": "Coffee" } },
    });
  });
});

describe("writeMcpConfig", () => {
  it("writes a private config file and removes it", () => {
    const dir = mkdtempSync(join(tmpdir(), "nok-run-"));
    const { path, remove } = writeMcpConfig(
      { url: "http://127.0.0.1:1/mcp", token: "tok_abcdefghijklmnop" },
      dir,
    );
    expect(statSync(path).mode & 0o777).toBe(0o600);
    expect(JSON.parse(readFileSync(path, "utf8"))).toMatchObject({
      mcpServers: {
        nok: {
          type: "http",
          url: "http://127.0.0.1:1/mcp",
          headers: { Authorization: "Bearer tok_abcdefghijklmnop" },
        },
      },
    });
    remove();
    expect(() => statSync(path)).toThrow();
  });
});
