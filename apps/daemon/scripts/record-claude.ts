/**
 * Records real `claude -p` stream-json output for the replay tests.
 * Runs two short read-only turns in a throwaway git repo (the second resumes the first),
 * removes machine-specific values, and writes test/fixtures/claude/*.jsonl.
 *
 * Uses a little of your Claude quota. Run with: pnpm --filter @nok/daemon record:claude
 */
import { rmSync, writeFileSync } from "node:fs";
import { buildClaudeArgs } from "../src/adapters/claude/args.ts";
import { claudeVersion, FIXTURES, makeRepo, redact, runClaude, sessionIdOf } from "./record-lib.ts";

const runTurn = (cwd: string, prompt: string, resumeSessionId?: string) =>
  runClaude(cwd, buildClaudeArgs({ resumeSessionId, model: "sonnet" }), prompt);

const repo = makeRepo();
try {
  const version = claudeVersion();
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
