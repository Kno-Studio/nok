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
