CREATE TABLE IF NOT EXISTS "royalty_entitlements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"period_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"investor_id" uuid NOT NULL,
	"currency" varchar(3) NOT NULL,
	"credited_minor" bigint NOT NULL,
	"target_minor" bigint NOT NULL,
	"gross_minor" bigint NOT NULL,
	"allocated_minor" bigint NOT NULL,
	"carried_in_minor" bigint DEFAULT 0 NOT NULL,
	"payable_minor" bigint NOT NULL,
	"cap_reached" boolean DEFAULT false NOT NULL,
	"status" varchar(24) DEFAULT 'PENDING' NOT NULL,
	"transfer_reference" varchar(120),
	"attempts" integer DEFAULT 0 NOT NULL,
	"error" text,
	"paid_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "royalty_periods" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"index" integer NOT NULL,
	"period_start" timestamp with time zone NOT NULL,
	"period_end" timestamp with time zone NOT NULL,
	"due_at" timestamp with time zone NOT NULL,
	"is_final" boolean DEFAULT false NOT NULL,
	"status" varchar(24) DEFAULT 'OPEN' NOT NULL,
	"currency" varchar(3) NOT NULL,
	"basis" varchar(32) NOT NULL,
	"rate_bps" integer NOT NULL,
	"gross_receipts_minor" bigint,
	"deductions_minor" bigint,
	"basis_minor" bigint,
	"evidence" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"note" text,
	"submitted_by" uuid,
	"submitted_at" timestamp with time zone,
	"reconciliation" jsonb,
	"reconciled_at" timestamp with time zone,
	"approved_by" uuid,
	"approved_by_agent_run" uuid,
	"approved_at" timestamp with time zone,
	"pool_minor" bigint,
	"funding_minor" bigint,
	"residual_minor" bigint,
	"payment_reference" varchar(120),
	"funded_at" timestamp with time zone,
	"settled_at" timestamp with time zone,
	"dispute_reason" text,
	"overdue_notified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "royalty_payout_basis" varchar(32) DEFAULT 'NET_COLLECTED_REVENUE' NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "royalty_grace_days" integer DEFAULT 30 NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "royalty_status" varchar(20) DEFAULT 'NOT_STARTED' NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "royalty_start_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "royalty_end_at" timestamp with time zone;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "royalty_entitlements" ADD CONSTRAINT "royalty_entitlements_period_id_royalty_periods_id_fk" FOREIGN KEY ("period_id") REFERENCES "public"."royalty_periods"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "royalty_entitlements" ADD CONSTRAINT "royalty_entitlements_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "royalty_entitlements" ADD CONSTRAINT "royalty_entitlements_investor_id_users_id_fk" FOREIGN KEY ("investor_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "royalty_periods" ADD CONSTRAINT "royalty_periods_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "royalty_periods" ADD CONSTRAINT "royalty_periods_submitted_by_users_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "royalty_periods" ADD CONSTRAINT "royalty_periods_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "royalty_entitlements_period_investor" ON "royalty_entitlements" USING btree ("period_id","investor_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "royalty_entitlements_investor_idx" ON "royalty_entitlements" USING btree ("investor_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "royalty_periods_project_index" ON "royalty_periods" USING btree ("project_id","index");