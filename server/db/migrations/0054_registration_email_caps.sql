CREATE TABLE "event_registration_email" (
	"id" text PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "event_registration_email_email_sent_at_idx" ON "event_registration_email" USING btree ("email","sent_at");--> statement-breakpoint
CREATE INDEX "event_registration_email_sent_at_idx" ON "event_registration_email" USING btree ("sent_at");