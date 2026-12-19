/**
 * Records real `claude -p` stream-json output for the replay tests.
 * Runs two short read-only turns in a throwaway git repo (the second resumes the first),
 * removes machine-specific values, and writes test/fixtures/claude/*.jsonl.
 *
 * Uses a little of your Claude quota. Run with: pnpm --filter @nok/daemon record:claude
 */
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { buildClaudeArgs } from "../src/adapters/claude/args.ts";
import { sanitizeLine } from "./sanitize.ts";

const FIXTURES = new URL("../test/fixtures/claude/", import.meta.url);
const FAKE_REPO = "/tmp/nok-fixture-repo";
const FAKE_HOME = "/home/nok";
const FAKE_SESSION = "00000000-0000-4000-8000-000000000001";

function makeRepo(): string {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "nok-fixture-")));
  writeFileSync(join(dir, "README.md"), "# Demo app\n\nA tiny demo.\n");
  writeFileSync(
    join(dir, "index.ts"),
    "// TODO: handle errors\nexport function add(a: number, b: number) {\n  return a + b;\n}\n",
  );
  execFileSync("git", ["init", "-q"], { cwd: dir });
  return dir;
}

function runTurn(cwd: string, prompt: string, resumeSessionId?: string) {
  return new Promise<{ lines: string[]; stderr: string; code: number | null }>(
    (resolve, reject) => {
      const child = spawn("claude", buildClaudeArgs({ resumeSessionId, model: "sonnet" }), { cwd });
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

function sessionIdOf(lines: string[]): string {
  for (const line of lines) {
    const msg = JSON.parse(line) as { type?: string; subtype?: string; session_id?: string };
    if (msg.type === "system" && msg.subtype === "init" && msg.session_id) return msg.session_id;
  }
  throw new Error("No system/init with a session_id in the output.");
}

function redact(lines: string[], repo: string, sessionId: string): string {
  const pairs: [string, string][] = [
    [repo, FAKE_REPO],
    [homedir(), FAKE_HOME],
    [sessionId, FAKE_SESSION],
  ];
  return `${lines
    .map((line) => pairs.reduce((acc, [from, to]) => acc.split(from).join(to), line))
    .map(sanitizeLine)
    .join("\n")}\n`;
}

const repo = makeRepo();
try {
  const version = execFileSync("claude", ["--version"], { encoding: "utf8" }).trim();
  const first = await runTurn(
    repo,
    "Read README.md, search the repo for TODO, then change the README title to 'Hello Nok'. Keep your replies short.",
  );
  const sessionId = sessionIdOf(first.lines);
  const second = await runTurn(repo, "In one short sentence, what did you find?", sessionId);

  writeFileSync(
    new URL("read-search-denied-edit.jsonl", FIXTURES),
    redact(first.lines, repo, sessionId),
  );
  writeFileSync(new URL("resume-followup.jsonl", FIXTURES), redact(second.lines, repo, sessionId));
  writeFileSync(
    new URL("meta.json", FIXTURES),
    `${JSON.stringify(
      {
        cliVersion: version,
        args: buildClaudeArgs({ resumeSessionId: "<session>", model: "sonnet" }),
        exitCodes: [first.code, second.code],
        recordedAt: new Date().toISOString().slice(0, 10),
      },
      null,
      2,
    )}\n`,
  );
  console.log(
    `Recorded ${first.lines.length} + ${second.lines.length} lines with Claude Code ${version}.`,
  );
  if (first.stderr || second.stderr) console.error("stderr:\n", first.stderr, second.stderr);
} finally {
  rmSync(repo, { recursive: true, force: true });
}
