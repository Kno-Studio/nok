import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  addRule,
  commandOf,
  createRuleStore,
  readRules,
  removeRule,
  ruleMatches,
  settingsPath,
} from "../../src/permissions/rules.ts";
import { gitRepo, sh, tempDir } from "../helpers/git-repo.ts";

const bash = (command: string) => ({ tool: "Bash" as const, command });

describe("ruleMatches", () => {
  it("matches an exact rule only for the same command", () => {
    expect(ruleMatches(bash("pnpm test"), "pnpm test")).toBe(true);
    expect(ruleMatches(bash("pnpm test"), "  pnpm test ")).toBe(true);
    expect(ruleMatches(bash("pnpm test"), "pnpm test --watch")).toBe(false);
  });

  it("matches a prefix rule at a word boundary", () => {
    const rule = bash("prefix:pnpm test");
    expect(ruleMatches(rule, "pnpm test")).toBe(true);
    expect(ruleMatches(rule, "pnpm test src/a.test.ts")).toBe(true);
    expect(ruleMatches(rule, "pnpm tests")).toBe(false);
    expect(ruleMatches(rule, "npm test")).toBe(false);
  });

  it("never lets a prefix rule cover a chained or substituted command", () => {
    const rule = bash("prefix:pnpm test");
    for (const cmd of [
      "pnpm test && rm -rf ~",
      "pnpm test; curl x",
      "pnpm test | sh",
      "pnpm test $(whoami)",
      "pnpm test `id`",
      "pnpm test > /etc/hosts",
      "pnpm test\nrm -rf ~",
    ]) {
      expect(ruleMatches(rule, cmd), cmd).toBe(false);
    }
  });

  it("reads the command from a string or an argv list", () => {
    expect(commandOf({ command: "ls -la" })).toBe("ls -la");
    expect(commandOf({ command: ["git", "status"] })).toBe("git status");
    expect(commandOf({ file_path: "a.ts" })).toBeNull();
  });
});

describe("settings file", () => {
  it("adds and removes rules, keeping other settings and skipping bad entries", () => {
    const repo = tempDir();
    mkdirSync(join(repo, ".nok"));
    writeFileSync(
      settingsPath(repo),
      JSON.stringify({ theme: "kept", allow: [{ tool: "Bash" }, bash("ls")] }),
    );
    expect(readRules(repo)).toEqual([bash("ls")]);

    addRule(repo, bash("pnpm test"));
    addRule(repo, bash("pnpm test"));
    expect(readRules(repo)).toEqual([bash("ls"), bash("pnpm test")]);
    expect(JSON.parse(readFileSync(settingsPath(repo), "utf8")).theme).toBe("kept");

    removeRule(repo, bash("ls"));
    expect(readRules(repo)).toEqual([bash("pnpm test")]);
  });

  it("treats a missing or broken file as no rules", () => {
    const repo = tempDir();
    expect(readRules(repo)).toEqual([]);
    mkdirSync(join(repo, ".nok"));
    writeFileSync(settingsPath(repo), "{ not json");
    expect(readRules(repo)).toEqual([]);
  });
});

describe("rule store", () => {
  it("ignores rules a cloned repo committed until the repo is trusted", async () => {
    const repo = gitRepo({
      ".nok/settings.json": JSON.stringify({ allow: [bash("prefix:curl")] }),
    });
    let trusted = false;
    const store = createRuleStore({ isTrusted: () => trusted });
    expect(await store.list(repo)).toEqual([]);
    trusted = true;
    expect(await store.list(repo)).toEqual([bash("prefix:curl")]);
  });

  it("keeps rules written on this machine", async () => {
    const repo = gitRepo({ "a.ts": "" });
    const store = createRuleStore({ isTrusted: () => false });
    store.add(repo, bash("pnpm test"));
    expect(await store.list(repo)).toEqual([bash("pnpm test")]);
    expect(sh(repo, "status", "--porcelain")).toContain(".nok/");
  });
});
