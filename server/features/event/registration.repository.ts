import {
  and,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  lt,
  lte,
  min,
  ne,
  sql,
} from 'drizzle-orm';
import { db } from '~~/server/db';
import type { Transaction } from '~~/server/features/billing/billing.repository';
import {
  attendeeLabel,
  event,
  eventRegistration,
  eventRegistrationEmail,
  eventRegistrationRequest,
  member,
  organization,
  card,
  registrationLabel,
  user,
  type EventRegistrationSource,
} from '~~/server/db/schema';
import { countContactsByEventId } from '~~/server/features/contact/contact.repository';
import { listLabelsByRegistrationIds } from '~~/server/features/event/attendee-label.repository';
import type {
  EventOverviewStats,
  EventRegistrationStatus,
  ViewerRegistrationStatus,
} from '~~/shared/contracts/event';
import type {
  EventAttendee,
  EventQuestionStatsQuery,
} from '~~/shared/contracts/event';
import type { FormAnswers } from '~~/shared/contracts/form';
import {
  viewerDaysBetween,
  type TimezoneOffset,
} from '~~/shared/utils/datetime';
import {
  isDuringEventDays,
  joinsWaitlist,
} from '~~/shared/utils/event-datetime';
import { viewerDaySql } from '~~/server/utils/request-timezone';
import { formatCommunityRole } from '~~/shared/permissions/organization';

const COUNTED_STATUSES: EventRegistrationStatus[] = [
  'registered',
  'checked_in',
];

const AWAITING_STATUSES: EventRegistrationStatus[] = ['pending', 'waitlisted'];

export async function findRegistrationByEventAndUser(
  eventId: string,
  userId: string
) {
  const [row] = await db
    .select()
    .from(eventRegistration)
    .where(
      and(
        eq(eventRegistration.eventId, eventId),
        eq(eventRegistration.userId, userId)
      )
    )
    .limit(1);

  return row ?? null;
}

// A calendar day is at most 25 hours, so this cannot drop a row the day check would keep.
const EVENT_DAY_BOUND_MS = 26 * 60 * 60 * 1000;

/** The checked-in event whose calendar days include `now`, newest first; drives "where you met". */
export async function findLiveCheckedInEventId(userIds: string[], now: Date) {
  if (userIds.length === 0) return null;
  const rows = await db
    .select({
      id: event.id,
      startsAt: event.startsAt,
      endsAt: event.endsAt,
      timeZone: event.timeZone,
    })
    .from(eventRegistration)
    .innerJoin(event, eq(eventRegistration.eventId, event.id))
    .where(
      and(
        inArray(eventRegistration.userId, userIds),
        eq(eventRegistration.status, 'checked_in'),
        lte(event.startsAt, new Date(now.getTime() + EVENT_DAY_BOUND_MS)),
        gte(event.endsAt, new Date(now.getTime() - EVENT_DAY_BOUND_MS))
      )
    )
    .orderBy(desc(event.startsAt));
  return (
    rows.find((row) =>
      isDuringEventDays(now, row.startsAt, row.endsAt, row.timeZone)
    )?.id ?? null
  );
}

/** Events the user registered for, newest first; the choices for a contact's "where you met". */
export async function listRegisteredEvents(userId: string) {
  return db
    .select({ id: event.id, title: event.title, startsAt: event.startsAt })
    .from(eventRegistration)
    .innerJoin(event, eq(eventRegistration.eventId, event.id))
    .where(eq(eventRegistration.userId, userId))
    .orderBy(desc(event.startsAt))
    .limit(100);
}

export async function countCountedRegistrations(eventId: string) {
  const [row] = await db
    .select({ value: count() })
    .from(eventRegistration)
    .where(
      and(
        eq(eventRegistration.eventId, eventId),
        inArray(eventRegistration.status, COUNTED_STATUSES)
      )
    );

  return row?.value ?? 0;
}

/** People waiting for a seat: pending requests and the waitlist. */
export async function countAwaitingRegistrations(eventId: string) {
  const [row] = await db
    .select({ value: count() })
    .from(eventRegistration)
    .where(
      and(
        eq(eventRegistration.eventId, eventId),
        inArray(eventRegistration.status, AWAITING_STATUSES)
      )
    );

  return row?.value ?? 0;
}

