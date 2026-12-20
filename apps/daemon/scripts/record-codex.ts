/**
 * Records real `codex app-server` traffic for the replay tests, as fixtures replay.ts plays.
 *
 *   pnpm --filter @nok/daemon record:codex           initialize, account/read, model/list (free)
 *   pnpm --filter @nok/daemon record:codex --turns   also two short turns in a throwaway repo
 *                                                    (uses a little of your Codex quota)
 *
 * Nothing about the account is kept: the account reply is cut to its type and a neutral plan,
 * rate limits are made neutral, and only the notifications Nok reads are written.
 */
import { spawn } from "node:child_process";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { threadParams, turnParams } from "../src/adapters/codex/params.ts";
import { FAKE_REPO, makeRepo } from "./record-lib.ts";

const FIXTURES = new URL("../test/fixtures/codex/", import.meta.url);
const KEEP = /^(item\/|turn\/|thread\/started|thread\/tokenUsage|account\/rateLimits|error$)/;
const NEUTRAL_LIMITS = {
  rateLimits: {
    limitId: "codex",
    limitName: null,
    normalModelSlug: null,
    primary: { usedPercent: 12, windowDurationMins: 300, resetsAt: 1800000000 },
    secondary: { usedPercent: 3, windowDurationMins: 10080, resetsAt: 1800500000 },
    credits: null,
    individualLimit: null,
    spendControlReached: null,
    planType: null,
    rateLimitReachedType: null,
  },
};

type Msg = Record<string, unknown> & { id?: number; method?: string; params?: unknown };

function sanitize(
  msg: Msg,
  forMethod: string | undefined,
  redact: (s: string) => string,
): Msg | null {
  if (forMethod === "account/read") {
    const account = (msg.result as { account?: { type?: string } | null }).account;
    return {
      _for: forMethod,
      result: {
        account: account ? { type: account.type, planType: "plus" } : null,
        requiresOpenaiAuth: true,
      },
    };
  }
  if (forMethod === "initialize") {
    return { _for: forMethod, result: { userAgent: "codex", codexHome: "/home/nok/.codex" } };
  }
  if (forMethod) return JSON.parse(redact(JSON.stringify({ _for: forMethod, result: msg.result })));
  if (msg.method === "account/rateLimits/updated")
    return { method: msg.method, params: NEUTRAL_LIMITS };
  if (msg.id === undefined && !KEEP.test(msg.method ?? "")) return null;
  const { emittedAtMs: _, ...rest } = msg;
  return JSON.parse(redact(JSON.stringify(rest)));
}

function session(cwd: string) {
  const child = spawn("codex", ["app-server"], { cwd, stdio: ["pipe", "pipe", "inherit"] });
  const methods = new Map<number, string>();
  const waits = new Map<number, (result: unknown) => void>();
  const listeners: ((msg: Msg) => void)[] = [];
  const recorded: { msg: Msg; forMethod?: string }[] = [];
  let nextId = 1;
  let buffer = "";
  child.stdout.on("data", (chunk) => {
    buffer += chunk;
    for (let i = buffer.indexOf("\n"); i !== -1; i = buffer.indexOf("\n")) {
      const msg = JSON.parse(buffer.slice(0, i)) as Msg;
      buffer = buffer.slice(i + 1);
      const forMethod = msg.method === undefined ? methods.get(msg.id as number) : undefined;
      recorded.push({ msg, forMethod });
      if (forMethod) waits.get(msg.id as number)?.(msg.result ?? msg.error);
      for (const listener of listeners) listener(msg);
    }
  });
  const send = (msg: object) => child.stdin.write(`${JSON.stringify(msg)}\n`);
  return {
    recorded,
    send,
    request(method: string, params: unknown) {
      const id = nextId++;
      methods.set(id, method);
      send({ id, method, params });
      return new Promise<unknown>((resolve) => waits.set(id, resolve));
    },
    until: (test: (msg: Msg) => boolean) =>
      new Promise<void>((resolve) => listeners.push((msg) => test(msg) && resolve())),
    close: () => child.kill("SIGTERM"),
  };
}

function write(
  name: string,
  lines: { msg: Msg; forMethod?: string }[],
  redact: (s: string) => string,
) {
  const out = lines
    .map(({ msg, forMethod }) => sanitize(msg, forMethod, redact))
    .filter((m) => m !== null)
    .map((m) => JSON.stringify(m));
  writeFileSync(new URL(name, FIXTURES), `${out.join("\n")}\n`);
  console.log(`Wrote ${name} (${out.length} lines).`);
}

const repo = makeRepo();
const redact = (s: string) => s.split(repo).join(FAKE_REPO).split(homedir()).join("/home/nok");
const s = session(repo);
try {
  await s.request("initialize", {
    clientInfo: { name: "nok", title: "Nok", version: "0.0.0" },
    capabilities: null,
  });
  s.send({ method: "initialized" });
  await s.request("account/read", {});
  await s.request("model/list", { cursor: null });
  const detect = s.recorded.splice(0);
  write("detect.jsonl", detect, redact);
  // Each turn fixture starts with the initialize reply, so it plays on its own.
  const init = detect.filter((r) => r.forMethod === "initialize");

  if (process.argv.includes("--turns")) {
    const repos = [{ name: "repo", path: repo }];
    const started = (await s.request(
      "thread/start",
      threadParams({ cwd: repo, model: "gpt-6-luna" }),
    )) as {
      thread: { id: string };
    };
    const threadId = started.thread.id;
    // Approve every edit, decline every command, so both approval kinds get recorded.
    const approve = (msg: Msg) => {
      if (msg.id === undefined || !msg.method?.endsWith("requestApproval")) return false;
      const decision = msg.method.includes("fileChange") ? "accept" : "decline";
      s.send({ id: msg.id, result: { decision } });
      return false;
    };
    void s.until(approve);
    const turnDone = () => s.until((m) => m.method === "turn/completed");
    await s.request(
      "turn/start",
      turnParams({
        threadId,
        repos,
        prompt:
          "Read README.md, run `ls`, then change the README title to 'Hello Nok'. Keep replies short.",
      }),
    );
    await turnDone();
    write("turn-edit.jsonl", [...init, ...s.recorded.splice(0)], redact);
    await s.request(
      "turn/start",
      turnParams({ threadId, repos, prompt: "In one short sentence, what changed?" }),
    );
    await turnDone();
    write("turn-followup.jsonl", s.recorded.splice(0), redact);
    console.log(readFileSync(join(repo, "README.md"), "utf8"));
  }
} finally {
  s.close();
  rmSync(repo, { recursive: true, force: true });
}
