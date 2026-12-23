import type { CommitDetails, CommitRef, LogCommit } from "@nok/contracts";
import { parseNumstat } from "./changes.ts";
import { currentBranch, git } from "./exec.ts";

const FIELD = "\x1f";
const FORMAT = ["%H", "%P", "%an", "%at", "%D", "%s"].join("%x1f");

/** Reads git's full decorations, such as "HEAD -> refs/heads/main, tag: refs/tags/v1". */
export function parseRefs(text: string): { head: boolean; refs: CommitRef[] } {
  const names = text.split(", ").filter(Boolean);
  const refs = names.flatMap((entry): CommitRef[] => {
    const name = entry.replace(/^(HEAD -> |tag: )/, "");
    if (name.startsWith("refs/heads/")) return [{ kind: "branch", name: name.slice(11) }];
    if (name.startsWith("refs/tags/")) return [{ kind: "tag", name: name.slice(10) }];
    if (name.startsWith("refs/remotes/") && !name.endsWith("/HEAD")) {
      return [{ kind: "remote", name: name.slice(13) }];
    }
    return [];
  });
  return { head: names.some((n) => n === "HEAD" || n.startsWith("HEAD -> ")), refs };
}

async function hasCommits(cwd: string): Promise<boolean> {
  return (await git(cwd, ["rev-parse", "-q", "--verify", "HEAD"], { okCodes: [0, 1] })) !== "";
}

/** The branch, where it's pushed to, and the remote's main branch. */
async function nearby(cwd: string): Promise<string[]> {
  const existing = async (format: string, ...refs: string[]) =>
    (await git(cwd, ["for-each-ref", `--format=${format}`, ...refs])).split("\n").filter(Boolean);
  const branch = await currentBranch(cwd);
  const upstream = branch ? await existing("%(upstream)", `refs/heads/${branch}`) : [];
  const main = ["HEAD", "main", "master"].map((name) => `refs/remotes/origin/${name}`);
  return ["HEAD", ...(await existing("%(refname)", ...upstream, ...main))];
}

export async function listCommits(
  cwd: string,
  { all, limit }: { all: boolean; limit: number },
): Promise<{ commits: LogCommit[]; more: boolean }> {
  if (!(await hasCommits(cwd))) return { commits: [], more: false };
  const from = all ? ["HEAD", "--branches", "--remotes", "--tags"] : await nearby(cwd);
  const out = await git(cwd, [
    "log",
    "-z",
    "--no-show-signature",
    "--decorate=full",
    "--topo-order",
    `--max-count=${limit + 1}`,
    `--format=${FORMAT}`,
    ...from,
    "--",
  ]);
  const commits = out
    .split("\0")
    .filter(Boolean)
    .map((entry): LogCommit => {
      const [sha = "", parents = "", author = "", at, refs = "", ...subject] = entry.split(FIELD);
      return {
        sha,
        parents: parents.split(" ").filter(Boolean),
        subject: subject.join(FIELD),
        author,
        at: Number(at) * 1000,
        ...parseRefs(refs),
      };
    });
  return { commits: commits.slice(0, limit), more: commits.length > limit };
}

export async function readCommit(cwd: string, sha: string): Promise<CommitDetails> {
  const show = ["show", "--no-show-signature", "--no-ext-diff"];
  const [body, counts] = await Promise.all([
    git(cwd, [...show, "--no-patch", "--format=%b", sha, "--"]),
    git(cwd, [
      ...show,
      "-m",
      "--first-parent",
      "--no-renames",
      "--numstat",
      "-z",
      "--format=",
      sha,
      "--",
    ]),
  ]);
  const files = [...parseNumstat(counts)].map(([path, [additions, deletions]]) => ({
    path,
    additions,
    deletions,
  }));
  return { body: body.trim(), files };
}
