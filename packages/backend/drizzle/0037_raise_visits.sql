CREATE TABLE "raise_visits" (
	"project_id" uuid NOT NULL,
	"source" varchar(24) NOT NULL,
	"day" varchar(10) NOT NULL,
	"visits" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "investments" ADD COLUMN "source" varchar(24);--> statement-breakpoint
ALTER TABLE "raise_visits" ADD CONSTRAINT "raise_visits_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "raise_visits_key" ON "raise_visits" USING btree ("project_id","source","day");