import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AllowRule } from "@nok/contracts";
import { z } from "zod";
import { git } from "../git/exec.ts";

const PREFIX = "prefix:";

/** Anything that could run a second command after an allowed one. */
const CHAINING = /[;&|`$<>\n\r(){}]/;

const Settings = z.looseObject({ allow: z.array(z.unknown()).optional() });

export const settingsPath = (repoPath: string) => join(repoPath, ".nok", "settings.json");

function readSettings(repoPath: string): z.infer<typeof Settings> {
  let raw: string;
  try {
    raw = readFileSync(settingsPath(repoPath), "utf8");
  } catch {
    return {};
  }
  try {
    const parsed = Settings.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : {};
  } catch {
    return {};
  }
}

/** Bad entries are skipped, not fatal: the file is hand-editable. */
export function readRules(repoPath: string): AllowRule[] {
  const entries = readSettings(repoPath).allow ?? [];
  return entries.flatMap((entry) => {
    const rule = AllowRule.safeParse(entry);
    return rule.success ? [rule.data] : [];
  });
}

function writeRules(repoPath: string, rules: AllowRule[]) {
  const settings = { ...readSettings(repoPath), allow: rules };
  const path = settingsPath(repoPath);
  mkdirSync(join(repoPath, ".nok"), { recursive: true });
  const tmp = `${path}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(settings, null, 2)}\n`);
  renameSync(tmp, path);
}

const same = (a: AllowRule, b: AllowRule) => a.tool === b.tool && a.command === b.command;

export function addRule(repoPath: string, rule: AllowRule): void {
  const rules = readRules(repoPath);
  if (!rules.some((r) => same(r, rule))) writeRules(repoPath, [...rules, rule]);
}

export function removeRule(repoPath: string, rule: AllowRule): void {
  const rules = readRules(repoPath);
  writeRules(
    repoPath,
    rules.filter((r) => !same(r, rule)),
  );
}

/**
 * An exact rule matches only the same command. A prefix rule matches a command that starts
 * with it at a word boundary and adds no way to chain or substitute another command.
 */
export function ruleMatches(rule: AllowRule, command: string): boolean {
  const cmd = command.trim();
  if (!rule.command.startsWith(PREFIX)) return rule.command === cmd;
  const start = rule.command.slice(PREFIX.length).trim();
  if (!start || CHAINING.test(cmd)) return false;
  return cmd === start || cmd.startsWith(`${start} `);
}

export function isAllowed(rules: AllowRule[], tool: string, command: string): boolean {
  return rules.some((rule) => rule.tool === tool && ruleMatches(rule, command));
}

/** The command a Bash approval asks about, from Claude's or Codex's input. */
export function commandOf(input: unknown): string | null {
  const command = (input as { command?: unknown } | null)?.command;
  if (typeof command === "string") return command;
  // Codex sometimes sends argv.
  if (Array.isArray(command) && command.every((c) => typeof c === "string")) {
    return command.join(" ");
  }
  return null;
}

/** True when git tracks the settings file, so it may have come from someone else. */
async function isCommitted(repoPath: string): Promise<boolean> {
  try {
    await git(repoPath, ["ls-files", "--error-unmatch", "--", ".nok/settings.json"]);
    return true;
  } catch {
    return false;
  }
}

/**
 * Rules a cloned repo ships in a committed settings file only count once the user trusts
 * that repo; rules Nok wrote on this machine always do.
 */
export function createRuleStore({ isTrusted }: { isTrusted: (repoPath: string) => boolean }) {
  return {
    async list(repoPath: string): Promise<AllowRule[]> {
      const rules = readRules(repoPath);
      if (rules.length === 0 || isTrusted(repoPath)) return rules;
      return (await isCommitted(repoPath)) ? [] : rules;
    },
    add: addRule,
  };
}