export async function existsWaitlistedRegistration(eventId: string) {
  const [row] = await db
    .select({ id: eventRegistration.id })
    .from(eventRegistration)
    .where(
      and(
        eq(eventRegistration.eventId, eventId),
        eq(eventRegistration.status, 'waitlisted')
      )
    )
    .limit(1);
  return !!row;
}

export async function listRecentAttendees(
  eventId: string,
  organizationId: string,
  limit: number
) {
  const rows = await db
    .select({
      id: eventRegistration.id,
      cardAvatarUrl: card.avatarUrl,
      userImage: user.image,
    })
    .from(eventRegistration)
    .leftJoin(user, eq(user.id, eventRegistration.userId))
    .leftJoin(
      card,
      and(
        eq(card.userId, eventRegistration.userId),
        eq(card.organizationId, organizationId),
        isNull(card.removedAt)
      )
    )
    .where(
      and(
        eq(eventRegistration.eventId, eventId),
        inArray(eventRegistration.status, COUNTED_STATUSES)
      )
    )
    .orderBy(desc(eventRegistration.createdAt), desc(eventRegistration.id))
    .limit(limit);

  return rows.map((row) => ({
    id: row.id,
    avatarUrl: row.cardAvatarUrl || row.userImage || null,
  }));
}

export async function countCheckedInRegistrations(eventId: string) {
  const [row] = await db
    .select({ value: count() })
    .from(eventRegistration)
    .where(
      and(
        eq(eventRegistration.eventId, eventId),
        eq(eventRegistration.status, 'checked_in')
      )
    );

  return row?.value ?? 0;
}

export async function countRegistrationsByEventIds(eventIds: string[]) {
  if (eventIds.length === 0) return new Map<string, number>();

  const rows = await db
    .select({
      eventId: eventRegistration.eventId,
      value: count(),
    })
    .from(eventRegistration)
    .where(
      and(
        inArray(eventRegistration.eventId, eventIds),
        inArray(eventRegistration.status, COUNTED_STATUSES)
      )
    )
    .groupBy(eventRegistration.eventId);

  return new Map(rows.map((row) => [row.eventId, row.value]));
}

export async function findViewerRegistrations(
  eventIds: string[],
  userId: string
) {
  if (eventIds.length === 0) return new Map<string, EventRegistrationStatus>();

  const rows = await db
    .select({
      eventId: eventRegistration.eventId,
      status: eventRegistration.status,
    })
    .from(eventRegistration)
    .where(
      and(
        inArray(eventRegistration.eventId, eventIds),
        eq(eventRegistration.userId, userId)
      )
    );

  return new Map(rows.map((row) => [row.eventId, row.status]));
}

export function toViewerStatus(
  status: EventRegistrationStatus | undefined
): ViewerRegistrationStatus {
  return status ?? 'none';
}

export async function deleteEventRegistration(eventId: string, userId: string) {
  const [deleted] = await db
    .delete(eventRegistration)
    .where(
      and(
        eq(eventRegistration.eventId, eventId),
        eq(eventRegistration.userId, userId)
      )
    )
    .returning({ id: eventRegistration.id, status: eventRegistration.status });

  return deleted ?? null;
}

/** Checks the registration in; `null` when it was already checked in, so only one scan wins. */
export async function checkInRegistration(
  registrationId: string,
  checkedInAt: Date
) {
  const [updated] = await db
    .update(eventRegistration)
    .set({ status: 'checked_in', checkedInAt })
    .where(
      and(
        eq(eventRegistration.id, registrationId),
        ne(eventRegistration.status, 'checked_in')
      )
    )
    .returning();

  return updated ?? null;
}

export async function deleteRegistrationsForUserInOrganization(
  userId: string,
  organizationId: string,
  executor: typeof db | Transaction = db
) {
  const eventRows = await executor
    .select({ id: event.id })
    .from(event)
    .where(eq(event.organizationId, organizationId));

  const eventIds = eventRows.map((row) => row.id);
  if (eventIds.length === 0) return;

  await executor
    .delete(eventRegistration)
    .where(
      and(
        eq(eventRegistration.userId, userId),
        inArray(eventRegistration.eventId, eventIds)
      )
    );
}

