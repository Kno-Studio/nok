import { DAEMON_DEFAULT_PORT, PRODUCT_NAME } from "@nok/contracts";
import { detectClaude } from "./adapters/claude/detect.ts";
import { createClaudeAdapter } from "./adapters/claude/run-turn.ts";
import { createHandler } from "./handlers.ts";
import { createHub } from "./hub.ts";
import { createThreadManager } from "./orchestrator/threads.ts";
import { resolveRepo } from "./repo.ts";
import { startServer } from "./server.ts";

const port = Number(process.env.NOK_PORT ?? DAEMON_DEFAULT_PORT);
const repo = resolveRepo();
const hub = createHub();
const threads = createThreadManager({
  // NOK_CLAUDE_COMMAND points at a claude binary outside PATH (or a replay script in development).
  runTurn: createClaudeAdapter({ cwd: repo.path, command: process.env.NOK_CLAUDE_COMMAND }),
  publish: hub.broadcast,
});
const handle = createHandler({
  threads,
  repo,
  agentStatus: () => detectClaude(undefined, process.env.NOK_CLAUDE_COMMAND),
});

const server = await startServer({ port, handle, hub });
console.log(`${PRODUCT_NAME} daemon listening on ws://127.0.0.1:${server.port}, repo ${repo.path}`);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    void server.close().then(() => process.exit(0));
  });
}
if (process.env.NOK_CLAUDE_COMMAND) {
  console.log(`Using Claude command ${process.env.NOK_CLAUDE_COMMAND}`);
}
