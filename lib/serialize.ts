import { sql } from "drizzle-orm";
import { projects, votes } from "../db/schema.js";

/** Public columns only: the submitter hash never leaves the server. */
export const publicColumns = (voter: string) => ({
  id: projects.id,
  title: projects.title,
  description: projects.description,
  snoozeReason: projects.snoozeReason,
  stack: projects.stack,
  builderName: projects.builderName,
  snoozedMonth: projects.snoozedMonth,
  badge: projects.badge,
  tribute: projects.tribute,
  revivalTip: projects.revivalTip,
  blueprint: projects.blueprint,
  revivalScore: projects.revivalScore,
  aiCurated: projects.aiCurated,
  votes: projects.votes,
  createdAt: projects.createdAt,
  hasVoted: sql<boolean>`exists (select 1 from ${votes} where ${votes.projectId} = ${projects.id} and ${votes.voterHash} = ${voter})`.as(
    "has_voted",
  ),
});
