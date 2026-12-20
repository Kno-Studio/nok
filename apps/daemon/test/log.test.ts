import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createLogger } from "../src/log.ts";

describe("createLogger", () => {
  it("writes JSON lines", () => {
    const dir = mkdtempSync(join(tmpdir(), "nok-log-"));
    createLogger({ name: "daemon.log", dir }).info("started", { port: 4317 });
    const line = JSON.parse(readFileSync(join(dir, "daemon.log"), "utf8").trim());
    expect(line).toMatchObject({ level: "info", msg: "started", port: 4317 });
  });

  it("rotates past the size limit and keeps a fixed number of files", () => {
    const dir = mkdtempSync(join(tmpdir(), "nok-log-"));
    const log = createLogger({ name: "daemon.log", dir, maxBytes: 200, keep: 2 });
    for (let i = 0; i < 20; i++) log.info("line", { i });
    expect(existsSync(join(dir, "daemon.log"))).toBe(true);
    expect(existsSync(join(dir, "daemon.1.log"))).toBe(true);
    expect(existsSync(join(dir, "daemon.2.log"))).toBe(true);
    expect(existsSync(join(dir, "daemon.3.log"))).toBe(false);
    const last = readFileSync(join(dir, "daemon.log"), "utf8").trim().split("\n").at(-1) ?? "";
    expect(JSON.parse(last).i).toBe(19);
  });
});
