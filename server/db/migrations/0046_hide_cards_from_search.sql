ALTER TABLE "organization" ADD COLUMN "hide_cards_from_search" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "card" ADD COLUMN "hide_from_search" boolean DEFAULT false NOT NULL;