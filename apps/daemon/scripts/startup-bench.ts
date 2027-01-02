/**
 * Times a daemon start and a window's first load on a large made-up database.
 * Usage: tsx scripts/startup-bench.ts [threads] [turns per thread]
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { fromHeads, readThread } from "@nok/client-runtime";
import {
  type AgentEvent,
  type RpcMethod,
  type RpcResult,
  rpcMethods,
  type UnsequencedPush,
} from "@nok/contracts";
import { WebSocket } from "ws";
import { openDb } from "../src/db/open.ts";
import { nokHome } from "../src/paths.ts";

const [threads = 1_000, turns = 20] = process.argv.slice(2).map(Number);
/** Set for the process that times one start. */
const timed = process.env.NOK_BENCH === "start";
const home = timed ? nokHome() : mkdtempSync(join(tmpdir(), "nok-bench-"));
const dbPath = join(home, "nok.db");
const OUTPUT = "src/checkout/cart.ts: const total = items.reduce(sum, 0);\n".repeat(40);

function fill() {
  const db = openDb(dbPath).$client;
  const thread = db.prepare("INSERT INTO threads (id, created_at) VALUES (?, 1)");
  const event = db.prepare(
    "INSERT INTO thread_events (seq, thread_id, push, created_at) VALUES (?, ?, ?, 1)",
  );
  let seq = 0;
  const add = (push: UnsequencedPush) => {
    seq++;
    event.run(seq, push.threadId, JSON.stringify({ ...push, seq }));
  };
  db.transaction(() => {
    for (let t = 0; t < threads; t++) {
      const threadId = `th_${t}`;
      const say = (e: AgentEvent) => add({ kind: "event", threadId, event: e });
      thread.run(threadId);
      add({ kind: "thread_space", threadId, spaceId: "sp_1" });
      add({ kind: "thread_agent", threadId, agent: "claude", from: null });
      for (let n = 0; n < turns; n++) {
        add({ kind: "thread_status", threadId, status: "running", turnStartedAt: n });
        say({ type: "message", messageId: `u${n}`, role: "user", text: `Question ${n}` });
        say({ type: "session_started", provider: "claude", sessionId: `s${t}` });
        for (let c = 0; c < 5; c++) {
          const toolCallId = `c${n}-${c}`;
          const input = { file_path: "src/checkout/cart.ts" };
          say({ type: "tool_call", toolCallId, name: "Read", input, parentToolUseId: null });
          say({ type: "tool_result", toolCallId, output: OUTPUT, isError: false, denied: false });
        }
        say({ type: "message", messageId: `a${n}`, role: "assistant", text: OUTPUT.slice(0, 600) });
        say({ type: "done", reason: "completed" });
        add({ kind: "thread_status", threadId, status: "idle", turnStartedAt: null, at: n });
      }
    }
  })();
  db.close();
  return seq;
}

async function start() {
  const { startDaemon } = await import("../src/start.ts");
  const from = performance.now();
  const daemon = await startDaemon({
    port: 0,
    token: "t",
    dbPath,
    commands: { claude: "false", codex: "false", antigravity: "false", grok: "false" },
  });
  const ready = performance.now() - from;
  const memory = Math.round(process.memoryUsage().rss / 1e6);

  const socket = new WebSocket(`${daemon.url}?token=t`, { maxPayload: 2 ** 30 });
  await new Promise((resolve) => socket.once("open", resolve));
  /** Asks like a window does, and times it until the answer is checked and ready to show. */
  const ask = async <M extends RpcMethod>(
    method: M,
    params: object,
    show: (result: RpcResult<M>) => unknown,
  ) => {
    const asked = performance.now();
    socket.send(JSON.stringify({ id: "1", method, params }));
    const raw = await new Promise<string>((resolve) => {
      socket.once("message", (data) => resolve(data.toString()));
    });
    show(rpcMethods[method].result.parse(JSON.parse(raw).result) as RpcResult<M>);
    return { ms: Math.round(performance.now() - asked), mb: Number((raw.length / 1e6).toFixed(2)) };
  };
  const list = await ask("threads.list", {}, (r) => fromHeads(r.threads, r.usage, r.seq));
  const one = await ask("thread.events", { threadId: "th_0" }, (r) => readThread(r.pushes, "th_0"));
  socket.close();
  await daemon.close();
  return { readyMs: Math.round(ready), rssMb: memory, list, one };
}

if (timed) {
  console.log(JSON.stringify(await start()));
  process.exit(0);
}
const events = fill();
console.log(`${threads} threads, ${events} events, ${Math.round(statSync(dbPath).size / 1e6)} MB`);
for (const name of ["first start", "second start", "third start"]) {
  const env = { ...process.env, NOK_HOME: home, NOK_BENCH: "start" };
  const args = [...process.execArgv, import.meta.filename];
  const { stdout } = spawnSync(process.execPath, args, {
    env,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });
  console.log(name, stdout.trim());
}
rmSync(home, { recursive: true, force: true });
