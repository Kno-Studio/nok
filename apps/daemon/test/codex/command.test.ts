import { describe, expect, it } from "vitest";
import { innerCommand } from "../../src/adapters/codex/command.ts";

describe("innerCommand", () => {
  it("unwraps the shell Codex adds, whatever the quoting", () => {
    expect(innerCommand("/bin/zsh -lc 'pnpm dev'")).toBe("pnpm dev");
    expect(innerCommand('bash -c "ls"')).toBe("ls");
    expect(innerCommand("/bin/zsh -lc ls")).toBe("ls");
    expect(innerCommand(`/bin/zsh -lc "sed -i '' 's/a\\\\./b/' \\$F"`)).toBe(
      "sed -i '' 's/a\\./b/' $F",
    );
    expect(innerCommand("pnpm dev")).toBe("pnpm dev");
  });

  it("leaves anything else whole, so no rule can match a part of it", () => {
    for (const command of [
      "/bin/zsh -lc 'npm test'; rm -rf 'x'",
      "/bin/zsh -lc 'npm test' 'x'",
      '/bin/zsh -lc "npm test $(rm x)"',
      "/tmp/evil-sh -c 'npm test'",
    ]) {
      expect(innerCommand(command)).toBe(command);
    }
  });
});
