/**
 * A stand-in `codex app-server` for trying Nok without a real Codex: plays the recorded
 * fixtures on stdio, every turn the same. Started by scripts/fake-codex.
 */
import { readFileSync } from "node:fs";
import { createReplayServer, parseFixture } from "../src/adapters/codex/replay.ts";
import { createLineSplitter } from "../src/lib/ndjson.ts";

const fixture = (name: string) =>
  parseFixture(readFileSync(new URL(`../test/fixtures/codex/${name}`, import.meta.url), "utf8"));

const server = createReplayServer(
  // Detection replies (initialize included) answer at once; the turn plays in order.
  fixture("turn-edit.jsonl").filter((l) => l._for !== "initialize"),
  (line) => process.stdout.write(line),
  { loop: true, answers: fixture("detect.jsonl") },
);
const lines = createLineSplitter((line) => server.receive(line));
process.stdin.on("data", (chunk: Buffer) => lines.push(chunk));
process.stdin.on("end", () => process.exit(0));
