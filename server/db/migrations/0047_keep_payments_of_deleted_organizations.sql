ALTER TABLE "subscription_payment" DROP CONSTRAINT "subscription_payment_organization_id_organization_id_fk";
--> statement-breakpoint
ALTER TABLE "subscription_payment" ALTER COLUMN "organization_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "subscription_payment" ADD CONSTRAINT "subscription_payment_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE set null ON UPDATE no action;