import { lt } from 'drizzle-orm';
import { db } from '../db';
import { eventRegistrationEmail, eventRegistrationRequest } from '../db/schema';

/**
 * Deletes event forms nobody confirmed: an email and answers from someone who
 * never opened their magic link. Also deletes the magic-link send log rows
 * older than a day, which the send caps no longer count. Dry run by default;
 * pass `--delete` to remove them.
 */

// The magic link lasts 30 minutes; a day leaves room for a resend.
const MIN_AGE_MS = 24 * 60 * 60 * 1000;
const shouldDelete = process.argv.includes('--delete');

async function main() {
  const cutoff = lt(
    eventRegistrationRequest.sentAt,
    new Date(Date.now() - MIN_AGE_MS)
  );
  const stale = await db
    .select({
      eventId: eventRegistrationRequest.eventId,
      email: eventRegistrationRequest.email,
      sentAt: eventRegistrationRequest.sentAt,
    })
    .from(eventRegistrationRequest)
    .where(cutoff);
  console.log(
    `[purge-registration-requests] ${stale.length} unconfirmed forms older than a day`
  );
  for (const row of stale) {
    console.log(`  ${row.eventId}  ${row.email}  ${row.sentAt.toISOString()}`);
  }

  if (!shouldDelete) {
    console.log(
      '[purge-registration-requests] Dry run. Pass --delete to remove them.'
    );
    return;
  }
  await db.delete(eventRegistrationRequest).where(cutoff);
  console.log(`[purge-registration-requests] Deleted ${stale.length} forms.`);
  const sends = await db
    .delete(eventRegistrationEmail)
    .where(lt(eventRegistrationEmail.sentAt, new Date(Date.now() - MIN_AGE_MS)))
    .returning({ id: eventRegistrationEmail.id });
  console.log(
    `[purge-registration-requests] Deleted ${sends.length} send log rows.`
  );
}

await main();
process.exit(0);
