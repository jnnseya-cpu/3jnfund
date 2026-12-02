ALTER TABLE "projects" ADD COLUMN "founder_country" varchar(120) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "trading_markets" jsonb DEFAULT '[]'::jsonb NOT NULL;