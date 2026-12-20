import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { buildClaudeArgs } from "../src/adapters/claude/args.ts";
import { MODELS_ARGS } from "../src/adapters/claude/models.ts";

// Runs only in the weekly CLI watch (NOK_CLI_WATCH=1) against freshly installed CLIs. It reads
// versions and --help output; it never starts a turn, so no model is called.
const run = (command: string, args: string[]) =>
  execFileSync(command, args, { encoding: "utf8", timeout: 30_000 });

const flags = (args: string[]) => [...new Set(args.filter((a) => a.startsWith("-")))];

describe.skipIf(!process.env.NOK_CLI_WATCH)("installed agent CLIs", () => {
  it("claude reports a version we can parse", () => {
    expect(run("claude", ["--version"]).trim().split(" ")[0]).toMatch(/^\d+\.\d+\.\d+/);
  });

  it("claude still has every flag Nok passes", () => {
    const help = run("claude", ["--help"]);
    const used = flags([
      ...buildClaudeArgs({
        resumeSessionId: "s",
        model: "m",
        addDirs: ["/d"],
        appendSystemPrompt: "x",
        mcpConfigPath: "/c",
      }),
      ...MODELS_ARGS,
    ]);
    expect(used.filter((f) => !help.includes(f))).toEqual([]);
  });

  it("codex reports a version and still has app-server", () => {
    expect(run("codex", ["--version"])).toMatch(/\d+\.\d+\.\d+/);
    expect(() => run("codex", ["app-server", "--help"])).not.toThrow();
  });
});
