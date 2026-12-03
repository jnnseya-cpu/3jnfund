CREATE TABLE "error_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"fingerprint" varchar(64) NOT NULL,
	"source" varchar(10) NOT NULL,
	"route" varchar(300) NOT NULL,
	"method" varchar(10),
	"name" varchar(120),
	"message" text NOT NULL,
	"stack" text,
	"count" integer DEFAULT 1 NOT NULL,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"status" varchar(12) DEFAULT 'open' NOT NULL,
	"issue_url" text,
	"reported_at" timestamp with time zone,
	"triage" jsonb
);
--> statement-breakpoint
CREATE UNIQUE INDEX "error_events_fingerprint_idx" ON "error_events" USING btree ("fingerprint");--> statement-breakpoint
CREATE INDEX "error_events_status_idx" ON "error_events" USING btree ("status","last_seen_at");