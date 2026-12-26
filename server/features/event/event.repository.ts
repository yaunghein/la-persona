import { and, desc, eq, gt, isNull, lte } from 'drizzle-orm';
import { db } from '~~/server/db';
import { event, organization } from '~~/server/db/schema';
import type {
  EventDTO,
  InsertEvent,
  SelectEvent,
} from '~~/shared/contracts/event';
import { JOIN_OPENS_BEFORE_MS } from '~~/shared/utils/event-datetime';

export function toEventDTO(row: SelectEvent): EventDTO {
  const {
    meetingUrl: _meetingUrl,
    recordingUrl: _recordingUrl,
    dayReminderSentAt: _dayReminderSentAt,
    startReminderSentAt: _startReminderSentAt,
    ...rest
  } = row;
  return {
    ...rest,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    registrationClosesAt: row.registrationClosesAt?.toISOString() ?? null,
    reminderEmailSentAt: row.reminderEmailSentAt?.toISOString() ?? null,
    afterEventEmailSentAt: row.afterEventEmailSentAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export const findEventsByOrganizationId = (organizationId: string) => {
  return db
    .select()
    .from(event)
    .where(eq(event.organizationId, organizationId))
    .orderBy(desc(event.createdAt), desc(event.id));
};

export const findPublicEventById = async (id: string) => {
  const [row] = await db
    .select({
      event,
      organizationName: organization.name,
      organizationLogo: organization.logo,
      organizationSlug: organization.slug,
      organizationThemeColor: organization.pageThemeColor,
      organizationThemeMode: organization.pageThemeMode,
    })
    .from(event)
    .innerJoin(organization, eq(organization.id, event.organizationId))
    .where(eq(event.id, id))
    .limit(1);

  return row ?? null;
};

export const insertEvent = async (values: InsertEvent) => {
  const [inserted] = await db.insert(event).values(values).returning();
  return inserted;
};

export const updateEventByIdAndOrganizationId = async (
  id: string,
  organizationId: string,
  values: Partial<InsertEvent>
) => {
  const [updated] = await db
    .update(event)
    .set(values)
    .where(and(eq(event.id, id), eq(event.organizationId, organizationId)))
    .returning();

  return updated;
};

export const deleteEventByIdAndOrganizationId = async (
  id: string,
  organizationId: string
) => {
  const [deleted] = await db
    .delete(event)
    .where(and(eq(event.id, id), eq(event.organizationId, organizationId)))
    .returning({ id: event.id, title: event.title });

  return deleted;
};

export const findEventById = async (id: string) => {
  const [row] = await db.select().from(event).where(eq(event.id, id)).limit(1);
  return row ?? null;
};

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Marks the online events whose 1-day or 15-minute reminder is due and returns
 * them. Marking first means each reminder goes out once, on any instance.
 * A window the task missed is skipped, not sent late.
 */
export async function claimDueOnlineReminders(
  kind: 'day' | 'start',
  now: Date
) {
  const column =
    kind === 'day' ? event.dayReminderSentAt : event.startReminderSentAt;
  const joinOpens = new Date(now.getTime() + JOIN_OPENS_BEFORE_MS);
  // day: starts in (15 min, 24 h]. start: starts in (0, 15 min].
  const [after, upTo] =
    kind === 'day'
      ? [joinOpens, new Date(now.getTime() + DAY_MS)]
      : [now, joinOpens];
  return db
    .update(event)
    .set(
      kind === 'day' ? { dayReminderSentAt: now } : { startReminderSentAt: now }
    )
    .where(
      and(
        eq(event.format, 'online'),
        isNull(column),
        gt(event.startsAt, after),
        lte(event.startsAt, upTo)
      )
    )
    .returning({
      id: event.id,
      title: event.title,
      organizationId: event.organizationId,
    });
}
