import { DAEMON_DEFAULT_PORT, PRODUCT_NAME } from "@nok/contracts";
import { detectClaude } from "./adapters/claude/detect.ts";
import { createClaudeAdapter } from "./adapters/claude/run-turn.ts";
import { createEventStore } from "./db/event-store.ts";
import { openDb } from "./db/open.ts";
import { createHandler } from "./handlers.ts";
import { createHub } from "./hub.ts";
import { createMcpHost, MCP_PATH } from "./mcp/host.ts";
import { readGlobalMemory } from "./memory/global.ts";
import { createPushLog } from "./orchestrator/push-log.ts";
import { createThreadManager } from "./orchestrator/threads.ts";
import { resolveRepo } from "./repo.ts";
import { startServer } from "./server.ts";

const port = Number(process.env.NOK_PORT ?? DAEMON_DEFAULT_PORT);
const repo = resolveRepo();
const hub = createHub();
const log = createPushLog(createEventStore(openDb()));
const mcp = createMcpHost();
let mcpUrl = "";
const threads = createThreadManager({
  runTurn: createClaudeAdapter({
    cwd: repo.path,
    // Points at a claude binary outside PATH (or a replay script in development).
    command: process.env.NOK_CLAUDE_COMMAND,
    mcp: { host: mcp, url: () => mcpUrl },
  }),
  publish: (push) => hub.broadcast(log.append(push)),
  readMemory: () => readGlobalMemory(),
});
threads.restore(log.snapshot().pushes);
const handle = createHandler({
  threads,
  repo,
  log,
  agentStatus: () => detectClaude(undefined, process.env.NOK_CLAUDE_COMMAND),
});

const server = await startServer({ port, handle, hub, mcp });
mcpUrl = `http://127.0.0.1:${server.port}${MCP_PATH}`;
console.log(`${PRODUCT_NAME} daemon listening on ws://127.0.0.1:${server.port}, repo ${repo.path}`);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    void server.close().then(() => process.exit(0));
  });
}
if (process.env.NOK_CLAUDE_COMMAND) {
  console.log(`Using Claude command ${process.env.NOK_CLAUDE_COMMAND}`);
}
