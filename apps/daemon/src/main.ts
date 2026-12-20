import { DAEMON_DEFAULT_PORT, PRODUCT_NAME } from "@nok/contracts";
import { detectClaude } from "./adapters/claude/detect.ts";
import { claudeHistorySummary, listClaudeSessions } from "./adapters/claude/history.ts";
import { cachedModels, listClaudeModels } from "./adapters/claude/models.ts";
import { createClaudeAdapter } from "./adapters/claude/run-turn.ts";
import { createEventStore } from "./db/event-store.ts";
import { openDb } from "./db/open.ts";
import { createHandler } from "./handlers.ts";
import { createHub } from "./hub.ts";
import { createMcpHost, MCP_PATH } from "./mcp/host.ts";
import { readGlobalMemory } from "./memory/global.ts";
import { createPushLog } from "./orchestrator/push-log.ts";
import { createThreadManager } from "./orchestrator/threads.ts";
import { spawnNodePty } from "./pty/node-pty.ts";
import { createTerminals } from "./pty/terminals.ts";
import { startServer } from "./server.ts";
import { labelRepos } from "./spaces/labels.ts";
import { createSpaceStore } from "./spaces/store.ts";
import { suggestRepos } from "./spaces/suggest.ts";

const port = Number(process.env.NOK_PORT ?? DAEMON_DEFAULT_PORT);
const db = openDb();
const hub = createHub();
const log = createPushLog(createEventStore(db));
const spaces = createSpaceStore(db);
const mcp = createMcpHost();
let mcpUrl = "";
const claudeModels = cachedModels(() =>
  listClaudeModels({ command: process.env.NOK_CLAUDE_COMMAND }),
);
const threads = createThreadManager({
  runTurn: createClaudeAdapter({
    // Points at a claude binary outside PATH (or a replay script in development).
    command: process.env.NOK_CLAUDE_COMMAND,
    mcp: { host: mcp, url: () => mcpUrl },
  }),
  publish: (push) => hub.broadcast(log.append(push)),
  reposFor: (spaceId) => labelRepos(spaces.repoPaths(spaceId)),
  readMemory: () => readGlobalMemory(),
  // Development only: keeps test worktrees out of ~/.nok.
  worktreesDir: process.env.NOK_WORKTREES_DIR,
});
threads.restore(log.snapshot().pushes);
// Ask early so the first status check doesn't wait on Claude Code.
void claudeModels();
const terminals = createTerminals({ spawn: spawnNodePty, broadcast: hub.broadcast });
const handle = createHandler({
  threads,
  spaces,
  log,
  terminals,
  agentStatus: () => detectClaude(undefined, process.env.NOK_CLAUDE_COMMAND, claudeModels),
  suggestRepos: () => suggestRepos(),
  history: { summary: () => claudeHistorySummary(), sessions: () => listClaudeSessions() },
  broadcast: hub.broadcast,
});

const server = await startServer({ port, handle, hub, mcp });
mcpUrl = `http://127.0.0.1:${server.port}${MCP_PATH}`;
console.log(`${PRODUCT_NAME} daemon listening on ws://127.0.0.1:${server.port}`);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    terminals.closeAll();
    void server.close().then(() => process.exit(0));
  });
}
if (process.env.NOK_CLAUDE_COMMAND) {
  console.log(`Using Claude command ${process.env.NOK_CLAUDE_COMMAND}`);
}
