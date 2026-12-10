import type { Config, Context } from "@netlify/functions";
import { desc, eq, sql, count } from "drizzle-orm";
import { db } from "../../db/index.js";
import { projects } from "../../db/schema.js";
import { BADGES } from "../../lib/badges.js";
import { curate } from "../../lib/curator.js";
import { error, json, readJson, visitorHash } from "../../lib/http.js";
import { checkSubmissionLimit } from "../../lib/rate-limit.js";
import { publicColumns } from "../../lib/serialize.js";
import { fieldErrors, listQuerySchema, submissionSchema } from "../../lib/validation.js";

async function listProjects(req: Request, voter: string) {
  const url = new URL(req.url);
  const parsed = listQuerySchema.safeParse(Object.fromEntries(url.searchParams));
  if (!parsed.success) return error(400, "Invalid filter.", { fields: fieldErrors(parsed.error) });
  const { badge, limit, offset } = parsed.data;

  const rows = await db
    .select(publicColumns(voter))
    .from(projects)
    .where(badge ? eq(projects.badge, badge) : undefined)
    .orderBy(desc(projects.votes), desc(projects.createdAt), desc(projects.id))
    .limit(limit + 1)
    .offset(offset);

  const hasMore = rows.length > limit;
  const items = rows.slice(0, limit);

  // Hall-wide stats for the header + badge filter counts (first page only).
  let stats: unknown = undefined;
  if (offset === 0) {
    const byBadge = await db
      .select({
        badge: projects.badge,
        projects: count(),
        votes: sql<number>`coalesce(sum(${projects.votes}), 0)::int`,
      })
      .from(projects)
      .groupBy(projects.badge);
    const badges = Object.fromEntries(BADGES.map((b) => [b, 0]));
    let totalProjects = 0;
    let totalVotes = 0;
    for (const row of byBadge) {
      badges[row.badge] = row.projects;
      totalProjects += row.projects;
      totalVotes += Number(row.votes);
    }
    stats = { totalProjects, totalVotes, badges };
  }

  return json({ items, hasMore, nextOffset: hasMore ? offset + limit : null, stats });
}

async function getProject(id: number, voter: string) {
  const [row] = await db.select(publicColumns(voter)).from(projects).where(eq(projects.id, id)).limit(1);
  if (!row) return error(404, "That project is not in the Hall (yet).");
  return json({ item: row });
}

async function createProject(req: Request, voter: string) {
  let body: unknown;
  try {
    body = await readJson(req);
  } catch {
    return error(400, "Request body must be valid JSON under 16 KB.");
  }

  const parsed = submissionSchema.safeParse(body);
  if (!parsed.success) {
    return error(422, "A few fields need attention.", { fields: fieldErrors(parsed.error) });
  }
  const submission = parsed.data;

  // Honeypot tripped: pretend success without spending AI credits.
  if (submission.website) return json({ item: null, ignored: true }, 202);

  const limit = await checkSubmissionLimit(voter);
  if (!limit.ok) {
    return error(429, limit.message, { retryAfterSeconds: limit.retryAfterSeconds });
  }

  const curation = await curate(submission);

  const [inserted] = await db
    .insert(projects)
    .values({
      title: submission.title,
      description: submission.description,
      snoozeReason: submission.snoozeReason,
      stack: submission.stack,
      builderName: submission.builderName,
      snoozedMonth: submission.snoozedMonth,
      badge: curation.badge,
      tribute: curation.tribute,
      revivalTip: curation.revivalTip,
      blueprint: curation.blueprint,
      revivalScore: curation.revivalScore,
      aiCurated: curation.aiCurated,
      aiModel: curation.aiModel,
      submitterHash: voter,
    })
    .returning({ id: projects.id });

  const [item] = await db.select(publicColumns(voter)).from(projects).where(eq(projects.id, inserted.id));
  return json({ item }, 201);
}

export default async (req: Request, context: Context) => {
  const voter = visitorHash(context);
  try {
    const idParam = context.params?.id;
    if (idParam !== undefined) {
      const id = Number(idParam);
      if (!Number.isInteger(id) || id < 1) return error(400, "Invalid project id.");
      if (req.method !== "GET") return error(405, "Method not allowed.");
      return await getProject(id, voter);
    }
    if (req.method === "GET") return await listProjects(req, voter);
    if (req.method === "POST") return await createProject(req, voter);
    return error(405, "Method not allowed.");
  } catch (err) {
    console.error("[projects] unexpected error:", err);
    return error(500, "Something went bump in the night. Please try again.");
  }
};

export const config: Config = {
  path: ["/api/projects", "/api/projects/:id"],
  method: ["GET", "POST"],
};
