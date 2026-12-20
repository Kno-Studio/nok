import type { TerminalPush } from "@nok/contracts";
import { describe, expect, it } from "vitest";
import { createTerminals } from "../../src/pty/terminals.ts";
import { fakeSpawner } from "../helpers/fake-pty.ts";

function setup() {
  const { spawn, spawned } = fakeSpawner();
  const pushes: TerminalPush[] = [];
  const terminals = createTerminals({
    spawn,
    broadcast: (m) => pushes.push(m),
    shell: "/bin/zsh",
    env: { HOME: "/home/shop" },
  });
  const open = () =>
    terminals.open({ spaceId: "s1", threadId: null, cwd: "/dev/shop-api", cols: 80, rows: 24 });
  return { terminals, spawned, pushes, open };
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
