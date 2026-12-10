import {
  pgTable,
  serial,
  text,
  integer,
  smallint,
  jsonb,
  boolean,
  timestamp,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";

/** Every snoozed side project logged in the Hall. */
export const projects = pgTable(
  "projects",
  {
    id: serial().primaryKey(),
    title: text().notNull(),
    description: text().notNull(),
    snoozeReason: text("snooze_reason").notNull(),
    stack: text().notNull().default(""),
    builderName: text("builder_name").notNull().default(""),
    snoozedMonth: smallint("snoozed_month"),
    // AI curation output
    badge: text().notNull(),
    tribute: text().notNull(),
    revivalTip: text("revival_tip").notNull(),
    blueprint: jsonb().$type<string[]>().notNull().default([]),
    revivalScore: integer("revival_score").notNull(),
    aiCurated: boolean("ai_curated").notNull().default(true),
    aiModel: text("ai_model").notNull().default(""),
    // Community
    votes: integer().notNull().default(0),
    // Salted hash of the submitter IP, used only for rate limiting
    submitterHash: text("submitter_hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("projects_popularity_idx").on(t.votes.desc(), t.createdAt.desc()),
    index("projects_badge_idx").on(t.badge),
    index("projects_submitter_created_idx").on(t.submitterHash, t.createdAt),
    index("projects_created_idx").on(t.createdAt),
  ],
);

/** One "Wake Up in '27" vote per visitor per project. */
export const votes = pgTable(
  "votes",
  {
    id: serial().primaryKey(),
    projectId: integer("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    voterHash: text("voter_hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("votes_project_voter_uniq").on(t.projectId, t.voterHash),
    index("votes_voter_created_idx").on(t.voterHash, t.createdAt),
  ],
);

export type Project = typeof projects.$inferSelect;
