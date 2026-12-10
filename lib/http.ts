import { createHash } from "node:crypto";
import type { Context } from "@netlify/functions";

export const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store", ...headers },
  });

export const error = (status: number, message: string, extra: Record<string, unknown> = {}) =>
  json({ error: message, ...extra }, status);

/**
 * A salted, one-way fingerprint of the visitor's IP. Raw IPs are never stored;
 * the hash is only used to rate-limit submissions and de-duplicate votes.
 */
export const visitorHash = (context: Context) => {
  const ip = context.ip || "unknown";
  const salt = `snoozerepo-26:${process.env.SITE_ID ?? "local"}`;
  return createHash("sha256").update(`${salt}|${ip}`).digest("hex").slice(0, 40);
};

export const readJson = async (req: Request): Promise<unknown> => {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > 16_000) throw new Error("too_large");
  const raw = await req.text();
  if (raw.length > 16_000) throw new Error("too_large");
  return JSON.parse(raw);
};
