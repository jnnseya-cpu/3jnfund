CREATE TABLE IF NOT EXISTS "bank_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"item_id" varchar(100) NOT NULL,
	"access_token_enc" text NOT NULL,
	"institution_id" varchar(50),
	"institution_name" varchar(200),
	"account_id" varchar(100) NOT NULL,
	"account_name" varchar(200),
	"account_mask" varchar(10),
	"account_type" varchar(30),
	"account_subtype" varchar(30),
	"ownership" varchar(20) DEFAULT 'UNAVAILABLE' NOT NULL,
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"consent_at" timestamp with time zone NOT NULL,
	"last_event" varchar(80),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "bank_links" ADD CONSTRAINT "bank_links_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "bank_links_user_idx" ON "bank_links" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "bank_links_item_idx" ON "bank_links" USING btree ("item_id");