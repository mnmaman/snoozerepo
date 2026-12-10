import { and, count, eq, gt } from "drizzle-orm";
import { db } from "../db/index.js";
import { projects, votes } from "../db/schema.js";

/** Limits that keep AI Gateway credits safe while staying generous for real builders. */
export const LIMITS = {
  submissionsPerVisitorPer10Min: 3,
  submissionsPerVisitorPerDay: 12,
  submissionsGlobalPerHour: 240,
  votesPerVisitorPerHour: 150,
};

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000);

export type LimitResult = { ok: true } | { ok: false; retryAfterSeconds: number; message: string };

export async function checkSubmissionLimit(hash: string): Promise<LimitResult> {
  const [[burst], [daily], [global]] = await Promise.all([
    db
      .select({ n: count() })
      .from(projects)
      .where(and(eq(projects.submitterHash, hash), gt(projects.createdAt, minutesAgo(10)))),
    db
      .select({ n: count() })
      .from(projects)
      .where(and(eq(projects.submitterHash, hash), gt(projects.createdAt, minutesAgo(24 * 60)))),
    db.select({ n: count() }).from(projects).where(gt(projects.createdAt, minutesAgo(60))),
  ]);

  if (burst.n >= LIMITS.submissionsPerVisitorPer10Min) {
    return {
      ok: false,
      retryAfterSeconds: 600,
      message: "Easy there, night owl. You've archived 3 projects in 10 minutes. Take a short nap and try again.",
    };
  }
  if (daily.n >= LIMITS.submissionsPerVisitorPerDay) {
    return {
      ok: false,
      retryAfterSeconds: 3600,
      message: "That's 12 snoozed projects today. Impressive, honestly. Come back tomorrow for more.",
    };
  }
  if (global.n >= LIMITS.submissionsGlobalPerHour) {
    return {
      ok: false,
      retryAfterSeconds: 900,
      message: "The Hall is packed right now. Please try again in a few minutes.",
    };
  }
  return { ok: true };
}

export async function checkVoteLimit(hash: string): Promise<LimitResult> {
  const [row] = await db
    .select({ n: count() })
    .from(votes)
    .where(and(eq(votes.voterHash, hash), gt(votes.createdAt, minutesAgo(60))));
  if (row.n >= LIMITS.votesPerVisitorPerHour) {
    return { ok: false, retryAfterSeconds: 900, message: "Vote limit reached for now. Try again soon." };
  }
  return { ok: true };
}
