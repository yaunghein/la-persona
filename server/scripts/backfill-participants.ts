import { and, eq, inArray, notExists, sql } from 'drizzle-orm';
import { db } from '../db';
import { invitation, member, organization, user } from '../db/schema';

/**
 * Community members who never accepted an invitation joined on their own (an
 * event, the join link, the public page), so they become participants. Run it
 * only after the code that knows the `participant` role is live: older code
 * gives an unknown role no permissions. Dry run by default; pass `--apply`.
 */

const shouldApply = process.argv.includes('--apply');

async function main() {
  const rows = await db
    .select({
      memberId: member.id,
      email: user.email,
      organizationName: organization.name,
    })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .innerJoin(organization, eq(organization.id, member.organizationId))
    .where(
      and(
        eq(member.role, 'member'),
        eq(organization.type, 'community'),
        notExists(
          db
            .select({ id: invitation.id })
            .from(invitation)
            .where(
              and(
                eq(invitation.organizationId, member.organizationId),
                eq(invitation.status, 'accepted'),
                sql`lower(${invitation.email}) = lower(${user.email})`
              )
            )
        )
      )
    );
  console.log(
    `[backfill-participants] ${rows.length} community members without an accepted invitation`
  );
  for (const row of rows) {
    console.log(`  ${row.organizationName}  ${row.email}`);
  }

  if (!shouldApply) {
    console.log(
      '[backfill-participants] Dry run. Pass --apply to make them participants.'
    );
    return;
  }
  if (!rows.length) return;
  // The role check repeats, so a member promoted since the read is left alone.
  await db
    .update(member)
    .set({ role: 'participant' })
    .where(
      and(
        inArray(
          member.id,
          rows.map((row) => row.memberId)
        ),
        eq(member.role, 'member')
      )
    );
  console.log(`[backfill-participants] Updated ${rows.length} members.`);
}

await main();
process.exit(0);
