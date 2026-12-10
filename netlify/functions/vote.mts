import type { Config, Context } from "@netlify/functions";
import { and, eq, sql } from "drizzle-orm";
import { db } from "../../db/index.js";
import { projects, votes } from "../../db/schema.js";
import { error, json, visitorHash } from "../../lib/http.js";
import { checkVoteLimit } from "../../lib/rate-limit.js";

/**
 * POST   /api/projects/:id/vote  -> cast a "Wake Up in '27" vote (idempotent per visitor)
 * DELETE /api/projects/:id/vote  -> take it back
 */
export default async (req: Request, context: Context) => {
  const id = Number(context.params?.id);
  if (!Number.isInteger(id) || id < 1) return error(400, "Invalid project id.");
  const voter = visitorHash(context);

  try {
    const [exists] = await db.select({ id: projects.id }).from(projects).where(eq(projects.id, id)).limit(1);
    if (!exists) return error(404, "That project is not in the Hall.");

    if (req.method === "POST") {
      const limit = await checkVoteLimit(voter);
      if (!limit.ok) return error(429, limit.message, { retryAfterSeconds: limit.retryAfterSeconds });

      const inserted = await db
        .insert(votes)
        .values({ projectId: id, voterHash: voter })
        .onConflictDoNothing({ target: [votes.projectId, votes.voterHash] })
        .returning({ id: votes.id });

      if (inserted.length > 0) {
        const [row] = await db
          .update(projects)
          .set({ votes: sql`${projects.votes} + 1` })
          .where(eq(projects.id, id))
          .returning({ votes: projects.votes });
        return json({ id, votes: row.votes, hasVoted: true });
      }
    } else if (req.method === "DELETE") {
      const removed = await db
        .delete(votes)
        .where(and(eq(votes.projectId, id), eq(votes.voterHash, voter)))
        .returning({ id: votes.id });

      if (removed.length > 0) {
        const [row] = await db
          .update(projects)
          .set({ votes: sql`greatest(${projects.votes} - 1, 0)` })
          .where(eq(projects.id, id))
          .returning({ votes: projects.votes });
        return json({ id, votes: row.votes, hasVoted: false });
      }
    } else {
      return error(405, "Method not allowed.");
    }

    // No change (already voted / never voted): report current state.
    const [row] = await db.select({ votes: projects.votes }).from(projects).where(eq(projects.id, id));
    return json({ id, votes: row.votes, hasVoted: req.method === "POST" });
  } catch (err) {
    console.error("[vote] unexpected error:", err);
    return error(500, "Your vote got lost in a dream. Please try again.");
  }
};

export const config: Config = {
  path: "/api/projects/:id/vote",
  method: ["POST", "DELETE"],
};
