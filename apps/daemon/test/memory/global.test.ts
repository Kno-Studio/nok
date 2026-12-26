import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildClaudeArgs } from "../../src/adapters/claude/args.ts";
import { createFakeAdapter } from "../../src/adapters/fake.ts";
import { readGlobalMemory } from "../../src/memory/global.ts";
import { createThreadManager } from "../../src/orchestrator/threads.ts";

const dir = () => mkdtempSync(join(tmpdir(), "nok-memory-"));

describe("global memory", () => {
  it("reads GLOBAL.md when it exists", () => {
    const path = join(dir(), "GLOBAL.md");
    writeFileSync(path, "- Prefer pnpm\n");
    expect(readGlobalMemory({ path })).toBe("- Prefer pnpm\n");
  });

  it("returns nothing, and creates nothing, when the file is absent", () => {
    const path = join(dir(), "memory", "GLOBAL.md");
    expect(readGlobalMemory({ path })).toBeUndefined();
    expect(existsSync(path)).toBe(false);
  });

  it("ignores an empty file", () => {
    const path = join(dir(), "GLOBAL.md");
    writeFileSync(path, "  \n");
    expect(readGlobalMemory({ path })).toBeUndefined();
  });

  it("caps the text without splitting a character, and warns", () => {
    const path = join(dir(), "GLOBAL.md");
    writeFileSync(path, `ab${"é".repeat(10)}`);
    const warnings: string[] = [];
    const text = readGlobalMemory({ path, maxBytes: 5, warn: (m) => warnings.push(m) });
    expect(text).toBe("abé");
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("over 5 bytes");
  });

  it("goes to Claude with --append-system-prompt", () => {
    const args = buildClaudeArgs({ appendSystemPrompt: "- Prefer pnpm" });
    expect(args.slice(-2)).toEqual(["--append-system-prompt", "- Prefer pnpm"]);
    expect(buildClaudeArgs()).not.toContain("--append-system-prompt");
  });

  it("is read once per thread and reused on every turn", async () => {
    const adapter = createFakeAdapter([{ type: "done", reason: "completed" }]);
    let reads = 0;
    let idle = 0;
    const threads = createThreadManager({
      runTurn: adapter,
      publish: (p) => {
        if (p.kind === "thread_status" && p.status === "idle") idle++;
      },
      readMemory: () => `rules v${++reads}`,
    });
    const waitIdle = (n: number) =>
      new Promise<void>((r) => {
        const check = () => (idle >= n ? r() : setTimeout(check, 1));
        check();
      });
    const id = threads.start("one", "sp_1");
    await waitIdle(1);
    threads.send(id, "two");
    await waitIdle(2);
    const told = adapter.inputs.map((i) => i.systemPrompt);
    expect(told[0]).toMatch(/\n\nrules v1$/);
    expect(told[1]).toBe(told[0]);
  });
});
