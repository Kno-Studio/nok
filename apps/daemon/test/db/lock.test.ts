import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { type DataLock, lockData } from "../../src/db/lock.ts";
import { startDaemon } from "../../src/start.ts";
import { tempDir } from "../helpers/git-repo.ts";

const held: DataLock[] = [];
const children: ChildProcess[] = [];
afterEach(() => {
  for (const lock of held.splice(0)) lock.release();
  for (const child of children.splice(0)) child.kill("SIGKILL");
});
const lock = (path: string) => {
  const taken = lockData(path, { waitMs: 0 });
  held.push(taken);
  return taken;
};

/** Another process that holds the lock until it's killed. */
async function holder(path: string) {
  const module = new URL("../../src/db/lock.ts", import.meta.url).href;
  const script = `
    const { lockData } = await import(${JSON.stringify(module)});
    lockData(${JSON.stringify(path)});
    console.log("locked");
    setInterval(() => {}, 1000);
  `;
  const args = ["--import", "tsx", "--input-type=module", "-e", script];
  const child = spawn(process.execPath, args, { stdio: ["ignore", "pipe", "inherit"] });
  children.push(child);
  await once(child.stdout, "data");
  return child;
}

describe("the data lock", () => {
  it("lets one in at a time", () => {
    const path = join(tempDir(), "nok.db");
    const first = lock(path);
    expect(() => lock(path)).toThrow(/already running with the data in/);
    first.release();
    expect(() => lock(path)).not.toThrow();
  });

  it("doesn't mix up data folders", () => {
    lock(join(tempDir(), "nok.db"));
    expect(() => lock(join(tempDir(), "nok.db"))).not.toThrow();
  });

  it("holds against another process, and ends when that one crashes", async () => {
    const path = join(tempDir(), "nok.db");
    const child = await holder(path);
    expect(() => lock(path)).toThrow(/already running/);
    child.kill("SIGKILL");
    await once(child, "exit");
    expect(() => lock(path)).not.toThrow();
  });

  it("stops a second daemon before it opens the database", async () => {
    const dbPath = join(tempDir(), "nok.db");
    lock(dbPath);
    await expect(startDaemon({ port: 0, token: "t", dbPath })).rejects.toThrow(/already running/);
  });
});
