import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { sanitizeLine } from "./sanitize.ts";

export const FIXTURES = new URL("../test/fixtures/claude/", import.meta.url);
export const FAKE_REPO = "/tmp/nok-fixture-repo";
const FAKE_HOME = "/home/nok";
const FAKE_SESSION = "00000000-0000-4000-8000-000000000001";

/** A throwaway git repo with a README and a TODO, the same for every recording. */
export function makeRepo(): string {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "nok-fixture-")));
  writeFileSync(join(dir, "README.md"), "# Demo app\n\nA tiny demo.\n");
  writeFileSync(
    join(dir, "index.ts"),
    "// TODO: handle errors\nexport function add(a: number, b: number) {\n  return a + b;\n}\n",
  );
  execFileSync("git", ["init", "-q"], { cwd: dir });
  return dir;
}

export function runClaude(
  cwd: string,
  args: string[],
  prompt: string,
  env: NodeJS.ProcessEnv = process.env,
) {
  return new Promise<{ lines: string[]; stderr: string; code: number | null }>(
    (resolve, reject) => {
      const child = spawn("claude", args, { cwd, env });
      let out = "";
      let stderr = "";
      child.stdout.on("data", (d) => {
        out += d;
      });
      child.stderr.on("data", (d) => {
        stderr += d;
      });
      child.on("error", reject);
      child.on("close", (code) =>
        resolve({ lines: out.split("\n").filter((l) => l.trim()), stderr, code }),
      );
      child.stdin.end(prompt);
    },
  );
}

export function sessionIdOf(lines: string[]): string {
  for (const line of lines) {
    const msg = JSON.parse(line) as { type?: string; subtype?: string; session_id?: string };
    if (msg.type === "system" && msg.subtype === "init" && msg.session_id) return msg.session_id;
  }
  throw new Error("No system/init with a session_id in the output.");
}

/** Replaces machine-specific values (repo path, home, session id, extra secrets) and sanitises. */
export function redact(
  lines: string[],
  repo: string,
  sessionId: string,
  extra: string[] = [],
): string {
  const pairs: [string, string][] = [
    [repo, FAKE_REPO],
    [homedir(), FAKE_HOME],
    [sessionId, FAKE_SESSION],
    ...extra.map((s): [string, string] => [s, "REDACTED"]),
  ];
  return `${lines
    .map((line) => pairs.reduce((acc, [from, to]) => acc.split(from).join(to), line))
    .map(sanitizeLine)
    .join("\n")}\n`;
}

export function claudeVersion(): string {
  return execFileSync("claude", ["--version"], { encoding: "utf8" }).trim();
}
