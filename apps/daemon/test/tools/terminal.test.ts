import type { PermissionMode } from "@nok/contracts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTerminals } from "../../src/pty/terminals.ts";
import { terminalTools } from "../../src/tools/terminal.ts";
import { fakeSpawner } from "../helpers/fake-pty.ts";
import { toolBench } from "../helpers/tool-bench.ts";

function setup(options: { permission?: PermissionMode; allow?: boolean } = {}) {
  const { spawn, spawned } = fakeSpawner();
  const pushes: unknown[] = [];
  const terminals = createTerminals({ spawn, broadcast: (m) => pushes.push(m), shell: "/bin/zsh" });
  const bench = toolBench((scope) => terminalTools(terminals, scope), options);
  const open = (threadId = "t1") =>
    terminals.open({ spaceId: "s1", threadId, cwd: "/dev/shop-api", cols: 80, rows: 24 });
  return { ...bench, terminals, spawned, pushes, open };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const settled = async <T>(run: Promise<T>) => {
  await vi.advanceTimersByTimeAsync(20_000);
  vi.useRealTimers();
  return run;
};

describe("terminal tools", () => {
  it("lists only the thread's own terminals", async () => {
    const { call, open } = setup();
    open("t1");
    open("t2");
    const { text } = await call("nok_terminals");
    expect(text.split("\n")).toHaveLength(1);
    expect(text).toContain("shell in /dev/shop-api, running");
  });

  it("asks once before reading a shell", async () => {
    const { call, asked, open, spawned } = setup();
    open();
    spawned[0]?.emit("$ pnpm test\r\n3 passed\r\n");
    vi.useRealTimers();
    expect((await call("nok_terminal_read")).text).toContain("3 passed");
    await call("nok_terminal_read");
    expect(asked.map((r) => r.toolName)).toEqual(["nok_terminal_read"]);
  });

  it("reads a background job without asking", async () => {
    const { call, asked, terminals } = setup();
    terminals
      .openJob({ spaceId: "s1", threadId: "t1", agent: "claude", command: "pnpm dev", cwd: "/x" })
      .output("ready on :3000\n");
    vi.useRealTimers();
    expect((await call("nok_terminal_read")).text).toContain("ready on :3000");
    expect(asked).toEqual([]);
  });

  it("types only what the user approved", async () => {
    const { call, asked, open, spawned } = setup();
    open();
    await settled(call("nok_terminal_write", { text: "git status" }));
    expect(spawned[0]?.written).toEqual(["git status\r"]);
    expect(asked[0]?.input).toEqual({ text: "git status", cwd: "/dev/shop-api" });
  });

  it("runs a server in a shell of its own when the other one is busy", async () => {
    const { call, asked, open, spawned } = setup();
    open();
    if (spawned[0]) spawned[0].process = "node";
    const run = call("nok_terminal_run", { command: "pnpm dev" });
    await vi.advanceTimersByTimeAsync(100);
    if (spawned[1]) spawned[1].process = "zsh";
    spawned[1]?.emit("% \x1b[?2004h");
    await vi.advanceTimersByTimeAsync(1000);
    spawned[1]?.emit("\x1b[?2004lready on http://localhost:3000\r\n");
    const { text } = await settled(run);
    expect(asked[0]?.input).toEqual({ command: "pnpm dev", cwd: "/dev/shop-api" });
    expect(spawned[0]?.written).toEqual([]);
    expect(spawned[1]?.written.join("")).toContain("pnpm dev");
    expect(text).toMatch(/still running\n\nready on/);
  });

  it("runs nothing without a yes, or in Plan mode", async () => {
    for (const options of [{ allow: false }, { permission: "plan" as const }]) {
      const { call, spawned } = setup(options);
      expect((await call("nok_terminal_run", { command: "pnpm dev" })).isError).toBe(true);
      expect(spawned).toEqual([]);
    }
  });

  it("types nothing when the user says no", async () => {
    const { call, open, spawned } = setup({ allow: false });
    open();
    const { text, isError } = await call("nok_terminal_write", { text: "git push" });
    expect(isError).toBe(true);
    expect(text).toBe("No.");
    expect(spawned[0]?.written).toEqual([]);
  });

  it("opens a shell every client hears about when there is none", async () => {
    const { call, spawned, pushes } = setup();
    await settled(call("nok_terminal_write", { text: "ls" }));
    expect(spawned).toHaveLength(1);
    expect(pushes[0]).toMatchObject({ kind: "terminal_opened", terminal: { threadId: "t1" } });
  });

  it("refuses hidden control characters, and everything in Plan mode", async () => {
    const hidden = setup();
    hidden.open();
    const sneaky = await hidden.call("nok_terminal_write", { text: "ls\x1b[2K" });
    expect(sneaky.isError).toBe(true);
    expect(hidden.asked).toEqual([]);
    const plan = setup({ permission: "plan" });
    plan.open();
    expect((await plan.call("nok_terminal_write", { text: "ls" })).text).toMatch(/Plan mode/);
  });

  it("doesn't ask in Full access", async () => {
    const { call, asked, open, spawned } = setup({ permission: "full_access" });
    open();
    await settled(call("nok_terminal_write", { key: "ctrl-c" }));
    expect(spawned[0]?.written).toEqual(["\x03"]);
    expect(asked).toEqual([]);
  });
});
