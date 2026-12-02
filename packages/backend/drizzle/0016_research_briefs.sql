CREATE TABLE IF NOT EXISTS "ai_research_briefs" (
	"cache_key" varchar(64) PRIMARY KEY NOT NULL,
	"task" varchar(80) NOT NULL,
	"brief" text NOT NULL,
	"sources" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"provider" varchar(20),
	"model" varchar(80),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
