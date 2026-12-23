import { mkdirSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { claudeHistorySummary, listClaudeSessions } from "../../src/adapters/claude/history.ts";
import { tempDir } from "../helpers/git-repo.ts";

function session(dir: string, project: string, id: string, lines: unknown[], mtime: number) {
  mkdirSync(join(dir, project), { recursive: true });
  const file = join(dir, project, `${id}.jsonl`);
  writeFileSync(file, `${lines.map((l) => JSON.stringify(l)).join("\n")}\n`);
  utimesSync(file, mtime, mtime);
}

describe("Claude Code history", () => {
  it("lists sessions newest first, titled by custom title or first prompt", async () => {
    const dir = tempDir();
    session(
      dir,
      "-dev-shop-api",
      "s-old",
      [
        { type: "user", cwd: "/dev/shop-api", isMeta: true, message: { content: "<command>" } },
        { type: "user", cwd: "/dev/shop-api", message: { content: "Fix the login bug\nmore" } },
      ],
      1_000,
    );
    session(
      dir,
      "-dev-shop-web",
      "s-new",
      [
        { type: "custom-title", customTitle: "Checkout polish", sessionId: "s-new" },
        {
          type: "user",
          cwd: "/dev/shop-web/app",
          message: { content: [{ type: "text", text: "hi" }] },
        },
      ],
      2_000,
    );
    session(
      dir,
      "-skip",
      "s-meta",
      [{ type: "user", cwd: "/dev/x", isMeta: true, message: { content: "x" } }],
      3_000,
    );

    expect(await listClaudeSessions({ projectsDir: dir })).toEqual([
      {
        agent: "claude",
        id: "s-new",
        cwd: "/dev/shop-web/app",
        title: "Checkout polish",
        updatedAt: 2_000_000,
      },
      {
        agent: "claude",
        id: "s-old",
        cwd: "/dev/shop-api",
        title: "Fix the login bug",
        updatedAt: 1_000_000,
      },
    ]);
    expect(await claudeHistorySummary({ projectsDir: dir })).toEqual({ sessions: 3, projects: 3 });
  });

  it("is empty when Claude Code has no history", async () => {
    expect(await listClaudeSessions({ projectsDir: join(tempDir(), "missing") })).toEqual([]);
  });
});
