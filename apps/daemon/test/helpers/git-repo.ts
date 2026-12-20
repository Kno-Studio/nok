import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

export const sh = (cwd: string, ...args: string[]) =>
  execFileSync("git", args, { cwd, encoding: "utf8" }).trim();

/** A real git repo on `main` with the given files committed, and a test identity. */
export function gitRepo(files: Record<string, string>, name = "repo"): string {
  const root = join(realpathSync(mkdtempSync(join(tmpdir(), "nok-git-"))), name);
  mkdirSync(root, { recursive: true });
  sh(root, "init", "-q", "-b", "main");
  sh(root, "config", "user.name", "Test");
  sh(root, "config", "user.email", "test@example.com");
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  sh(root, "add", "-A");
  sh(root, "commit", "-q", "-m", "init");
  return root;
}

export const tempDir = () => realpathSync(mkdtempSync(join(tmpdir(), "nok-wt-")));
