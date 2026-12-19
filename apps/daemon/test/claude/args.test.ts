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

  it("never puts the prompt in argv", () => {
    expect(buildClaudeArgs({ resumeSessionId: "abc", model: "sonnet" })).toHaveLength(13);
  });
});
