ALTER TABLE "event" ALTER COLUMN "location" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "event_registration" ADD COLUMN "join_token" text;--> statement-breakpoint
ALTER TABLE "event" ADD COLUMN "format" text DEFAULT 'in_person' NOT NULL;--> statement-breakpoint
ALTER TABLE "event" ADD COLUMN "meeting_url" text;--> statement-breakpoint
ALTER TABLE "event" ADD COLUMN "recording_url" text;--> statement-breakpoint
ALTER TABLE "event" ADD COLUMN "recording_visibility" text DEFAULT 'registered' NOT NULL;--> statement-breakpoint
ALTER TABLE "event" ADD COLUMN "day_reminder_sent_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "event" ADD COLUMN "start_reminder_sent_at" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "event_registration_join_token_uidx" ON "event_registration" USING btree ("join_token");--> statement-breakpoint
ALTER TABLE "event" ADD CONSTRAINT "event_format_chk" CHECK (("event"."format" = 'in_person' and "event"."location" is not null and "event"."meeting_url" is null)
        or ("event"."format" = 'online' and "event"."meeting_url" is not null and "event"."location" is null and "event"."map_url" is null));