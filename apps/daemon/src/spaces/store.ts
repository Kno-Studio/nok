import { randomUUID } from "node:crypto";
import type { RepoInfo, Space } from "@nok/contracts";
import { and, asc, eq, isNull } from "drizzle-orm";
import type { Db } from "../db/open.ts";
import { spaceRepos, spaces } from "../db/schema.ts";
import { rpcError } from "../rpc-error.ts";
import { describeRepo, inspectRepo } from "./git.ts";

export interface SpaceStoreOptions {
  newId?: () => string;
  now?: () => number;
  /** Checks a path is a git repo; injected in tests. */
  inspect?: (path: string) => Promise<RepoInfo>;
  /** Describes a saved repo for listing (never throws). */
  describe?: (path: string) => Promise<RepoInfo>;
}

/** Spaces and their repos in SQLite. Branches are read fresh from git on every list. */
export function createSpaceStore(
  db: Db,
  {
    newId = () => randomUUID().slice(0, 8),
    now = Date.now,
    inspect = inspectRepo,
    describe = describeRepo,
  }: SpaceStoreOptions = {},
) {
  /** Checks every path, resolves each to its repo's top folder, and drops duplicates. */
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

  async function toSpace(r: { id: string; name: string }): Promise<Space> {
    return { id: r.id, name: r.name, repos: await Promise.all(repoPaths(r.id).map(describe)) };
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
    /** The space's repo paths, in order; throws not_found once removed. */
    repoPaths(spaceId: string): string[] {
      row(spaceId);
      return repoPaths(spaceId);
    },
    /** Whether any space exists yet (removed ones included), to adopt older threads once. */
    isEmpty(): boolean {
      return db.select({ id: spaces.id }).from(spaces).limit(1).all().length === 0;
    },
    async create(name: string, paths: string[]): Promise<Space> {
      const checked = await checkRepos(paths);
      const id = `sp_${newId()}`;
      db.insert(spaces).values({ id, name: name.trim(), createdAt: now() }).run();
      setRepos(id, checked);
      return toSpace({ id, name: name.trim() });
    },
    async update(spaceId: string, changes: { name?: string; repoPaths?: string[] }) {
      row(spaceId);
      const checked = changes.repoPaths ? await checkRepos(changes.repoPaths) : undefined;
      if (changes.name) {
        db.update(spaces).set({ name: changes.name.trim() }).where(eq(spaces.id, spaceId)).run();
      }
      if (checked) setRepos(spaceId, checked);
      return toSpace(row(spaceId));
    },
    remove(spaceId: string): void {
      row(spaceId);
      db.update(spaces).set({ removedAt: now() }).where(eq(spaces.id, spaceId)).run();
    },
  };
}

export type SpaceStore = ReturnType<typeof createSpaceStore>;
