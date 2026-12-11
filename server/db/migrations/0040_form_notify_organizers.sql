ALTER TABLE "form" ADD COLUMN "notify_user_ids" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
-- The visitor confirmation email is gone; drop its flag from stored questions.
UPDATE "form" SET "fields" = (SELECT coalesce(jsonb_agg(f.value - 'sendsConfirmation' ORDER BY f.position), '[]'::jsonb) FROM jsonb_array_elements("fields") WITH ORDINALITY AS f(value, position)) WHERE "fields"::text LIKE '%sendsConfirmation%';--> statement-breakpoint
UPDATE "form_template" SET "fields" = (SELECT coalesce(jsonb_agg(f.value - 'sendsConfirmation' ORDER BY f.position), '[]'::jsonb) FROM jsonb_array_elements("fields") WITH ORDINALITY AS f(value, position)) WHERE "fields"::text LIKE '%sendsConfirmation%';--> statement-breakpoint
UPDATE "opportunity" SET "fields" = (SELECT coalesce(jsonb_agg(f.value - 'sendsConfirmation' ORDER BY f.position), '[]'::jsonb) FROM jsonb_array_elements("fields") WITH ORDINALITY AS f(value, position)) WHERE "fields"::text LIKE '%sendsConfirmation%';
