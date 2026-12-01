CREATE TABLE IF NOT EXISTS "copilot_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"status" varchar(24) DEFAULT 'RUNNING' NOT NULL,
	"stage" varchar(24) NOT NULL,
	"intake" jsonb NOT NULL,
	"niches" jsonb,
	"chosen_niche" jsonb,
	"plan" jsonb,
	"terms" jsonb,
	"projections" jsonb,
	"pitch" jsonb,
	"steps" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"project_id" uuid,
	"credits_spent" integer DEFAULT 0 NOT NULL,
	"credits_needed" integer DEFAULT 0 NOT NULL,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "copilot_sessions" ADD CONSTRAINT "copilot_sessions_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "copilot_sessions" ADD CONSTRAINT "copilot_sessions_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "copilot_sessions_owner_idx" ON "copilot_sessions" USING btree ("owner_id");