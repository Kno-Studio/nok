import type { TerminalReport } from "@nok/contracts";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createTerminals } from "../../src/pty/terminals.ts";
import { fakeSpawner } from "../helpers/fake-pty.ts";

const READY = "\x1b[?2004h";
const BUSY = "\x1b[?2004l";
const at = { spaceId: "s1", threadId: "t1", cwd: "/dev/shop-api", cols: 80, rows: 24 };

function setup() {
  const { spawn, spawned } = fakeSpawner();
  const terminals = createTerminals({ spawn, broadcast: () => {}, shell: "zsh" });
  const exec = (command: string, threadId = "t1") => {
    const ran = terminals.exec({ ...at, threadId, command });
    let told: TerminalReport | null | undefined;
    void ran.report.then((report) => {
      told = report;
    });
    return { id: ran.terminal.terminalId, told: () => told };
  };
  return { terminals, spawned, exec };
}

const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

it("types the command once the shell is ready, and tells what it printed", async () => {
  const { spawned, exec } = setup();
  const run = exec("cd shop-web\npnpm lint");
  const shell = spawned[0];
  await pass(1000);
  expect(shell?.written).toEqual([]);
  shell?.emit(`shop-api % ${READY}`);
  await pass(1000);
  expect(shell?.written).toEqual(["\x15\x1b[200~cd shop-web\npnpm lint\x1b[201~\r"]);

  shell?.emit("pnpm lint\r\n");
  shell?.emit(`${BUSY}Checked 12 files.\r\n`);
  await pass(1000);
  expect(run.told()).toBeUndefined();
  shell?.emit(`\x1b[1m\x1b[7m%\x1b[27m   \r \rshop-web % ${READY}`);
  await pass(1000);
  expect(run.told()).toEqual({
    command: "cd shop-web\npnpm lint",
    output: "Checked 12 files.",
    state: "finished",
  });
});

it("uses an idle shell of the same thread, and opens one when it's busy", async () => {
  const { terminals, spawned, exec } = setup();
  const mine = terminals.open(at);
  terminals.open({ ...at, threadId: "t2" });
  spawned[0]?.emit(READY);
  const first = exec("sleep 5");
  expect(first.id).toBe(mine.terminalId);
  expect(exec("pwd").id).not.toBe(mine.terminalId);
  expect(spawned).toHaveLength(3);
});

it("doesn't wait for a server to end", async () => {
  const { spawned, exec } = setup();
  const run = exec("pnpm dev");
  const shell = spawned[0];
  shell?.emit(READY);
  await pass(1000);
  if (shell) shell.process = "node";
  shell?.emit(`${BUSY}ready on http://localhost:3000\r\n`);
  await pass(5000);
  expect(run.told()).toMatchObject({ state: "running", output: "ready on http://localhost:3000" });
});

it("tells nothing once the terminal is closed", async () => {
  const { terminals, spawned, exec } = setup();
  const run = exec("pnpm build");
  spawned[0]?.emit(READY);
  await pass(1000);
  terminals.close(run.id);
  await pass(1000);
  expect(run.told()).toBeNull();
});
