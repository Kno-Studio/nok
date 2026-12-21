import { randomUUID } from "node:crypto";
import { type AgentId, DEFAULT_PROFILE_ID, type GitIdentity, type Profile } from "@nok/contracts";
import { and, asc, eq, isNull } from "drizzle-orm";
import type { Db } from "../db/open.ts";
import { profiles, spaces } from "../db/schema.ts";
import { profileMemoryPath } from "../paths.ts";
import { rpcError } from "../rpc-error.ts";

type Row = typeof profiles.$inferSelect;

export interface ProfileStoreOptions {
  newId?: () => string;
  now?: () => number;
  home?: string;
}

export function createProfileStore(
  db: Db,
  { newId = () => randomUUID().slice(0, 8), now = Date.now, home }: ProfileStoreOptions = {},
) {
  // Spaces fall back to this profile, so a database without it would hide them.
  db.insert(profiles)
    .values({ id: DEFAULT_PROFILE_ID, name: "Personal", agent: "claude", createdAt: 0 })
    .onConflictDoNothing()
    .run();

  const toProfile = (r: Row): Profile => ({
    id: r.id,
    name: r.name,
    git: r.gitName && r.gitEmail ? { name: r.gitName, email: r.gitEmail } : null,
    agent: r.agent === "codex" ? "codex" : "claude",
    memoryPath: profileMemoryPath(r.id, home),
  });

  function row(profileId: string): Row {
    const found = db.select().from(profiles).where(eq(profiles.id, profileId)).get();
    if (!found) throw rpcError("not_found", "That profile was removed.");
    return found;
  }

  const gitColumns = (git: GitIdentity | null) => ({
    gitName: git?.name ?? null,
    gitEmail: git?.email ?? null,
  });

  return {
    list(): Profile[] {
      return db
        .select()
        .from(profiles)
        .orderBy(asc(profiles.createdAt), asc(profiles.id))
        .all()
        .map(toProfile);
    },
    get(profileId: string): Profile {
      return toProfile(row(profileId));
    },
    exists(profileId: string): boolean {
      const found = db.select({ id: profiles.id }).from(profiles).where(eq(profiles.id, profileId));
      return found.get() !== undefined;
    },
    create(input: { name: string; git: GitIdentity | null; agent: AgentId }): Profile {
      const id = `pr_${newId()}`;
      db.insert(profiles)
        .values({
          id,
          name: input.name,
          agent: input.agent,
          createdAt: now(),
          ...gitColumns(input.git),
        })
        .run();
      return toProfile(row(id));
    },
    update(
      profileId: string,
      changes: { name?: string; git?: GitIdentity | null; agent?: AgentId },
    ): Profile {
      row(profileId);
      db.update(profiles)
        .set({
          ...(changes.name ? { name: changes.name } : {}),
          ...(changes.agent ? { agent: changes.agent } : {}),
          ...(changes.git !== undefined ? gitColumns(changes.git) : {}),
        })
        .where(eq(profiles.id, profileId))
        .run();
      return toProfile(row(profileId));
    },
    /** The memory file stays on disk: removing a profile never deletes what the user wrote. */
    remove(profileId: string): void {
      row(profileId);
      if (profileId === DEFAULT_PROFILE_ID) {
        throw rpcError("bad_request", "Keep at least the Personal profile.");
      }
      const inUse = db
        .select({ id: spaces.id })
        .from(spaces)
        .where(and(eq(spaces.profileId, profileId), isNull(spaces.removedAt)))
        .limit(1)
        .all();
      if (inUse.length > 0) {
        throw rpcError("bad_request", "Move this profile's spaces to another profile first.");
      }
      db.delete(profiles).where(eq(profiles.id, profileId)).run();
    },
  };
}

export type ProfileStore = ReturnType<typeof createProfileStore>;
