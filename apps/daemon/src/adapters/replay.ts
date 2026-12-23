/**
 * A stand-in for an agent that speaks JSON-RPC on stdio (`codex app-server`, ACP). It plays back a recorded session, for tests and for
 * trying the UI without a real agent. A fixture is JSONL of what the server sent, in order:
 * notifications and server requests as they were, and each reply to one of our requests as
 * `{"_for": "<method>", "result": …}`.
 *
 * Playback waits at a reply until we send that request, and after a server request until we
 * answer it. `{"_after": "<method>"}` waits for a request whose reply comes later, as in ACP, where
 * a turn's reply is its end. A `thread/resume` that wasn't recorded gets the `thread/start` reply. With `loop`,
 * a `turn/start` past the end rewinds to the first recorded one, for endless dev sessions.
 */
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { createLineSplitter } from "../lib/ndjson.ts";
import type { CodexProcess, SpawnCodex } from "./codex/app-server.ts";

type Line = Record<string, unknown> & {
  _for?: string;
  _after?: string;
  id?: unknown;
  method?: string;
};

export interface ReplayServer {
  /** One line we (the client) sent. */
  receive: (line: string) => void;
  /** Requests and answers we sent, for assertions. */
  sent: Line[];
}

export interface ReplayOptions {
  loop?: boolean;
  /** Replies sent at once whenever their method is asked, outside the playback order. */
  answers?: Line[];
}

export function parseFixture(text: string): Line[] {
  return text
    .split("\n")
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l) as Line);
}

export function createReplayServer(
  fixture: Line[],
  write: (line: string) => void,
  { loop = false, answers = [] }: ReplayOptions = {},
): ReplayServer {
  const waiting: { id: unknown; method: string }[] = [];
  const sent: Line[] = [];
  let cursor = 0;
  let awaitingAnswer = false;
  const out = (msg: object) => write(`${JSON.stringify(msg)}\n`);

  const take = (method: string) => {
    const i = waiting.findIndex((r) => r.method === method);
    return i === -1 ? undefined : waiting.splice(i, 1)[0];
  };

  const firstReply = (method: string) => fixture.find((l) => l._for === method);

  function pump(): void {
    while (!awaitingAnswer && cursor < fixture.length) {
      const line = fixture[cursor] as Line;
      if (line._after) {
        if (!waiting.some((r) => r.method === line._after)) return;
        cursor++;
        continue;
      }
      if (line._for) {
        // A resumed thread plays the recorded start.
        const request =
          take(line._for) ?? (line._for === "thread/start" ? take("thread/resume") : undefined);
        if (!request) {
          answerUnrecorded();
          return;
        }
        const { _for: _, ...reply } = line;
        out({ ...reply, id: request.id });
      } else {
        out(line);
        if (line.id !== undefined) awaitingAnswer = true;
      }
      cursor++;
    }
    if (cursor >= fixture.length) answerUnrecorded();
  }

  /** Requests the fixture never answers further on: a dev loop rewinds, tests get an error. */
  function answerUnrecorded(): void {
    const ahead = new Set(fixture.slice(cursor).map((l) => l._for));
    for (const request of [...waiting]) {
      if (ahead.has(request.method)) continue;
      if (request.method === "thread/resume" && ahead.has("thread/start")) continue;
      waiting.splice(waiting.indexOf(request), 1);
      if (loop && request.method === "turn/start") {
        cursor = fixture.indexOf(firstReply("turn/start") as Line);
        waiting.push(request);
        pump();
        return;
      }
      const fallback =
        request.method === "thread/resume"
          ? firstReply("thread/start")
          : firstReply(request.method);
      if (fallback && (loop || request.method === "thread/resume"))
        out({ id: request.id, result: fallback.result });
      else
        out({ id: request.id, error: { code: -32601, message: `${request.method} not recorded` } });
    }
  }

  return {
    sent,
    receive(text) {
      const msg = JSON.parse(text) as Line;
      sent.push(msg);
      const answer = answers.find((a) => a._for === msg.method);
      if (answer && msg.id !== undefined) {
        setImmediate(() => out({ id: msg.id, result: answer.result }));
        return;
      }
      if (msg.method && msg.id !== undefined) waiting.push({ id: msg.id, method: msg.method });
      else if (msg.method === undefined && msg.id !== undefined) awaitingAnswer = false;
      else return;
      setImmediate(pump);
    },
  };
}

export interface ReplaySpawn extends SpawnCodex {
  servers: ReplayServer[];
  /** Ends every running fake process, as if Codex crashed. */
  crash: (code?: number, stderr?: string) => void;
}

/** A SpawnCodex that never starts a process: each spawn is a fresh replay of the fixture. */
export function replaySpawn(fixture: Line[], options: ReplayOptions = {}): ReplaySpawn {
  const servers: ReplayServer[] = [];
  const exits: ((code: number, stderr: string) => void)[] = [];
  const spawn = (() => {
    const events = new EventEmitter();
    const stdout = new PassThrough();
    const stderr = new PassThrough();
    const stdin = new PassThrough();
    const server = createReplayServer(fixture, (line) => stdout.write(line), options);
    servers.push(server);
    const lines = createLineSplitter((line) => server.receive(line));
    stdin.on("data", (chunk: Buffer) => lines.push(chunk));
    let alive = true;
    const exit = (code: number | null, err = "") => {
      if (!alive) return;
      alive = false;
      if (err) stderr.write(err);
      stdout.end();
      stderr.end();
      setImmediate(() => events.emit("close", code));
    };
    exits.push(exit);
    return {
      stdout,
      stderr,
      stdin,
      on: events.on.bind(events),
      kill: () => {
        exit(null);
        return true;
      },
    } as unknown as CodexProcess;
  }) as unknown as ReplaySpawn;
  spawn.servers = servers;
  spawn.crash = (code = 1, stderr = "") => {
    for (const exit of exits) exit(code, stderr);
  };
  return spawn;
}
