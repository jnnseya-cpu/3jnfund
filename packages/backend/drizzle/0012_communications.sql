CREATE TABLE IF NOT EXISTS "comm_deliveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_key" varchar(80) NOT NULL,
	"channel" varchar(20) NOT NULL,
	"user_id" uuid,
	"recipient" varchar(200),
	"status" varchar(20) NOT NULL,
	"provider" varchar(30),
	"subject" varchar(300),
	"error" varchar(500),
	"is_test" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "notification_prefs" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "comm_deliveries" ADD CONSTRAINT "comm_deliveries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "comm_deliveries_created_idx" ON "comm_deliveries" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "comm_deliveries_user_idx" ON "comm_deliveries" USING btree ("user_id");