export async function countCheckedInByUsersInOrganization(
  userIds: string[],
  organizationId: string
) {
  if (userIds.length === 0) return new Map<string, number>();

  const rows = await db
    .select({
      userId: eventRegistration.userId,
      value: count(),
    })
    .from(eventRegistration)
    .innerJoin(event, eq(event.id, eventRegistration.eventId))
    .where(
      and(
        eq(event.organizationId, organizationId),
        eq(eventRegistration.status, 'checked_in'),
        inArray(eventRegistration.userId, userIds)
      )
    )
    .groupBy(eventRegistration.userId);

  return new Map(rows.map((row) => [row.userId, Number(row.value)]));
}

export async function countMembersJoinedBetween(
  organizationId: string,
  from: Date,
  until: Date
) {
  if (until <= from) return 0;

  const [row] = await db
    .select({ value: count() })
    .from(member)
    .where(
      and(
        eq(member.organizationId, organizationId),
        gte(member.createdAt, from),
        lt(member.createdAt, until)
      )
    );

  return row?.value ?? 0;
}

export async function getRegistrationTrend(
  eventId: string,
  eventCreatedAt: Date,
  eventEndsAt: Date,
  timezoneOffset?: TimezoneOffset
) {
  // Registration opens when the event is created. Seeded or back-dated events
  // can hold earlier registrations, or be created after they ended; the chart
  // still runs from the first registration to the event's end, never to today.
  const [earliest] = await db
    .select({ registeredAt: min(eventRegistration.registeredAt) })
    .from(eventRegistration)
    .where(
      and(
        eq(eventRegistration.eventId, eventId),
        inArray(eventRegistration.status, COUNTED_STATUSES)
      )
    );
  const firstRegisteredAt = earliest?.registeredAt;
  const opensAt =
    firstRegisteredAt && firstRegisteredAt < eventCreatedAt
      ? firstRegisteredAt
      : eventCreatedAt;
  const days = viewerDaysBetween(
    opensAt < eventEndsAt ? opensAt : eventEndsAt,
    eventEndsAt,
    timezoneOffset
  );
  const first = days[0];
  const last = days[days.length - 1];
  if (!first || !last) return { labels: [], values: [] };

  const rows = await db
    .select({
      date: viewerDaySql(eventRegistration.registeredAt, timezoneOffset).as(
        'day'
      ),
      value: count(),
    })
    .from(eventRegistration)
    .where(
      and(
        eq(eventRegistration.eventId, eventId),
        inArray(eventRegistration.status, COUNTED_STATUSES),
        gte(eventRegistration.registeredAt, first.start),
        lt(eventRegistration.registeredAt, last.end)
      )
    )
    .groupBy(sql`day`);

  const byDay = new Map(rows.map((row) => [row.date, Number(row.value ?? 0)]));

  return {
    labels: days.map((day) => day.label),
    values: days.map((day) => byDay.get(day.key) ?? 0),
  };
}

export async function buildEventOverview(
  eventId: string,
  organizationId: string,
  eventCreatedAt: Date,
  eventEndsAt: Date,
  timezoneOffset?: TimezoneOffset
): Promise<EventOverviewStats> {
  const eventDay = viewerDaysBetween(
    eventEndsAt,
    eventEndsAt,
    timezoneOffset
  )[0];
  const membersUntil = eventDay?.end ?? eventEndsAt;

  const [
    registrations,
    checkedIn,
    newMembersJoined,
    connectionsMade,
    registrationTrend,
  ] = await Promise.all([
    countCountedRegistrations(eventId),
    countCheckedInRegistrations(eventId),
    countMembersJoinedBetween(organizationId, eventCreatedAt, membersUntil),
    countContactsByEventId(eventId),
    getRegistrationTrend(eventId, eventCreatedAt, eventEndsAt, timezoneOffset),
  ]);

  const attendanceRate =
    registrations === 0
      ? '—'
      : `${Math.round((checkedIn / registrations) * 100)}%`;

  return {
    registrations,
    checkedIn,
    attendanceRate,
    newMembersJoined,
    connectionsMade,
    registrationTrend,
  };
}

