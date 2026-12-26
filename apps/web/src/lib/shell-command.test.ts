import { expect, it } from "vitest";
import { commandIn, inlineCommand } from "./shell-command";

it.each([
  ["pnpm lint", "bash", "pnpm lint"],
  ["pnpm dev", null, "pnpm dev"],
  ["PORT=3000 pnpm dev", null, "PORT=3000 pnpm dev"],
  ["# install\npnpm i\n\npnpm test  # all of them", "sh", "pnpm i\npnpm test"],
  ['git commit -m "fix # 3"', "sh", 'git commit -m "fix # 3"'],
  ["$ pnpm lint\nChecked 12 files.", "console", "pnpm lint"],
  ["docker run \\\n  -p 80:80 web", null, "docker run \\\n  -p 80:80 web"],
  ["cat > a.md <<EOF\n# Title\nEOF", "bash", "cat > a.md <<EOF\n# Title\nEOF"],
])("finds the command in %j", (code, language, command) => {
  expect(commandIn(code, language)).toBe(command);
});

it.each([
  ["const a = 1;", "ts"],
  ["const a = 1;", null],
  ["src/\n  index.ts", null],
  ["git checkout <branch>", "bash"],
  ["# only a comment", "bash"],
  ["echo \x1b[2J", "bash"],
])("finds none in %j", (code, language) => {
  expect(commandIn(code, language)).toBeNull();
});

it("takes inline code for a command only with arguments", () => {
  expect(inlineCommand("pnpm dev:site")).toBe("pnpm dev:site");
  expect(inlineCommand("git")).toBeNull();
  expect(inlineCommand("shop-api")).toBeNull();
});
