import { z } from "zod";
import { BADGES } from "./badges.js";

/** Strip control characters (keeps newlines/tabs) and collapse runaway whitespace. */
const clean = (s: string) =>
  s
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/[ \t]{3,}/g, "  ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const text = (min: number, max: number, label: string) =>
  z
    .string({ error: `${label} is required.` })
    .transform(clean)
    .pipe(
      z
        .string()
        .min(min, `${label} needs at least ${min} characters.`)
        .max(max, `${label} must be ${max} characters or fewer.`),
    );

const optionalText = (max: number, label: string) =>
  z
    .string()
    .optional()
    .default("")
    .transform(clean)
    .pipe(z.string().max(max, `${label} must be ${max} characters or fewer.`));

export const submissionSchema = z.object({
  title: text(2, 80, "Project name"),
  description: text(15, 600, "What it does"),
  snoozeReason: text(5, 400, "Why it got snoozed"),
  stack: optionalText(120, "Stack"),
  builderName: optionalText(40, "Builder name"),
  snoozedMonth: z
    .union([z.coerce.number().int().min(1).max(12), z.literal(""), z.null()])
    .optional()
    .transform((v) => (typeof v === "number" ? v : null)),
  // Honeypot: real humans never see this field.
  website: z.string().optional().default(""),
});

export type Submission = z.infer<typeof submissionSchema>;

export const curationSchema = z.object({
  badge: z.enum(BADGES),
  tribute: z.string().trim().min(10).max(420),
  revivalTip: z.string().trim().min(10).max(420),
  blueprint: z.array(z.string().trim().min(3).max(180)).min(3).max(3),
  revivalScore: z.coerce.number().int().min(1).max(100),
});

export type Curation = z.infer<typeof curationSchema>;

export const listQuerySchema = z.object({
  badge: z.enum(BADGES).optional(),
  limit: z.coerce.number().int().min(1).max(60).default(24),
  offset: z.coerce.number().int().min(0).max(10_000).default(0),
});

/** Turn a ZodError into a { field: message } map for inline form errors. */
export const fieldErrors = (error: z.ZodError) => {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
};
