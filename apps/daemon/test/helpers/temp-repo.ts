import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

/** A temp folder with the given files, plus a .gitignore so ripgrep honours ignores. */
export function tempRepo(files: Record<string, string>): string {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "nok-repo-")));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  // ripgrep only reads .gitignore inside a git repo, or with --no-require-git.
  mkdirSync(join(root, ".git"));
  return root;
}
