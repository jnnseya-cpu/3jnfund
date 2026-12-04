CREATE TABLE "project_translations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"lang" varchar(8) NOT NULL,
	"source_hash" varchar(64) NOT NULL,
	"status" varchar(12) DEFAULT 'RUNNING' NOT NULL,
	"items" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"source_lang" varchar(8),
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "project_translations" ADD CONSTRAINT "project_translations_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "project_translations_project_lang_idx" ON "project_translations" USING btree ("project_id","lang");