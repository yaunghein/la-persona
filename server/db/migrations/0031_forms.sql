CREATE TABLE "form" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"image_key" text,
	"fields" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"is_open" boolean DEFAULT false NOT NULL,
	"closes_at" timestamp,
	"max_submissions" integer,
	"archived_at" timestamp,
	"created_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "form_source" (
	"id" text PRIMARY KEY NOT NULL,
	"form_id" text NOT NULL,
	"name" text NOT NULL,
	"archived_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "form_submission" (
	"id" text PRIMARY KEY NOT NULL,
	"form_id" text NOT NULL,
	"source_id" text NOT NULL,
	"answers" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"submitted_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "form_view" (
	"id" text PRIMARY KEY NOT NULL,
	"form_id" text NOT NULL,
	"source_id" text NOT NULL,
	"viewed_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "form" ADD CONSTRAINT "form_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "form" ADD CONSTRAINT "form_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "form_source" ADD CONSTRAINT "form_source_form_id_form_id_fk" FOREIGN KEY ("form_id") REFERENCES "public"."form"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "form_submission" ADD CONSTRAINT "form_submission_form_id_form_id_fk" FOREIGN KEY ("form_id") REFERENCES "public"."form"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "form_submission" ADD CONSTRAINT "form_submission_source_id_form_source_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."form_source"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "form_view" ADD CONSTRAINT "form_view_form_id_form_id_fk" FOREIGN KEY ("form_id") REFERENCES "public"."form"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "form_view" ADD CONSTRAINT "form_view_source_id_form_source_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."form_source"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "form_organization_idx" ON "form" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "form_source_form_idx" ON "form_source" USING btree ("form_id");--> statement-breakpoint
CREATE INDEX "form_submission_form_submitted_idx" ON "form_submission" USING btree ("form_id","submitted_at");--> statement-breakpoint
CREATE INDEX "form_submission_source_idx" ON "form_submission" USING btree ("source_id");--> statement-breakpoint
CREATE INDEX "form_view_form_viewed_idx" ON "form_view" USING btree ("form_id","viewed_at");--> statement-breakpoint
CREATE INDEX "form_view_source_idx" ON "form_view" USING btree ("source_id");