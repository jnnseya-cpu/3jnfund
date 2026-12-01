CREATE TABLE IF NOT EXISTS "fx_rates" (
	"currency" varchar(3) PRIMARY KEY NOT NULL,
	"per_usd" numeric(24, 10) NOT NULL,
	"source" varchar(200) NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "preferred_currency" varchar(3);--> statement-breakpoint
-- The platform's single base currency is USD. Before launch, sample data used GBP
-- labels; those records are relabelled (amounts unchanged) so every raise,
-- payout and royalty period is in USD.
UPDATE "projects" SET "currency" = 'USD' WHERE "currency" <> 'USD';
--> statement-breakpoint
UPDATE "payouts" SET "currency" = 'USD' WHERE "currency" <> 'USD';
--> statement-breakpoint
UPDATE "royalty_periods" SET "currency" = 'USD' WHERE "currency" <> 'USD';
--> statement-breakpoint
UPDATE "royalty_entitlements" SET "currency" = 'USD' WHERE "currency" <> 'USD';
