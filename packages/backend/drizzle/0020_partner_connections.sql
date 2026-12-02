ALTER TABLE "partner_handoffs" ADD COLUMN "last_read_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "partner_handoffs" ADD COLUMN "revoked_at" timestamp with time zone;