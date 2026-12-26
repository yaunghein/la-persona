ALTER TABLE "organization" ADD COLUMN "page_theme_color" varchar(7);--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN "page_theme_mode" text;--> statement-breakpoint
ALTER TABLE "event" ADD COLUMN "theme_color" varchar(7);--> statement-breakpoint
ALTER TABLE "event" ADD COLUMN "theme_mode" text;--> statement-breakpoint
ALTER TABLE "form" ADD COLUMN "theme_color" varchar(7);--> statement-breakpoint
ALTER TABLE "form" ADD COLUMN "theme_mode" text;