export async function listEventAttendees(
  eventId: string,
  organizationId: string
): Promise<EventAttendee[]> {
  const rows = await db
    .select({
      registration: eventRegistration,
      user,
      member,
      card,
    })
    .from(eventRegistration)
    .leftJoin(user, eq(user.id, eventRegistration.userId))
    .leftJoin(
      member,
      and(
        eq(member.userId, eventRegistration.userId),
        eq(member.organizationId, organizationId)
      )
    )
    .leftJoin(
      card,
      and(
        eq(card.userId, eventRegistration.userId),
        eq(card.organizationId, organizationId),
        // A rejoined member also has their old, removed card.
        isNull(card.removedAt)
      )
    )
    .where(eq(eventRegistration.eventId, eventId))
    .orderBy(desc(eventRegistration.createdAt), desc(eventRegistration.id));

  const [checkInCounts, labels] = await Promise.all([
    countCheckedInByUsersInOrganization(
      rows.flatMap((row) => (row.user ? [row.user.id] : [])),
      organizationId
    ),
    listLabelsByRegistrationIds(rows.map((row) => row.registration.id)),
  ]);

  return rows.map((row): EventAttendee => {
    const { registration } = row;
    if (!row.user) {
      return {
        id: registration.id,
        name: registration.guestName ?? '',
        role: registration.guestPosition ?? '',
        company: registration.guestCompany ?? '',
        status: registration.status,
        membershipStatus: 'Guest',
        joinedAt: null,
        registeredAt: registration.registeredAt.toISOString(),
        checkedInAt: registration.checkedInAt?.toISOString() ?? null,
        eventsAttended: 0,
        connectionsMade: 0,
        phone: registration.guestPhone ?? undefined,
        phoneCountryCode: registration.guestPhoneCountryCode,
        note: registration.guestNote,
        hasEmail: false,
        isWalkIn: registration.source === 'walk_in',
        labels: labels.get(registration.id) ?? [],
        answers: registration.answers,
        declineReason: registration.declineReason,
      };
    }

    const firstName = row.card?.firstName || row.user.name;
    const lastName = row.card?.lastName || '';
    const name = [firstName, lastName].filter(Boolean).join(' ').trim();

    return {
      id: row.registration.id,
      name,
      role: row.card?.position || formatCommunityRole(row.member?.role),
      company: row.card?.company || '',
      status: row.registration.status,
      membershipStatus: row.member ? 'Active' : 'Guest',
      joinedAt: row.member?.createdAt.toISOString() ?? null,
      registeredAt: row.registration.registeredAt.toISOString(),
      checkedInAt: row.registration.checkedInAt?.toISOString() ?? null,
      eventsAttended: checkInCounts.get(row.user.id) ?? 0,
      connectionsMade: 0,
      phone: row.card?.phone || undefined,
      email: row.card?.email || row.user.email,
      avatarUrl: row.card?.avatarUrl || row.user.image || undefined,
      cardSlug: row.card?.slug || undefined,
      splineUrl: row.card?.splineUrl || null,
      hasEmail: true,
      isWalkIn: row.registration.source === 'walk_in',
      labels: labels.get(row.registration.id) ?? [],
      answers: row.registration.answers,
      declineReason: row.registration.declineReason,
    };
  });
}

/**
 * Places a registration while holding a row lock on the event, so concurrent
 * sign-ups cannot exceed capacity. Pending (manual approval) registrations do
 * not take a seat. With the waitlist on, an online registration is waitlisted
 * when the event is full or others already wait; otherwise returns 'full'
 * when no seat is left.
 *
 * The new registration starts with the carry-over labels of the person's
 * latest earlier registration in the same community. This copy happens once;
 * later label edits never touch other events.
 */
