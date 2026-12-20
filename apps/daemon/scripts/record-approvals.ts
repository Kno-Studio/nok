/**
 * Records real `claude -p` runs that go through Nok's approve tool, for the replay tests:
 * turn 1 asks to edit README.md and is allowed (after holding the first approval for 130s,
 * to prove long waits survive); turn 2 resumes and asks to create a file, which is denied.
 * Also saves exactly what Claude sent the approve tool, since that payload isn't documented.
 *
 * Uses a little of your Claude quota. Run with: pnpm --filter @nok/daemon record:approvals
 */
import { rmSync, writeFileSync } from "node:fs";
import { registerApproveTool } from "../src/adapters/claude/approval-tool.ts";
import { APPROVAL_ENV, buildClaudeArgs } from "../src/adapters/claude/args.ts";
import { writeMcpConfig } from "../src/adapters/claude/mcp-config.ts";
import type { ApprovalDecision } from "../src/adapters/types.ts";
import { createHub } from "../src/hub.ts";
import { createMcpHost } from "../src/mcp/host.ts";
import { startServer } from "../src/server.ts";
import {
  claudeVersion,
  FAKE_REPO,
  FIXTURES,
  makeRepo,
  redact,
  runClaude,
  sessionIdOf,
} from "./record-lib.ts";

const HOLD_MS = Number(process.env.NOK_RECORD_HOLD_MS ?? 130_000);

const repo = makeRepo();
const mcp = createMcpHost();
const server = await startServer({
  port: 0,
  hub: createHub(),
  mcp,
  handle: async () => ({}) as never,
  token: "record",
});
const url = `http://127.0.0.1:${server.port}/mcp`;
const requests: { turn: number; heldMs: number; raw: unknown; decision: ApprovalDecision }[] = [];
const tokens: string[] = [];

async function turn(
  n: number,
  prompt: string,
  decide: (index: number) => ApprovalDecision,
  resume?: string,
) {
  let count = 0;
  const reg = mcp.register({
    repos: [{ name: "demo", path: repo }],
    registerTools: (s) =>
      registerApproveTool(s, async (_req, raw) => {
        const index = count++;
        const heldMs = n === 1 && index === 0 ? HOLD_MS : 0;
        if (heldMs) console.log(`Holding approval ${index} of turn ${n} for ${heldMs / 1000}s…`);
        await new Promise((r) => setTimeout(r, heldMs));
        const decision = decide(index);
        requests.push({ turn: n, heldMs, raw, decision });
        console.log(
          `Turn ${n} approval ${index}: ${decision.allow ? "allow" : "deny"}`,
          JSON.stringify(raw).slice(0, 200),
        );
        return decision;
      }),
  });
  tokens.push(reg.token);
  const config = writeMcpConfig({ url, token: reg.token });
  try {
    const args = buildClaudeArgs({
      resumeSessionId: resume,
      model: "sonnet",
      mcpConfigPath: config.path,
    });
    return {
      ...(await runClaude(repo, args, prompt, { ...process.env, ...APPROVAL_ENV })),
      configPath: config.path,
    };
  } finally {
    config.remove();
    reg.unregister();
  }
}

try {
  const version = claudeVersion();
  const first = await turn(
    1,
    "Change the README title to 'Hello Nok'. Keep your reply short.",
    () => ({ allow: true }),
  );
  const sessionId = sessionIdOf(first.lines);
  const second = await turn(
    2,
    "Now create notes.txt containing the word hi. Keep your reply short.",
    () => ({ allow: false, message: "The user denied this action." }),
    sessionId,
  );

  const secrets = [...tokens, first.configPath, second.configPath];
  writeFileSync(
    new URL("approve-allow-edit.jsonl", FIXTURES),
    redact(first.lines, repo, sessionId, secrets),
  );
  writeFileSync(
    new URL("approve-deny-write.jsonl", FIXTURES),
    redact(second.lines, repo, sessionId, secrets),
  );
  const rawJson = JSON.stringify(requests, null, 2).split(repo).join(FAKE_REPO);
  writeFileSync(new URL("approval-requests.json", FIXTURES), `${rawJson}\n`);
  writeFileSync(
    new URL("approvals-meta.json", FIXTURES),
    `${JSON.stringify({ cliVersion: version, holdMs: HOLD_MS, exitCodes: [first.code, second.code], recordedAt: new Date().toISOString().slice(0, 10) }, null, 2)}\n`,
  );
  console.log(
    `Recorded ${first.lines.length} + ${second.lines.length} lines, ${requests.length} approvals, Claude Code ${version}.`,
  );
  if (first.stderr || second.stderr) console.error("stderr:\n", first.stderr, second.stderr);
} finally {
  await server.close();
  rmSync(repo, { recursive: true, force: true });
}
