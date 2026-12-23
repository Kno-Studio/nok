import { describe, expect, it } from "vitest";
import { buildClaudeArgs } from "../../src/adapters/claude/args.ts";

describe("buildClaudeArgs", () => {
  it("runs print mode with streamed JSON and no permission prompts", () => {
    const args = buildClaudeArgs();
    expect(args.slice(0, 3)).toEqual(["-p", "--output-format", "stream-json"]);
    expect(args).toContain("--verbose");
    expect(args).toContain("--include-partial-messages");
    expect(args.join(" ")).toContain("--permission-prompts none");
    expect(args).not.toContain("--resume");
  });

  it("resumes a session when given its id", () => {
    const args = buildClaudeArgs({ resumeSessionId: "abc" });
    expect(args.slice(-2)).toEqual(["--resume", "abc"]);
  });

  it("branches off a session at a checkpoint", () => {
    const args = buildClaudeArgs({ resumeSessionId: "abc", branchAt: "m1" });
    expect(args.slice(-5)).toEqual([
      "--resume",
      "abc",
      "--resume-session-at",
      "m1",
      "--fork-session",
    ]);
  });

  it("sends permission prompts to Nok's approve tool when it has an MCP config", () => {
    const args = buildClaudeArgs({ mcpConfigPath: "/x/mcp.json" }).join(" ");
    expect(args).toContain("--mcp-config /x/mcp.json");
    expect(args).toContain("--permission-prompts host");
    expect(args).toContain("--permission-prompt-tool mcp__nok__approve");
    expect(args).toContain("--allowedTools mcp__nok__nok_search,mcp__nok__nok_repo_map");
    expect(args).not.toContain("--permission-prompts none");
  });

  it("never puts the prompt in argv", () => {
    expect(buildClaudeArgs({ resumeSessionId: "abc", model: "sonnet" })).toHaveLength(15);
  });

  it("sets the effort only when one is chosen", () => {
    expect(buildClaudeArgs({ effort: "high" }).join(" ")).toContain("--effort high");
    expect(buildClaudeArgs()).not.toContain("--effort");
  });
});
