CREATE TABLE "projects" (
	"id" serial PRIMARY KEY,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"snooze_reason" text NOT NULL,
	"stack" text DEFAULT '' NOT NULL,
	"builder_name" text DEFAULT '' NOT NULL,
	"snoozed_month" smallint,
	"badge" text NOT NULL,
	"tribute" text NOT NULL,
	"revival_tip" text NOT NULL,
	"blueprint" jsonb DEFAULT '[]' NOT NULL,
	"revival_score" integer NOT NULL,
	"ai_curated" boolean DEFAULT true NOT NULL,
	"ai_model" text DEFAULT '' NOT NULL,
	"votes" integer DEFAULT 0 NOT NULL,
	"submitter_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "votes" (
	"id" serial PRIMARY KEY,
	"project_id" integer NOT NULL,
	"voter_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "projects_popularity_idx" ON "projects" ("votes" DESC NULLS LAST,"created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "projects_badge_idx" ON "projects" ("badge");--> statement-breakpoint
CREATE INDEX "projects_submitter_created_idx" ON "projects" ("submitter_hash","created_at");--> statement-breakpoint
CREATE INDEX "projects_created_idx" ON "projects" ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "votes_project_voter_uniq" ON "votes" ("project_id","voter_hash");--> statement-breakpoint
CREATE INDEX "votes_voter_created_idx" ON "votes" ("voter_hash","created_at");--> statement-breakpoint
ALTER TABLE "votes" ADD CONSTRAINT "votes_project_id_projects_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE;