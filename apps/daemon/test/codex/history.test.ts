import { describe, expect, it } from "vitest";
import { createAppServerPool } from "../../src/adapters/codex/app-server.ts";
import { codexHistorySummary, listCodexSessions } from "../../src/adapters/codex/history.ts";
import { parseFixture, replaySpawn } from "../../src/adapters/codex/replay.ts";
import { codexFixture } from "../helpers/fixtures.ts";

const thread = (id: string, extra: object = {}) => ({
  id,
  name: null,
  preview: "Fix the login bug\nmore detail",
  cwd: "/dev/shop-api",
  updatedAt: 1_000,
  originator: "codex_cli_rs",
  ...extra,
});

function pool() {
  const data = [
    thread("t1"),
    thread("t2", { name: "Checkout polish", cwd: "/dev/shop-web" }),
    thread("t3", { originator: "nok" }),
    thread("t4", { preview: "<environment>" }),
  ];
  const answers = [{ _for: "thread/list", result: { data, nextCursor: null } }];
  return createAppServerPool({
    spawn: replaySpawn(parseFixture(codexFixture("detect.jsonl")), { answers }),
  });
}

describe("Codex history", () => {
  it("lists the user's sessions by name or first prompt, without Nok's own", async () => {
    expect(await listCodexSessions(pool())).toEqual([
      {
        agent: "codex",
        id: "t1",
        cwd: "/dev/shop-api",
        title: "Fix the login bug",
        updatedAt: 1_000_000,
      },
      {
        agent: "codex",
        id: "t2",
        cwd: "/dev/shop-web",
        title: "Checkout polish",
        updatedAt: 1_000_000,
      },
    ]);
  });

  it("counts sessions and folders", async () => {
    expect(await codexHistorySummary(pool())).toEqual({ sessions: 3, projects: 2 });
  });
});
