import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const profiles = sqliteTable("profiles", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  gitName: text("git_name"),
  gitEmail: text("git_email"),
  agent: text("agent").notNull().default("claude"),
  createdAt: integer("created_at").notNull(),
});

/** No foreign key: SQLite can't add one to an existing table with a default. */
export const spaces = sqliteTable("spaces", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  profileId: text("profile_id").notNull().default("pr_personal"),
  checkChanges: integer("check_changes", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at").notNull(),
  removedAt: integer("removed_at"),
});

export const spaceRepos = sqliteTable(
  "space_repos",
  {
    spaceId: text("space_id")
      .notNull()
      .references(() => spaces.id, { onDelete: "cascade" }),
    path: text("path").notNull(),
    position: integer("position").notNull(),
  },
  (t) => [primaryKey({ columns: [t.spaceId, t.path] })],
);

/** Repos the user trusts with Full access, by path. */
export const trustedRepos = sqliteTable("trusted_repos", {
  path: text("path").primaryKey(),
  trustedAt: integer("trusted_at").notNull(),
});

export const threads = sqliteTable("threads", {
  id: text("id").primaryKey(),
  spaceId: text("space_id").references(() => spaces.id, { onDelete: "set null" }),
  createdAt: integer("created_at").notNull(),
});

/** One row: the highest push number that may be in use, saved or not. */
export const pushNumbers = sqliteTable("push_numbers", {
  id: integer("id").primaryKey(),
  reserved: integer("reserved").notNull(),
});

/**
 * What's known about a thread without reading its events. Worked out from them, and worked out
 * again when `seq` isn't the thread's last one: after a crash, or a run of an older version.
 */
export const threadHeads = sqliteTable("thread_heads", {
  threadId: text("thread_id")
    .primaryKey()
    .references(() => threads.id, { onDelete: "cascade" }),
  seq: integer("seq").notNull(),
  firstSeq: integer("first_seq").notNull(),
  parentId: text("parent_id"),
  /** The thread it was copied from, as it was before `forkedAt`. */
  forkedFrom: text("forked_from"),
  forkedAt: integer("forked_at"),
  /** Erased, except for what other threads are still built from. */
  deleted: integer("deleted", { mode: "boolean" }).notNull(),
  /** JSON: every session its agents used. */
  sessions: text("sessions").notNull(),
  /** JSON: a ThreadHead, which a deleted thread doesn't have. */
  head: text("head"),
});

/** Each agent's plan limits, as last reported. */
export const planUsage = sqliteTable("plan_usage", {
  agent: text("agent").primaryKey(),
  windows: text("windows").notNull(),
});

/** Append-only log of sequenced thread pushes; replayed in order, it rebuilds every thread. */
export const threadEvents = sqliteTable(
  "thread_events",
  {
    seq: integer("seq").primaryKey(),
    threadId: text("thread_id")
      .notNull()
      .references(() => threads.id, { onDelete: "cascade" }),
    push: text("push").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [index("thread_events_thread_idx").on(t.threadId, t.seq)],
);
