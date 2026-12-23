import { homedir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultDbPath } from "../src/db/open.ts";
import { nokHome, skillsDir } from "../src/paths.ts";

describe("nokHome", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("is ~/.nok unless NOK_HOME moves it", () => {
    vi.stubEnv("NOK_HOME", "");
    expect(nokHome()).toBe(join(homedir(), ".nok"));
    vi.stubEnv("NOK_HOME", "/tmp/try");
    expect(nokHome()).toBe("/tmp/try");
    expect(skillsDir()).toBe("/tmp/try/skills");
    expect(nokHome("/home/a")).toBe("/home/a/.nok");
  });

  it("moves the database too", () => {
    vi.stubEnv("NOK_HOME", "/tmp/try");
    expect(defaultDbPath({})).toBe("/tmp/try/nok.db");
  });
});
