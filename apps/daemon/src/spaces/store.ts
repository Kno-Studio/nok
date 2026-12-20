import { randomUUID } from "node:crypto";
import { DEFAULT_PROFILE_ID, type RepoInfo, type Space } from "@nok/contracts";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import type { Db } from "../db/open.ts";
import { spaceRepos, spaces, trustedRepos } from "../db/schema.ts";
import { rpcError } from "../rpc-error.ts";
import { describeRepo, inspectRepo } from "./git.ts";

export interface SpaceStoreOptions {
  newId?: () => string;
  now?: () => number;
  inspect?: (path: string) => Promise<RepoInfo>;
  describe?: (path: string) => Promise<RepoInfo>;
}

export function createSpaceStore(
  db: Db,
  {
    newId = () => randomUUID().slice(0, 8),
    now = Date.now,
    inspect = inspectRepo,
    describe = describeRepo,
  }: SpaceStoreOptions = {},
) {
  async function checkRepos(paths: string[]): Promise<string[]> {
    const tops = await Promise.all(paths.map((p) => inspect(p).then((r) => r.path)));
    return [...new Set(tops)];
  }

  function repoPaths(spaceId: string): string[] {
    return db
      .select({ path: spaceRepos.path })
      .from(spaceRepos)
      .where(eq(spaceRepos.spaceId, spaceId))
      .orderBy(asc(spaceRepos.position))
      .all()
      .map((r) => r.path);
  }

  function row(spaceId: string) {
    const found = db
      .select()
      .from(spaces)
      .where(and(eq(spaces.id, spaceId), isNull(spaces.removedAt)))
      .get();
    if (!found) throw rpcError("not_found", "That space was removed.");
    return found;
  }

  function trustedAmong(paths: string[]): Set<string> {
    if (paths.length === 0) return new Set();
    const rows = db
      .select({ path: trustedRepos.path })
      .from(trustedRepos)
      .where(inArray(trustedRepos.path, paths))
      .all();
    return new Set(rows.map((r) => r.path));
  }

  async function toSpace(r: { id: string; name: string; profileId: string }): Promise<Space> {
    const paths = repoPaths(r.id);
    const trusted = trustedAmong(paths);
    const repos = await Promise.all(paths.map(describe));
    return {
      id: r.id,
      name: r.name,
      profileId: r.profileId,
      repos: repos.map((repo, i) => ({ ...repo, trusted: trusted.has(paths[i] as string) })),
    };
  }

  function setRepos(spaceId: string, paths: string[]) {
    db.transaction((tx) => {
      tx.delete(spaceRepos).where(eq(spaceRepos.spaceId, spaceId)).run();
      tx.insert(spaceRepos)
        .values(paths.map((path, position) => ({ spaceId, path, position })))
        .run();
    });
  }

  return {
    async list(): Promise<Space[]> {
      const rows = db
        .select()
        .from(spaces)
        .where(isNull(spaces.removedAt))
        .orderBy(asc(spaces.createdAt))
        .all();
      return Promise.all(rows.map(toSpace));
    },
    get(spaceId: string): Promise<Space> {
      return toSpace(row(spaceId));
    },
    repoPaths(spaceId: string): string[] {
      row(spaceId);
      return repoPaths(spaceId);
    },
    isEmpty(): boolean {
      return db.select({ id: spaces.id }).from(spaces).limit(1).all().length === 0;
    },
    profileOf(spaceId: string): string {
      return row(spaceId).profileId;
    },
    async create(
      name: string,
      paths: string[],
      profileId: string = DEFAULT_PROFILE_ID,
    ): Promise<Space> {
      const checked = await checkRepos(paths);
      const id = `sp_${newId()}`;
      db.insert(spaces).values({ id, name: name.trim(), profileId, createdAt: now() }).run();
      setRepos(id, checked);
      return toSpace(row(id));
    },
    async update(
      spaceId: string,
      changes: { name?: string; repoPaths?: string[]; profileId?: string },
    ) {
      row(spaceId);
      const checked = changes.repoPaths ? await checkRepos(changes.repoPaths) : undefined;
      if (changes.name || changes.profileId) {
        db.update(spaces)
          .set({
            ...(changes.name ? { name: changes.name.trim() } : {}),
            ...(changes.profileId ? { profileId: changes.profileId } : {}),
          })
          .where(eq(spaces.id, spaceId))
          .run();
      }
      if (checked) setRepos(spaceId, checked);
      return toSpace(row(spaceId));
    },
    /** Every repo of the space is trusted (and it has at least one). */
    isTrusted(spaceId: string): boolean {
      const paths = repoPaths(spaceId);
      return paths.length > 0 && trustedAmong(paths).size === paths.length;
    },
    isRepoTrusted(path: string): boolean {
      return trustedAmong([path]).size === 1;
    },
    trust(path: string, trusted: boolean): void {
      if (trusted) {
        db.insert(trustedRepos).values({ path, trustedAt: now() }).onConflictDoNothing().run();
      } else {
        db.delete(trustedRepos).where(eq(trustedRepos.path, path)).run();
      }
    },
    /** A path that belongs to some live space; rules and trust only ever touch those. */
    isKnownRepo(path: string): boolean {
      return (
        db
          .select({ path: spaceRepos.path })
          .from(spaceRepos)
          .innerJoin(spaces, eq(spaces.id, spaceRepos.spaceId))
          .where(and(eq(spaceRepos.path, path), isNull(spaces.removedAt)))
          .limit(1)
          .all().length > 0
      );
    },
    remove(spaceId: string): void {
      row(spaceId);
      db.update(spaces).set({ removedAt: now() }).where(eq(spaces.id, spaceId)).run();
    },
  };
}

export type SpaceStore = ReturnType<typeof createSpaceStore>;
