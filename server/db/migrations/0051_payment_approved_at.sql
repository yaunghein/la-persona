ALTER TABLE "subscription_payment" ADD COLUMN "approved_at" timestamp with time zone;--> statement-breakpoint
-- Payments approved after they were made: the best known approval time is the last change.
UPDATE "subscription_payment" SET "approved_at" = "updated_at" WHERE "status" = 'approved' AND "updated_at" > "created_at" + interval '1 minute';
