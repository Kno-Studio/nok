import { randomBytes } from "node:crypto";
import { DAEMON_DEFAULT_PORT, PRODUCT_NAME } from "@nok/contracts";
import { createLogger } from "./log.ts";
import { startDaemon } from "./start.ts";

const token = process.env.NOK_TOKEN || randomBytes(24).toString("hex");
const fail = (err: unknown): never => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
};
const daemon = await startDaemon({
  port: Number(process.env.NOK_PORT ?? DAEMON_DEFAULT_PORT),
  token,
  commands: {
    claude: process.env.NOK_CLAUDE_COMMAND,
    codex: process.env.NOK_CODEX_COMMAND,
    antigravity: process.env.NOK_ANTIGRAVITY_COMMAND,
    grok: process.env.NOK_GROK_COMMAND,
  },
  worktreesDir: process.env.NOK_WORKTREES_DIR,
  log: createLogger({ name: "daemon.log" }),
}).catch(fail);
console.log(`${PRODUCT_NAME} daemon listening on ${daemon.url}`);
if (!process.env.NOK_TOKEN) console.log(`Token for this run: ${token} (set NOK_TOKEN to fix it)`);
if (process.env.NOK_CLAUDE_COMMAND) {
  console.log(`Using Claude command ${process.env.NOK_CLAUDE_COMMAND}`);
}
if (process.env.NOK_CODEX_COMMAND) {
  console.log(`Using Codex command ${process.env.NOK_CODEX_COMMAND}`);
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    void daemon.close().then(() => process.exit(0));
  });
}
