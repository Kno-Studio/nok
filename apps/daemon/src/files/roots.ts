import type { RepoRef } from "../mcp/types.ts";
import type { ThreadManager } from "../orchestrator/threads.ts";
import { rpcError } from "../rpc-error.ts";
import { labelRepos } from "../spaces/labels.ts";
import type { SpaceStore } from "../spaces/store.ts";

export interface RootDeps {
  spaces: Pick<SpaceStore, "repoPaths">;
  threads: Pick<ThreadManager, "workspace">;
}

/**
 * The folders a request may touch: the thread's repos (its worktrees, once it has them),
 * else the space's. A thread from another space is refused, not silently swapped.
 */
export function workRoots(
  { spaces, threads }: RootDeps,
  spaceId: string,
  threadId: string | null | undefined,
): RepoRef[] {
  const space = labelRepos(spaces.repoPaths(spaceId));
  if (!threadId) return space;
  const work = threads.workspace(threadId);
  if (work.spaceId !== spaceId) throw rpcError("bad_request", "That thread isn’t in this space.");
  return work.repos.length > 0 ? work.repos : space;
}

/** Where servers may run from: where the thread works, and the user's own copies. */
export function serverPlaces(deps: RootDeps, spaceId: string, threadId: string | null) {
  const work = workRoots(deps, spaceId, threadId);
  const own = labelRepos(deps.spaces.repoPaths(spaceId)).filter(
    (repo) => !work.some((w) => w.path === repo.path),
  );
  return [
    ...work.map((repo) => ({ ...repo, elsewhere: false })),
    ...own.map((repo) => ({ ...repo, elsewhere: true })),
  ];
}

export function rootNamed(roots: RepoRef[], name: string): RepoRef {
  const root = roots.find((r) => r.name === name);
  if (!root) throw rpcError("not_found", `No repo named ${name} here.`);
  return root;
}
