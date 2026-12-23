import { describe, expect, it } from "vitest";
import { createAppServerPool } from "../../src/adapters/codex/app-server.ts";
import { codexCopy } from "../../src/adapters/codex/copy.ts";
import { CODEX_DEFAULT, detectCodex } from "../../src/adapters/codex/detect.ts";
import { parseFixture, replaySpawn } from "../../src/adapters/replay.ts";
import { codexFixture } from "../helpers/fixtures.ts";

const pool = (fixture = parseFixture(codexFixture("detect.jsonl"))) =>
  createAppServerPool({ spawn: replaySpawn(fixture) });

describe("detectCodex", () => {
  it("reads the version, the plan and the model list", async () => {
    const calls: string[][] = [];
    const status = await detectCodex({
      pool: pool(),
      exec: async (_, args) => {
        calls.push(args);
        return "codex-cli 0.179.0\n";
      },
    });
    expect(calls).toEqual([["--version"]]);
    expect(status).toMatchObject({
      installed: true,
      version: "0.179.0",
      signedIn: true,
      message: null,
      plan: "ChatGPT Plus",
    });
    expect(status.models[0]).toMatchObject({
      ...CODEX_DEFAULT,
      efforts: ["low", "medium", "high", "xhigh", "max"],
      defaultEffort: "medium",
    });
    expect(status.models.length).toBeGreaterThan(1);
    expect(status.models.every((m) => m.id && m.label)).toBe(true);
  });

  it("says so when Codex isn't installed", async () => {
    const status = await detectCodex({
      pool: pool(),
      exec: () => Promise.reject(new Error("ENOENT")),
    });
    expect(status).toMatchObject({ installed: false, message: codexCopy.notInstalled });
  });

  it("says so when nobody is signed in", async () => {
    const fixture = parseFixture(codexFixture("detect.jsonl")).map((l) =>
      l._for === "account/read" ? { ...l, result: { account: null, requiresOpenaiAuth: true } } : l,
    );
    const status = await detectCodex({ pool: pool(fixture), exec: async () => "codex-cli 1.0.0" });
    expect(status).toMatchObject({
      signedIn: false,
      plan: null,
      message: codexCopy.notSignedIn,
      models: [CODEX_DEFAULT],
    });
  });
});
