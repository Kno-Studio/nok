import { execFile } from "node:child_process";
import type { PullChecks, PullRequest, RepoPulls } from "@nok/contracts";
import { z } from "zod";

/** Runs GitHub's CLI in a repo, on the user's own sign-in. */
export type RunGh = (cwd: string, args: string[]) => Promise<string>;

const runGh: RunGh = (cwd, args) =>
  new Promise((resolve, reject) => {
    const env = { ...process.env, GH_PROMPT_DISABLED: "1", GH_NO_UPDATE_NOTIFIER: "1" };
    const options = { cwd, env, timeout: 30_000, maxBuffer: 32 * 1024 * 1024 };
    execFile("gh", args, options, (err, stdout, stderr) => {
      if (!err) return resolve(stdout);
      reject(err.code === "ENOENT" ? err : new Error(stderr.trim() || err.message));
    }).stdin?.end();
  });

const FIELDS =
  "number,title,state,isDraft,url,headRefName,author,additions,deletions,updatedAt".split(",");

const Check = z.object({
  status: z.string().nullish(),
  conclusion: z.string().nullish(),
  /** Older commit statuses have this in place of the other two. */
  state: z.string().nullish(),
});
const Listed = z.object({
  number: z.number(),
  title: z.string(),
  state: z.enum(["OPEN", "MERGED", "CLOSED"]),
  isDraft: z.boolean(),
  url: z.string(),
  headRefName: z.string(),
  author: z.object({ login: z.string() }).nullish(),
  additions: z.number(),
  deletions: z.number(),
  updatedAt: z.string(),
});
const WithChecks = z.object({ number: z.number(), statusCheckRollup: z.array(Check).nullish() });

const PASSED = new Set(["SUCCESS", "NEUTRAL", "SKIPPED"]);

export function checksOf(checks: z.infer<typeof Check>[]): PullChecks | null {
  if (checks.length === 0) return null;
  const pending = (c: z.infer<typeof Check>) =>
    c.state ? c.state === "PENDING" || c.state === "EXPECTED" : c.status !== "COMPLETED";
  const done = checks.filter((c) => !pending(c));
  if (done.some((c) => !PASSED.has(c.state || c.conclusion || ""))) return "failing";
  return done.length < checks.length ? "pending" : "passing";
}

const repoOf = (url: string) => new URL(url).pathname.split("/").slice(1, 3).join("/");

export function toPull(p: z.infer<typeof Listed>, checks: PullChecks | null = null): PullRequest {
  const open = p.isDraft ? "draft" : "open";
  return {
    url: p.url,
    repo: repoOf(p.url),
    number: p.number,
    title: p.title,
    state: p.state === "OPEN" ? open : p.state === "MERGED" ? "merged" : "closed",
    branch: p.headRefName,
    author: p.author?.login ?? "ghost",
    additions: p.additions,
    deletions: p.deletions,
    updatedAt: Date.parse(p.updatedAt),
    checks,
  };
}

const NOT_ON_GITHUB = /no git remotes found|none of the git remotes|not a git repository/i;

function problemOf(err: unknown): RepoPulls["problem"] {
  if ((err as NodeJS.ErrnoException)?.code === "ENOENT") {
    return { message: "Pull requests need the GitHub CLI.", fix: "brew install gh" };
  }
  const message = err instanceof Error ? err.message : String(err);
  if (/gh auth login/.test(message)) {
    return { message: "The GitHub CLI isn't signed in.", fix: "gh auth login" };
  }
  const hidden = /Could not resolve to a Repository with the name '([^']+)'/.exec(message)?.[1];
  if (hidden) {
    const text = `The account signed in to the GitHub CLI can't see ${hidden}.`;
    return { message: text, fix: "gh auth switch" };
  }
  return { message: message.split("\n")[0] ?? message, fix: null };
}

const MAX_AGE_MS = 60_000;

/** Lists pull requests by repo, and keeps each list for a minute. */
export function createPullLister({ gh = runGh, now = Date.now } = {}) {
  const kept = new Map<string, { at: number; list: Promise<RepoPulls | null> }>();

  async function ask(path: string): Promise<RepoPulls | null> {
    const list = (state: string, limit: number, fields: string[]) =>
      gh(path, [
        "pr",
        "list",
        "--state",
        state,
        "--limit",
        String(limit),
        "--json",
        fields.join(","),
      ]).then((out) => JSON.parse(out) as unknown);
    try {
      const [all, open] = await Promise.all([
        list("all", 100, FIELDS).then((raw) => z.array(Listed).parse(raw)),
        // Checks are slow to ask for, so only for the ones they matter on.
        list("open", 30, ["number", "statusCheckRollup"]).then(
          (raw) => z.array(WithChecks).parse(raw),
          () => [],
        ),
      ]);
      const checks = new Map(open.map((p) => [p.number, checksOf(p.statusCheckRollup ?? [])]));
      return { path, pulls: all.map((p) => toPull(p, checks.get(p.number))), problem: null };
    } catch (err) {
      if (err instanceof Error && NOT_ON_GITHUB.test(err.message)) return null;
      return { path, pulls: [], problem: problemOf(err) };
    }
  }

  return async function list(paths: string[], fresh = false): Promise<RepoPulls[]> {
    const lists = paths.map((path) => {
      const last = kept.get(path);
      if (last && !fresh && now() - last.at < MAX_AGE_MS) return last.list;
      const entry = { at: now(), list: ask(path) };
      kept.set(path, entry);
      // A failure may be fixed any moment, so it isn't kept.
      void entry.list.then((r) => r?.problem && kept.get(path) === entry && kept.delete(path));
      return entry.list;
    });
    return (await Promise.all(lists)).filter((r) => r !== null);
  };
}

export type ListPulls = ReturnType<typeof createPullLister>;
