-- Sign-up used to store an avatar.vercel.sh gradient as the photo. With no photo, the app now shows initials.
UPDATE "user" SET "image" = NULL WHERE "image" LIKE 'https://avatar.vercel.sh/%';--> statement-breakpoint
UPDATE "card" SET "avatar_url" = NULL WHERE "avatar_url" LIKE 'https://avatar.vercel.sh/%';
