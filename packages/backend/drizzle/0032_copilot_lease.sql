ALTER TABLE "copilot_sessions" ADD COLUMN "lease_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "copilot_sessions" ADD COLUMN "stage_tries" integer DEFAULT 0 NOT NULL;