import { homedir } from "node:os";
import type { TerminalPush } from "@nok/contracts";
import { describe, expect, it } from "vitest";
import { createTerminals } from "../../src/pty/terminals.ts";
import { fakeSpawner } from "../helpers/fake-pty.ts";

function setup() {
  const { spawn, spawned } = fakeSpawner();
  const pushes: TerminalPush[] = [];
  const env: NodeJS.ProcessEnv = { HOME: "/home/shop", PATH: "/usr/bin" };
  const terminals = createTerminals({
    spawn,
    broadcast: (m) => pushes.push(m),
    shell: "/bin/zsh",
    env,
  });
  const open = () =>
    terminals.open({ spaceId: "s1", threadId: null, cwd: "/dev/shop-api", cols: 80, rows: 24 });
  return { terminals, spawned, pushes, open, env };
}

describe("terminals", () => {
  it("opens a login shell in the repo and names the tab after it", () => {
    const { spawned, open } = setup();
    const info = open();
    expect(info).toMatchObject({ title: "shop-api", cwd: "/dev/shop-api", exited: false });
    expect(spawned[0]).toMatchObject({ shell: "/bin/zsh", cwd: "/dev/shop-api", size: [80, 24] });
  });

  it("broadcasts output and replays it on attach", () => {
    const { terminals, spawned, pushes, open } = setup();
    const { terminalId } = open();
    spawned[0]?.emit("$ ls\r\n");
    spawned[0]?.emit("src\r\n");
    expect(pushes).toEqual([
      { kind: "terminal_output", terminalId, data: "$ ls\r\n" },
      { kind: "terminal_output", terminalId, data: "src\r\n" },
    ]);
    expect(terminals.attach(terminalId)).toBe("$ ls\r\nsrc\r\n");
  });

  it("passes input and size through", () => {
    const { terminals, spawned, open } = setup();
    const { terminalId } = open();
    terminals.input(terminalId, "pwd\r");
    terminals.resize(terminalId, 120, 40);
    expect(spawned[0]?.written).toEqual(["pwd\r"]);
    expect(spawned[0]?.size).toEqual([120, 40]);
  });

  it("keeps an exited shell listed until it's closed", () => {
    const { terminals, spawned, pushes, open } = setup();
    const { terminalId } = open();
    spawned[0]?.exit(0);
    expect(pushes.at(-1)).toEqual({ kind: "terminal_exit", terminalId, exitCode: 0 });
    expect(terminals.list()[0]).toMatchObject({ exited: true, exitCode: 0 });
    terminals.input(terminalId, "ignored");
    expect(spawned[0]?.written).toEqual([]);
    terminals.close(terminalId);
    expect(terminals.list()).toEqual([]);
    expect(spawned[0]?.killed).toBe(false);
  });

  it("kills a running shell on close and forgets it", () => {
    const { terminals, spawned, open } = setup();
    const { terminalId } = open();
    terminals.close(terminalId);
    expect(spawned[0]?.killed).toBe(true);
    expect(() => terminals.attach(terminalId)).toThrow(/closed/);
  });
});

describe("suggested commands", () => {
  it("runs one unlisted, and finds what it installed before saying it's done", async () => {
    const { terminals, spawned, pushes, env } = setup();
    const { terminalId } = terminals.run({ command: "install-it", cols: 80, rows: 24 });
    const [command] = spawned;
    expect(command).toMatchObject({ args: ["-ilc", "install-it"], cwd: homedir() });
    expect(terminals.list()).toEqual([]);

    command?.exit(0);
    expect(pushes).toEqual([]);
    const path = spawned[1];
    path?.emit("Welcome back!\r\n__NOK_PATH__/opt/new/bin:/usr/bin__NOK_PATH__");
    path?.exit(0);
    await expect.poll(() => pushes).toEqual([{ kind: "terminal_exit", terminalId, exitCode: 0 }]);
    expect(env.PATH).toBe(`/opt/new/bin:/usr/bin:${homedir()}/.local/bin`);
  });

  it("stops one that's closed early", () => {
    const { terminals, spawned } = setup();
    const { terminalId } = terminals.run({ command: "sign-in", cols: 80, rows: 24 });
    terminals.close(terminalId);
    expect(spawned[0]?.killed).toBe(true);
  });
});

describe("background jobs", () => {
  const job = { spaceId: "s1", threadId: "t1", agent: "codex" as const, cwd: "/dev/shop-api" };

  it("announces a job, streams its output and reports its exit once", () => {
    const { terminals, pushes } = setup();
    const handle = terminals.openJob({ ...job, command: "pnpm dev", stop: () => {} });
    const [opened] = pushes;
    expect(opened).toMatchObject({
      kind: "terminal_opened",
      terminal: { title: "pnpm dev", threadId: "t1", job: { agent: "codex", canStop: true } },
    });
    const terminalId = opened?.terminalId ?? "";
    handle.output("ready\n");
    handle.exit(0);
    handle.exit(null);
    expect(pushes.slice(1)).toEqual([
      { kind: "terminal_output", terminalId, data: "ready\n" },
      { kind: "terminal_exit", terminalId, exitCode: 0 },
    ]);
    expect(terminals.attach(terminalId)).toBe("ready\n");
  });

  it("stops a job only when its agent can, and ignores input", () => {
    const { terminals, pushes } = setup();
    let stopped = 0;
    terminals.openJob({ ...job, command: "a", stop: () => stopped++ });
    terminals.openJob({ ...job, agent: "claude", command: "b" });
    const [a, b] = pushes.map((p) => p.terminalId) as [string, string];
    terminals.input(a, "x");
    terminals.stop(a);
    expect(stopped).toBe(1);
    expect(() => terminals.stop(b)).toThrow(/can't be stopped/);
  });

  it("goes quiet once its tab is closed", () => {
    const { terminals, pushes } = setup();
    const handle = terminals.openJob({ ...job, command: "a" });
    terminals.close(pushes[0]?.terminalId ?? "");
    handle.output("x");
    handle.exit(0);
    expect(pushes).toHaveLength(1);
  });

  it("ends the thread's shells and jobs when the thread goes", () => {
    const { terminals } = setup();
    const stopped: string[] = [];
    for (const threadId of ["t1", "t2"]) {
      terminals.openJob({ ...job, threadId, command: "a", stop: () => stopped.push(threadId) });
    }
    terminals.closeThread("t1");
    expect(stopped).toEqual(["t1"]);
    expect(terminals.list().map((t) => t.threadId)).toEqual(["t2"]);
  });
});