export async function insertRegistrationWithinCapacity(values: {
  eventId: string;
  userId: string;
  status: EventRegistrationStatus;
  source: EventRegistrationSource;
  answers: FormAnswers;
}) {
  return db.transaction(async (tx) => {
    const [locked] = await tx
      .select({
        capacity: event.capacity,
        waitlistEnabled: event.waitlistEnabled,
        organizationId: event.organizationId,
      })
      .from(event)
      .where(eq(event.id, values.eventId))
      .for('update');
    if (!locked) return 'not_found' as const;

    let status = values.status;
    const canWaitlist =
      values.source === 'online' &&
      locked.waitlistEnabled &&
      locked.capacity != null;
    if (
      locked.capacity != null &&
      (COUNTED_STATUSES.includes(status) || canWaitlist)
    ) {
      const [taken] = await tx
        .select({
          seated:
            sql<number>`count(*) filter (where ${inArray(eventRegistration.status, COUNTED_STATUSES)})`.mapWith(
              Number
            ),
          waitlisted:
            sql<number>`count(*) filter (where ${eq(eventRegistration.status, 'waitlisted')})`.mapWith(
              Number
            ),
        })
        .from(eventRegistration)
        .where(eq(eventRegistration.eventId, values.eventId));
      const seated = taken?.seated ?? 0;
      if (
        joinsWaitlist({
          capacity: locked.capacity,
          registeredCount: seated,
          waitlistEnabled: canWaitlist,
          hasWaitlist: (taken?.waitlisted ?? 0) > 0,
        })
      ) {
        status = 'waitlisted';
      } else if (
        COUNTED_STATUSES.includes(status) &&
        seated >= locked.capacity
      ) {
        return 'full' as const;
      }
    }

    // A double submit by the same person lands here; the caller returns their existing row.
    const [inserted] = await tx
      .insert(eventRegistration)
      .values({ ...values, status })
      .onConflictDoNothing({
        target: [eventRegistration.eventId, eventRegistration.userId],
      })
      .returning();
    if (!inserted) return 'exists' as const;

    const [previous] = await tx
      .select({ id: eventRegistration.id })
      .from(eventRegistration)
      .innerJoin(event, eq(event.id, eventRegistration.eventId))
      .where(
        and(
          eq(eventRegistration.userId, values.userId),
          eq(event.organizationId, locked.organizationId),
          ne(eventRegistration.id, inserted.id)
        )
      )
      .orderBy(desc(eventRegistration.registeredAt))
      .limit(1);
    if (previous) {
      const carried = await tx
        .select({ labelId: registrationLabel.labelId })
        .from(registrationLabel)
        .innerJoin(
          attendeeLabel,
          eq(attendeeLabel.id, registrationLabel.labelId)
        )
        .where(
          and(
            eq(registrationLabel.registrationId, previous.id),
            eq(attendeeLabel.carriesOver, true)
          )
        );
      if (carried.length) {
        await tx.insert(registrationLabel).values(
          carried.map((row) => ({
            registrationId: inserted.id,
            labelId: row.labelId,
          }))
        );
      }
    }
    return inserted;
  });
}

/** A walk-in with no account, checked in as staff save them. */
export async function insertWalkInRegistration(values: {
  eventId: string;
  createdByUserId: string;
  guestName: string;
  guestPhone: string | null;
  guestPhoneCountryCode: string | null;
  guestCompany: string | null;
  guestPosition: string | null;
  guestNote: string | null;
}) {
  const now = new Date();
  const [inserted] = await db
    .insert(eventRegistration)
    .values({
      ...values,
      status: 'checked_in',
      registeredAt: now,
      checkedInAt: now,
    })
    .returning();
  return inserted!;
}

/** Moves a pending or waitlisted registration to registered if a seat is still free. */
export async function confirmRegistrationWithinCapacity(
  registrationId: string,
  eventId: string
) {
  return db.transaction(async (tx) => {
    const [locked] = await tx
      .select({ capacity: event.capacity })
      .from(event)
      .where(eq(event.id, eventId))
      .for('update');
    if (!locked) return 'not_found' as const;

    if (locked.capacity != null) {
      const [taken] = await tx
        .select({ value: count() })
        .from(eventRegistration)
        .where(
          and(
            eq(eventRegistration.eventId, eventId),
            inArray(eventRegistration.status, COUNTED_STATUSES)
          )
        );
      if ((taken?.value ?? 0) >= locked.capacity) return 'full' as const;
    }

    const [updated] = await tx
      .update(eventRegistration)
      .set({ status: 'registered' })
      .where(
        and(
          eq(eventRegistration.id, registrationId),
          inArray(eventRegistration.status, AWAITING_STATUSES)
        )
      )
      .returning();
    return updated ?? null;
  });
}

