CREATE TABLE IF NOT EXISTS "anon_ai_usage" (
	"visitor_key" varchar(100) PRIMARY KEY NOT NULL,
	"cost_usd" double precision DEFAULT 0 NOT NULL,
	"messages" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
