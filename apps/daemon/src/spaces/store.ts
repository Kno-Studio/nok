import { randomUUID } from "node:crypto";
import { realpath } from "node:fs/promises";
import { DEFAULT_PROFILE_ID, type RepoInfo, type Space } from "@nok/contracts";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import type { Db } from "../db/open.ts";
import { spaceRepos, spaces, trustedRepos } from "../db/schema.ts";
import { rpcError } from "../rpc-error.ts";
import { describeRepo, expandPath, inspectFolder } from "./git.ts";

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
    inspect = inspectFolder,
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

  async function toSpace(r: typeof spaces.$inferSelect): Promise<Space> {
    const paths = repoPaths(r.id);
    const trusted = trustedAmong(paths);
    const repos = await Promise.all(paths.map(describe));
    return {
      id: r.id,
      name: r.name,
      profileId: r.profileId,
      checkChanges: r.checkChanges,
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

  /** The live space of a profile holding just this folder. */
  function projectAt(path: string, profileId: string) {
    return db
      .select()
      .from(spaces)
      .innerJoin(spaceRepos, eq(spaceRepos.spaceId, spaces.id))
      .where(
        and(eq(spaceRepos.path, path), eq(spaces.profileId, profileId), isNull(spaces.removedAt)),
      )
      .orderBy(asc(spaces.createdAt))
      .all()
      .map((r) => r.spaces)
      .find((s) => repoPaths(s.id).length === 1);
  }

  async function create(name: string, paths: string[], profileId: string = DEFAULT_PROFILE_ID) {
    const checked = await checkRepos(paths);
    const id = `sp_${newId()}`;
    db.insert(spaces).values({ id, name: name.trim(), profileId, createdAt: now() }).run();
    setRepos(id, checked);
    return toSpace(row(id));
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
    checksChanges(spaceId: string): boolean {
      return row(spaceId).checkChanges;
    },
    profileOf(spaceId: string): string {
      return row(spaceId).profileId;
    },
    create,
    /** The project for a folder: the one that has it already, or a new one named after it. */
    async open(
      path: string,
      profileId: string = DEFAULT_PROFILE_ID,
    ): Promise<{ space: Space; wholeRepo: boolean }> {
      const folder = await inspect(path);
      const picked = await realpath(expandPath(path)).catch(() => folder.path);
      const known = projectAt(folder.path, profileId);
      return {
        space: known
          ? await toSpace(known)
          : await create(folder.name.slice(0, 80), [folder.path], profileId),
        wholeRepo: picked !== folder.path,
      };
    },
    async update(
      spaceId: string,
      changes: { name?: string; repoPaths?: string[]; profileId?: string; checkChanges?: boolean },
    ) {
      row(spaceId);
      const checked = changes.repoPaths ? await checkRepos(changes.repoPaths) : undefined;
      const { checkChanges } = changes;
      if (changes.name || changes.profileId || checkChanges !== undefined) {
        db.update(spaces)
          .set({
            ...(changes.name ? { name: changes.name.trim() } : {}),
            ...(changes.profileId ? { profileId: changes.profileId } : {}),
            ...(checkChanges !== undefined ? { checkChanges } : {}),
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