export async function findRegistrationById(registrationId: string) {
  const [row] = await db
    .select()
    .from(eventRegistration)
    .where(eq(eventRegistration.id, registrationId))
    .limit(1);
  return row ?? null;
}

/** The registration behind a personal join link, with its event. */
export async function findRegistrationWithEventByJoinToken(joinToken: string) {
  const [row] = await db
    .select({
      registration: eventRegistration,
      event,
      organizationName: organization.name,
      organizationThemeColor: organization.pageThemeColor,
      organizationThemeMode: organization.pageThemeMode,
    })
    .from(eventRegistration)
    .innerJoin(event, eq(event.id, eventRegistration.eventId))
    .innerJoin(organization, eq(organization.id, event.organizationId))
    .where(eq(eventRegistration.joinToken, joinToken))
    .limit(1);
  return row ?? null;
}

/** Declines a pending or waitlisted registration; `null` once it was decided. */
export async function declineAwaitingRegistration(
  registrationId: string,
  reason: string
) {
  const [updated] = await db
    .update(eventRegistration)
    .set({ status: 'declined', declineReason: reason })
    .where(
      and(
        eq(eventRegistration.id, registrationId),
        inArray(eventRegistration.status, AWAITING_STATUSES)
      )
    )
    .returning();
  return updated ?? null;
}

/** The events, of those given, with any registration at all (pending and declined included). */
export async function listEventIdsWithRegistrations(eventIds: string[]) {
  if (eventIds.length === 0) return new Set<string>();
  const rows = await db
    .selectDistinct({ eventId: eventRegistration.eventId })
    .from(eventRegistration)
    .where(inArray(eventRegistration.eventId, eventIds));
  return new Set(rows.map((row) => row.eventId));
}

/** Any registration, whatever its status, has answers tied to the event's questions. */
export async function existsRegistrationForEvent(eventId: string) {
  const [row] = await db
    .select({ id: eventRegistration.id })
    .from(eventRegistration)
    .where(eq(eventRegistration.eventId, eventId))
    .limit(1);
  return !!row;
}

export async function findRegistrationRequest(eventId: string, email: string) {
  const [row] = await db
    .select()
    .from(eventRegistrationRequest)
    .where(
      and(
        eq(eventRegistrationRequest.eventId, eventId),
        eq(eventRegistrationRequest.email, email)
      )
    )
    .limit(1);
  return row ?? null;
}

/** A resubmit by the same email replaces the earlier answers. */
export async function upsertRegistrationRequest(values: {
  eventId: string;
  email: string;
  name: string;
  answers: FormAnswers;
  source: EventRegistrationSource;
  sentAt: Date;
}) {
  const [row] = await db
    .insert(eventRegistrationRequest)
    .values(values)
    .onConflictDoUpdate({
      target: [
        eventRegistrationRequest.eventId,
        eventRegistrationRequest.email,
      ],
      set: {
        name: values.name,
        answers: values.answers,
        source: values.source,
        sentAt: values.sentAt,
      },
    })
    .returning();
  return row!;
}

export async function insertRegistrationEmail(email: string) {
  await db.insert(eventRegistrationEmail).values({ email });
}

/** Magic links sent since `since`, to one address or, without it, to anyone. */
export async function countRegistrationEmailsSince(
  since: Date,
  email?: string
) {
  const [row] = await db
    .select({ count: count() })
    .from(eventRegistrationEmail)
    .where(
      and(
        gte(eventRegistrationEmail.sentAt, since),
        email ? eq(eventRegistrationEmail.email, email) : undefined
      )
    );
  return row?.count ?? 0;
}

export async function deleteRegistrationRequest(id: string) {
  await db
    .delete(eventRegistrationRequest)
    .where(eq(eventRegistrationRequest.id, id));
}

