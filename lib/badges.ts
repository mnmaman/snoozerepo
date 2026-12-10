/** The fixed set of Snooze Badges the AI curator can award. Shared by API + validation. */
export const BADGES = [
  "Scope Creep",
  "CSS Boss Fight",
  "2 AM Epiphany",
  "Dependency Hell",
  "Shiny New Framework",
  "Day Job Ate It",
  "Auth Rabbit Hole",
  "Perfectionism Spiral",
  "Naming Things",
  "Missing Co-Founder",
  "Deploy Dread",
  "Market Got There First",
] as const;

export type Badge = (typeof BADGES)[number];

export const isBadge = (value: unknown): value is Badge =>
  typeof value === "string" && (BADGES as readonly string[]).includes(value);
