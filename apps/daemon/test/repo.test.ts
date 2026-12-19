import { mkdtempSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { resolveRepo } from "../src/repo.ts";

describe("resolveRepo", () => {
  it("prefers NOK_REPO", () => {
    const dir = realpathSync(mkdtempSync(join(tmpdir(), "nok-repo-")));
    expect(resolveRepo({ NOK_REPO: dir })).toEqual({ path: dir, name: dir.split("/").pop() });
  });

  it("falls back to the git repo containing the working folder", () => {
    const here = new URL(".", import.meta.url).pathname;
    expect(resolveRepo({}, here).path).not.toMatch(/\/test\/?$/);
  });

  it("rejects a NOK_REPO that isn't a folder", () => {
    expect(() => resolveRepo({ NOK_REPO: "/definitely/not/here" })).toThrow(/not a folder/);
  });
});