/** Registrations matching the Insights filters; guests are anyone outside the organization. */
function questionStatsFilterSql(
  eventId: string,
  organizationId: string,
  filters: EventQuestionStatsQuery
) {
  const status =
    filters.status === 'active'
      ? sql`and ${eventRegistration.status} <> 'declined'`
      : sql`and ${eventRegistration.status} = ${filters.status}`;
  const source = filters.source
    ? sql`and ${eventRegistration.source} = ${filters.source}`
    : sql``;
  const label = filters.labelId
    ? sql`and exists (
        select 1 from ${registrationLabel}
        where ${registrationLabel.registrationId} = ${eventRegistration.id}
          and ${registrationLabel.labelId} = ${filters.labelId}
      )`
    : sql``;
  const isMember = sql`exists (
    select 1 from ${member}
    where ${member.organizationId} = ${organizationId}
      and ${member.userId} = ${eventRegistration.userId}
  )`;
  const membership =
    filters.membership === 'member'
      ? sql`and ${isMember}`
      : filters.membership === 'guest'
        ? sql`and not ${isMember}`
        : sql``;
  return sql`${eventRegistration.eventId} = ${eventId} ${status} ${source} ${label} ${membership}`;
}

/** Answer counts for event Insights, in the shapes the forms queries return. */
export async function countRegistrationAnswers(
  eventId: string,
  organizationId: string,
  filters: EventQuestionStatsQuery,
  fieldIds: { choice: string[]; grid: string[]; scale: string[] }
) {
  const where = questionStatsFilterSql(eventId, organizationId, filters);
  const answeredIds = [...fieldIds.choice, ...fieldIds.grid];
  const [registrations, picks, answered, gridPicks, scalePicks] =
    await Promise.all([
      db.execute<{ value: number }>(sql`
        select count(*)::int as value from ${eventRegistration} where ${where}
      `),
      fieldIds.choice.length
        ? db.execute<{
            field_id: string;
            option_id: string;
            picks: number;
          }>(sql`
            select answer.key as field_id, choice.value as option_id, count(*)::int as picks
            from ${eventRegistration},
              jsonb_each(${eventRegistration.answers}) as answer,
              jsonb_array_elements_text(
                case jsonb_typeof(answer.value)
                  when 'array' then answer.value
                  else jsonb_build_array(answer.value)
                end
              ) as choice
            where ${where} and answer.key in ${fieldIds.choice}
            group by answer.key, choice.value
          `)
        : null,
      answeredIds.length
        ? db.execute<{ field_id: string; answered: number }>(sql`
            select answer.key as field_id, count(*)::int as answered
            from ${eventRegistration}, jsonb_each(${eventRegistration.answers}) as answer
            where ${where} and answer.key in ${answeredIds}
            group by answer.key
          `)
        : null,
      fieldIds.grid.length
        ? db.execute<{
            field_id: string;
            row_id: string;
            column_id: string | null;
            picks: number;
            answered: number;
          }>(sql`
            select answer.key as field_id, grid_row.key as row_id,
              pick.value as column_id, count(*)::int as picks,
              count(distinct ${eventRegistration.id})::int as answered
            from ${eventRegistration},
              jsonb_each(${eventRegistration.answers}) as answer,
              jsonb_each(
                case jsonb_typeof(answer.value) when 'object' then answer.value else '{}'::jsonb end
              ) as grid_row,
              jsonb_array_elements_text(
                case jsonb_typeof(grid_row.value)
                  when 'array' then grid_row.value
                  else jsonb_build_array(grid_row.value)
                end
              ) as pick
            where ${where} and answer.key in ${fieldIds.grid}
            group by grouping sets ((answer.key, grid_row.key, pick.value), (answer.key, grid_row.key))
          `)
        : null,
      fieldIds.scale.length
        ? db.execute<{ field_id: string; value: number; picks: number }>(sql`
            select answer.key as field_id, (answer.value)::int as value,
              count(*)::int as picks
            from ${eventRegistration}, jsonb_each(${eventRegistration.answers}) as answer
            where ${where} and answer.key in ${fieldIds.scale}
              and jsonb_typeof(answer.value) = 'number'
            group by answer.key, answer.value
          `)
        : null,
    ]);
  return {
    registrations: registrations.rows[0]?.value ?? 0,
    picks: picks?.rows ?? [],
    answered: answered?.rows ?? [],
    gridPicks: gridPicks?.rows ?? [],
    scalePicks: scalePicks?.rows ?? [],
  };
}
