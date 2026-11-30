ALTER TABLE "projects" ADD COLUMN "royalty_repayment_cap" double precision DEFAULT 1.5 NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "royalty_term_months" integer DEFAULT 60 NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "royalty_payout_frequency" varchar(20) DEFAULT 'QUARTERLY' NOT NULL;--> statement-breakpoint
ALTER TABLE "public"."projects" ALTER COLUMN "type" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "public"."projects" ALTER COLUMN "type" SET DATA TYPE text;--> statement-breakpoint
UPDATE "public"."projects" SET "type" = 'Equity' WHERE "type" = 'Hybrid';--> statement-breakpoint
DROP TYPE "public"."project_type";--> statement-breakpoint
CREATE TYPE "public"."project_type" AS ENUM('Equity', 'Royalty');--> statement-breakpoint
ALTER TABLE "public"."projects" ALTER COLUMN "type" SET DATA TYPE "public"."project_type" USING "type"::"public"."project_type";--> statement-breakpoint
ALTER TABLE "public"."projects" ALTER COLUMN "type" SET DEFAULT 'Equity';
