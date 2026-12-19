import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

/** A named group of repos. Removing a space only hides it (and its threads). */
export const spaces = sqliteTable("spaces", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  createdAt: integer("created_at").notNull(),
  removedAt: integer("removed_at"),
});

/** The repos in a space, in order; the first is the working folder. */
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

export const threads = sqliteTable("threads", {
  id: text("id").primaryKey(),
  spaceId: text("space_id").references(() => spaces.id, { onDelete: "set null" }),
  createdAt: integer("created_at").notNull(),
});

/** Append-only log of sequenced thread pushes; replayed in order, it rebuilds every thread. */
export const threadEvents = sqliteTable(
  "thread_events",
  {
    seq: integer("seq").primaryKey(),
    threadId: text("thread_id")
      .notNull()
      .references(() => threads.id, { onDelete: "cascade" }),
    /** The ThreadPush as JSON. */
    push: text("push").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [index("thread_events_thread_idx").on(t.threadId, t.seq)],
);
