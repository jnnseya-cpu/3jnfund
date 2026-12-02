CREATE TABLE IF NOT EXISTS "provider_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider" varchar(20) NOT NULL,
	"intent_id" varchar(120) NOT NULL,
	"kind" varchar(20) NOT NULL,
	"ref_id" varchar(120) NOT NULL,
	"user_id" uuid,
	"amount_minor" bigint NOT NULL,
	"currency" varchar(3) NOT NULL,
	"checkout_url" text,
	"status" varchar(20) DEFAULT 'PENDING' NOT NULL,
	"provider_status" varchar(40),
	"refund_reference" varchar(120),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "provider_payments" ADD CONSTRAINT "provider_payments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "provider_payments_intent_idx" ON "provider_payments" USING btree ("provider","intent_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "provider_payments_status_idx" ON "provider_payments" USING btree ("status");