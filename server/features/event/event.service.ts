import type { H3Event } from 'h3';
import { findCardWithContextBySlug } from '~~/server/features/card/card.repository';
import {
  findMembership,
  findOrganizerCardSlug,
  findUserCardInOrganization,
} from '~~/server/features/organization/community.repository';
import {
  ensureCommunityCard,
  joinCommunity,
} from '~~/server/features/organization/community.service';
import { auth } from '~~/server/auth';
import { formatCommunityRole } from '~~/shared/permissions/organization';
import { updateUserName } from '~~/server/features/auth/user-admin.repository';
import {
  answerCsvColumns,
  mergeFields,
  submissionSchema,
  toChoiceStats,
  toGridStats,
  toScaleStats,
} from '~~/server/features/form/form-fields.service';
import { sendEventBroadcastEmail } from '~~/server/features/event/broadcast.notifications';
import { sendEventCheckInEmail } from '~~/server/features/event/check-in.notifications';
import {
  eventJoinUrl,
  formatEventDateTime,
  qrTicketImageUrl,
} from '~~/server/features/event/event-email-content';
import { findCommunitySettingByOrganizationId } from '~~/server/features/organization/community-setting.repository';
import {
  findEventsByOrganizationId,
  findPublicEventById,
  insertEvent,
  toEventDTO,
  updateEventByIdAndOrganizationId,
} from '~~/server/features/event/event.repository';
import {
  GoogleCalendarApiError,
  GoogleCalendarConsentRequiredError,
  getGoogleCalendarAccessToken,
  toGoogleEventBody,
  upsertGoogleCalendarEntry,
} from '~~/server/features/event/google-calendar.service';
import {
  buildEventOverview,
  confirmRegistrationWithinCapacity,
  countAwaitingRegistrations,
  countCountedRegistrations,
  countRegistrationAnswers,
  existsWaitlistedRegistration,
  listRecentAttendees,
  countRegistrationsByEventIds,
  declineAwaitingRegistration,
  deleteEventRegistration,
  deleteRegistrationRequest,
  existsRegistrationForEvent,
  findRegistrationByEventAndUser,
  countRegistrationEmailsSince,
  findRegistrationRequest,
  findRegistrationWithEventByJoinToken,
  findViewerRegistrations,
  insertRegistrationWithinCapacity,
  insertWalkInRegistration,
  listEventAttendees,
  listEventIdsWithRegistrations,
  toViewerStatus,
  checkInRegistration,
  insertRegistrationEmail,
  upsertRegistrationRequest,
} from '~~/server/features/event/registration.repository';
import {
  sendEventRegistrationDeclinedEmail,
  sendEventRegistrationEmails,
  sendSpotOpenedEmail,
} from '~~/server/features/event/registration.notifications';
import type { EventRegistrationSource } from '~~/server/db/schema';
import { toCsv } from '~~/server/lib/csv';
import { sanitizeRichText } from '~~/server/lib/html-sanitizer';
import { readImageSizes } from '~~/server/lib/image-dimensions';
import {
  compareCheckedInDesc,
  isAwaitingReview,
  type AddToGoogleCalendarResult,
  type AttendeeExportQuery,
  type CreateEventRequest,
  type CreateWalkInRequest,
  type EventBroadcastKind,
  type EventCollection,
  type EventDetailDTO,
  type EventDTO,
  type EventJoinLink,
  type EventJoinResult,
  type EventListItemDTO,
  type EventManageFields,
  type EventQuestionStats,
  type EventQuestionStatsQuery,
  type PublicEventDTO,
  type PublicEventViewer,
  type RegisterForEventRequest,
  type SelectEvent,
  type SubmitEventFormRequest,
  type TicketLookup,
  type UpdateEventRequest,
} from '~~/shared/contracts/event';
import {
  checkInPhase,
  eventPhase,
  eventStatus,
  joinPhase,
  registrationBlockMessage,
  registrationBlockReason,
} from '~~/shared/utils/event-datetime';
import {
  isChoiceField,
  isGridField,
  visibleFormFields,
  visitorFormFields,
  type FormAnswers,
  type FormField,
} from '~~/shared/contracts/form';
import { ROUTES } from '~~/shared/utils/routes';
import { resolvedPhoneFields } from '~~/shared/utils/phone';
import type { TimezoneOffset } from '~~/shared/utils/datetime';

type Organization = { id: string; slug: string; name: string };

function toEventValues(request: UpdateEventRequest) {
  const isOnline = request.format === 'online';
  return {
    title: request.title,
    description: sanitizeRichText(request.description),
    format: request.format,
    location: isOnline ? null : request.location,
    mapUrl: isOnline ? null : request.mapUrl || null,
    meetingUrl: isOnline ? request.meetingUrl : null,
    recordingUrl: isOnline ? (request.recordingUrl ?? null) : null,
    recordingVisibility: request.recordingVisibility,
    startsAt: new Date(request.startsAt),
    endsAt: new Date(request.endsAt),
    capacity: request.capacity,
    waitlistEnabled: request.capacity != null && request.waitlistEnabled,
    coverUrl: request.coverUrl,
    photoUrls: request.photoUrls,
    registrationMode: request.registrationMode,
    registrationClosesAt: request.registrationClosesAt
      ? new Date(request.registrationClosesAt)
      : null,
    approvalMode: request.approvalMode,
    timeZone: request.timeZone,
    themeColor: request.themeColor,
    themeMode: request.themeMode,
  };
}

/** The event as its organizers see it, meeting and recording links included. */
function toManagedEventDTO(
  row: SelectEvent,
  hasRegistrations: boolean
): EventDTO & EventManageFields {
  return {
    ...toEventDTO(row),
    meetingUrl: row.meetingUrl,
    recordingUrl: row.recordingUrl,
    hasRegistrations,
  };
}

/** Only callers who can edit an event see its meeting and recording links. */
export async function listOrganizationEvents(
  organizationId: string,
  viewerUserId: string,
  canManage: boolean
): Promise<EventCollection> {
  const rows = await findEventsByOrganizationId(organizationId);
  const eventIds = rows.map((row) => row.id);
  const [counts, viewerStatuses, organizerCardSlug, registeredEventIds] =
    await Promise.all([
      countRegistrationsByEventIds(eventIds),
      findViewerRegistrations(eventIds, viewerUserId),
      findOrganizerCardSlug(organizationId),
      canManage ? listEventIdsWithRegistrations(eventIds) : new Set<string>(),
    ]);
  return {
    items: rows.map(
      (row): EventListItemDTO => ({
        ...(canManage
          ? toManagedEventDTO(row, registeredEventIds.has(row.id))
          : toEventDTO(row)),
        registeredCount: counts.get(row.id) ?? 0,
        viewerRegistrationStatus: toViewerStatus(viewerStatuses.get(row.id)),
      })
    ),
    organizerCardSlug,
  };
}

export async function describeEvent(
  record: SelectEvent,
  viewerUserId: string,
  canManage: boolean,
  timezoneOffset?: TimezoneOffset
): Promise<EventDetailDTO> {
  const [registeredCount, viewer, overview, hasRegistrations] =
    await Promise.all([
      countCountedRegistrations(record.id),
      findRegistrationByEventAndUser(record.id, viewerUserId),
      buildEventOverview(
        record.id,
        record.organizationId,
        record.createdAt,
        record.endsAt,
        timezoneOffset
      ),
      canManage ? existsRegistrationForEvent(record.id) : false,
    ]);
  return {
    ...(canManage
      ? toManagedEventDTO(record, hasRegistrations)
      : toEventDTO(record)),
    registeredCount,
    viewerRegistrationStatus: toViewerStatus(viewer?.status),
    overview,
  };
}

/** Without a chosen zone, a new event takes its organization's. */
export async function createEvent(
  organization: { id: string; timeZone: string },
  creatorUserId: string,
  request: CreateEventRequest
) {
  const inserted = await insertEvent({
    organizationId: organization.id,
    userId: creatorUserId,
    ...toEventValues(request),
    timeZone: request.timeZone ?? organization.timeZone,
    fields: mergeFields([], request.fields ?? [], false),
  });
  if (!inserted) throw new Error('Event insert returned no row.');
  return toManagedEventDTO(inserted, false);
}

export async function updateEvent(
  record: SelectEvent,
  request: UpdateEventRequest
) {
  const hasRegistrations = await existsRegistrationForEvent(record.id);
  // Attendees already hold a QR ticket or a join link for the current format.
  if (request.format !== record.format && hasRegistrations) {
    throw conflict(
      "People have registered, so the event's format can't change.",
      'event_format_locked'
    );
  }
  const updated = await updateEventByIdAndOrganizationId(
    record.id,
    record.organizationId,
    {
      ...toEventValues(request),
      // Questions with answers keep their type; removed ones stay hidden.
      ...(request.fields && {
        fields: mergeFields(record.fields, request.fields, hasRegistrations),
      }),
    }
  );
  if (!updated) throw notFound('Event');
  return toManagedEventDTO(updated, hasRegistrations);
}

export async function listAttendees(record: SelectEvent) {
  return { items: await listEventAttendees(record.id, record.organizationId) };
}

/** Guest list, or only people who checked in. Pending approvals are left out. */
export async function exportAttendeesCsv(
  record: SelectEvent,
  roster: AttendeeExportQuery['roster']
) {
  const items = (
    await listEventAttendees(record.id, record.organizationId)
  ).filter((attendee) =>
    roster === 'checked_in'
      ? attendee.status === 'checked_in'
      : attendee.status === 'registered' || attendee.status === 'checked_in'
  );
  if (roster === 'checked_in') items.sort(compareCheckedInDesc);
  const when = (value: string | null) =>
    value ? formatEventDateTime(new Date(value), record.timeZone) : '';
  const columns = answerCsvColumns(record.fields);
  const isOnline = record.format === 'online';
  const checkedInLabel = isOnline ? 'Joined' : 'Checked-in';
  return {
    rows: items.length,
    csv: toCsv([
      [
        'Name',
        'Email',
        'Phone',
        'Job title',
        'Company',
        'Status',
        'Registered at',
        isOnline ? 'Joined at' : 'Checked in at',
        'Labels',
        ...(isOnline ? [] : ['Walk-in']),
        ...columns.map((column) => column.header),
      ],
      ...items.map((attendee) => [
        attendee.name,
        attendee.hasEmail ? (attendee.email ?? '') : 'No Email',
        attendee.phone ?? '',
        attendee.role,
        attendee.company,
        attendee.status === 'checked_in' ? checkedInLabel : 'Registered',
        when(attendee.registeredAt),
        when(attendee.checkedInAt),
        attendee.labels.map((label) => label.name).join(', '),
        ...(isOnline ? [] : [attendee.isWalkIn ? 'Yes' : '']),
        ...columns.map((column) => column.value(attendee.answers)),
      ]),
    ]),
  };
}

function assertRegistrationOpen(record: SelectEvent, registeredCount: number) {
  const block = registrationBlockReason({
    startsAt: record.startsAt,
    endsAt: record.endsAt,
    registrationMode: record.registrationMode,
    registrationClosesAt: record.registrationClosesAt,
    capacity: record.capacity,
    registeredCount,
    waitlistEnabled: record.waitlistEnabled,
  });
  if (!block) return;
  const message = registrationBlockMessage(block);
  throw block === 'full'
    ? conflict(message, 'event_full')
    : forbidden(message, `registration_${block}`);
}

/** Answers are checked against the event's current questions. */
function parseRegistrationAnswers(
  record: SelectEvent,
  answers: Record<string, unknown>,
  version: string | undefined
): FormAnswers {
  const parsed = submissionSchema(
    visibleFormFields(record.fields),
    ''
  ).safeParse(answers);
  if (parsed.success) return parsed.data as FormAnswers;
  if (version !== record.updatedAt.toISOString()) {
    throw conflict(
      'This event was just updated. Please refresh.',
      'event_changed'
    );
  }
  throw validationFailed(parsed.error);
}

/** Whether a new registration from this page is allowed right now. */
async function assertCanRegister(
  record: SelectEvent,
  source: EventRegistrationSource
) {
  const registeredCount = await countCountedRegistrations(record.id);
  if (source === 'online') {
    assertRegistrationOpen(record, registeredCount);
    return;
  }
  assertInPerson(record);
  assertWalkInWindow(record);
  assertSelfWalkInMode(record);
  if (record.capacity != null && registeredCount >= record.capacity) {
    throw conflict(registrationBlockMessage('full'), 'event_full');
  }
}

async function loadPublicEvent(eventId: string) {
  const row = await findPublicEventById(eventId);
  if (!row) throw notFound('Event');
  return {
    record: row.event,
    organization: {
      id: row.event.organizationId,
      slug: row.organizationSlug,
      name: row.organizationName,
    },
  };
}

// The magic link can't go out again sooner than this.
const RESEND_AFTER_MS = 60_000;
// Caps by address and platform-wide instead of by IP: a venue's Wi-Fi, a VPN
// exit or a mobile carrier puts many real people behind one IP.
const MAX_EMAILS_PER_ADDRESS_PER_DAY = 10;
const MAX_EMAILS_PER_HOUR = 5000;
const HOUR_MS = 60 * 60 * 1000;

/**
 * Saves the event form of a visitor who isn't signed in and emails them a
 * magic link; signing in with it registers them. The response never says
 * whether the email has an account.
 */
export async function submitEventForm(
  h3Event: H3Event,
  eventId: string,
  request: SubmitEventFormRequest
) {
  const { record } = await loadPublicEvent(eventId);
  await assertCanRegister(record, request.source);
  const answers = parseRegistrationAnswers(
    record,
    request.answers,
    request.version
  );

  const previous = await findRegistrationRequest(record.id, request.email);
  let result: 'sent' | 'throttled' | 'address_limit' =
    !previous || Date.now() - previous.sentAt.getTime() >= RESEND_AFTER_MS
      ? 'sent'
      : 'throttled';
  if (result === 'sent') {
    const [toAddress, toAnyone] = await Promise.all([
      countRegistrationEmailsSince(
        new Date(Date.now() - 24 * HOUR_MS),
        request.email
      ),
      countRegistrationEmailsSince(new Date(Date.now() - HOUR_MS)),
    ]);
    if (toAnyone >= MAX_EMAILS_PER_HOUR) {
      enrichLog(h3Event, {
        registration_request: { event_id: record.id, result: 'global_limit' },
      });
      throw tooManyRequests(
        'Too many sign-ups right now. Please try again in a few minutes.',
        'registration_email_limit'
      );
    }
    // Silent, like the resend throttle: the response never says what an address has received.
    if (toAddress >= MAX_EMAILS_PER_ADDRESS_PER_DAY) result = 'address_limit';
  }
  const shouldSend = result === 'sent';
  const saved = await upsertRegistrationRequest({
    eventId: record.id,
    email: request.email,
    name: request.name,
    answers,
    source: request.source,
    sentAt: shouldSend || !previous ? new Date() : previous.sentAt,
  });
  enrichLog(h3Event, {
    organization_id: record.organizationId,
    registration_request: {
      id: saved.id,
      event_id: record.id,
      source: request.source,
      result,
    },
    email: { attempted: shouldSend, to: [request.email] },
  });
  if (!shouldSend) return;

  await insertRegistrationEmail(request.email);
  // The event path in the link also gives the email its event wording.
  await auth.api.signInMagicLink({
    body: {
      email: request.email,
      name: request.name,
      callbackURL:
        request.source === 'walk_in'
          ? ROUTES.EVENTS.WALK_IN(record.id)
          : ROUTES.EVENTS.PUBLIC(record.id),
    },
    headers: h3Event.headers,
  });
}

/**
 * The signed-in visitor registers (idempotent) and joins the hosting
 * community. The form they sent before signing in wins over this request's
 * answers. Manual-approval events hold online registrations as pending;
 * a full event with the waitlist on holds them as waitlisted; walk-ins skip
 * both. A declined person can register again.
 */
export async function registerForEvent(
  h3Event: H3Event,
  params: {
    eventId: string;
    registrant: { id: string; email: string; name: string };
    request: RegisterForEventRequest;
    source: EventRegistrationSource;
  }
) {
  const { registrant, request, source } = params;
  const { record, organization } = await loadPublicEvent(params.eventId);
  const [existing, saved] = await Promise.all([
    findRegistrationByEventAndUser(record.id, registrant.id),
    findRegistrationRequest(record.id, registrant.email.toLowerCase()),
  ]);
  // An earlier registration stays as it is, even after registration closes.
  if (existing && existing.status !== 'declined') {
    if (saved) await deleteRegistrationRequest(saved.id);
    return { registration: existing, created: false, organization };
  }

  try {
    await assertCanRegister(record, source);
  } catch (error) {
    // They sent the form while it was open; there's nothing left to confirm.
    if (saved) await deleteRegistrationRequest(saved.id);
    throw error;
  }
  const answers = saved
    ? saved.answers
    : parseRegistrationAnswers(record, request.answers, request.version);
  const name = saved?.name || request.name || '';

  // The card comes first, so a new member's card carries the name from the form.
  await ensureCommunityCard(registrant.id, organization.id, name);
  await joinCommunity(registrant.id, organization.id);
  if (name && !registrant.name.trim()) {
    await updateUserName(registrant.id, name);
  }
  if (existing) await deleteEventRegistration(record.id, registrant.id);

  const inserted = await insertRegistrationWithinCapacity({
    eventId: record.id,
    userId: registrant.id,
    status:
      source === 'online' && record.approvalMode === 'manual'
        ? 'pending'
        : 'registered',
    source,
    answers,
  });
  if (saved) await deleteRegistrationRequest(saved.id);
  if (inserted === 'full')
    throw conflict(registrationBlockMessage('full'), 'event_full');
  if (inserted === 'not_found') throw notFound('Event');
  if (inserted === 'exists') {
    const registration = await findRegistrationByEventAndUser(
      record.id,
      registrant.id
    );
    if (!registration) throw notFound('Registration');
    return { registration, created: false, organization };
  }

  await sendEventRegistrationEmails(h3Event, {
    userId: registrant.id,
    registrationId: inserted.id,
    organization,
    event: { id: record.id, title: record.title },
    status:
      inserted.status === 'pending' || inserted.status === 'waitlisted'
        ? inserted.status
        : 'registered',
    notifyOwner: true,
  });
  return { registration: inserted, created: true, organization };
}

/**
 * The attendee withdraws. A seat can be given up until the event starts; a
 * waitlist or pending entry until it ends. When a seat frees up and people
 * wait, the organizer hears about it (nobody is promoted automatically).
 */
export async function cancelOwnRegistration(
  h3Event: H3Event,
  params: { record: SelectEvent; organization: Organization; userId: string }
) {
  const { record, organization, userId } = params;
  const existing = await findRegistrationByEventAndUser(record.id, userId);
  if (!existing) return null;
  if (existing.status === 'checked_in') {
    throw conflict(
      'Checked-in attendees cannot unregister.',
      'already_checked_in'
    );
  }
  if (
    existing.status === 'registered' &&
    eventPhase(record.startsAt, record.endsAt) !== 'before'
  ) {
    throw conflict(
      'This event has started. Registrations can no longer be cancelled.',
      'event_started'
    );
  }
  await deleteEventRegistration(record.id, userId);

  if (existing.status === 'registered') {
    const waitingCount = await countAwaitingRegistrations(record.id);
    if (waitingCount > 0) {
      await sendSpotOpenedEmail(h3Event, {
        organization,
        event: { id: record.id, title: record.title },
        waitingCount,
      });
    }
  }
  return existing;
}

/** An organizer confirms a pending or waitlisted registration if a seat is still free. */
export async function approveRegistration(
  h3Event: H3Event,
  params: {
    record: SelectEvent;
    organization: Organization;
    registration: { id: string; userId: string | null; status: string };
  }
) {
  const { record, organization, registration } = params;
  if (eventStatus(record.endsAt) === 'past') {
    throw conflict('This event has ended.', 'event_ended');
  }
  if (!isAwaitingReview(registration.status)) {
    return { status: registration.status };
  }

  const updated = await confirmRegistrationWithinCapacity(
    registration.id,
    record.id
  );
  if (updated === 'full')
    throw conflict('This event is at capacity.', 'event_full');
  if (updated === 'not_found') throw notFound('Event');

  if (updated && registration.userId) {
    await sendEventRegistrationEmails(h3Event, {
      userId: registration.userId,
      registrationId: registration.id,
      organization,
      event: { id: record.id, title: record.title },
      status: 'registered',
      notifyOwner: false,
    });
  }
  return { status: 'registered' };
}

/** An organizer declines a pending or waitlisted registration; the reason goes in the email. */
export async function declineRegistration(
  h3Event: H3Event,
  params: {
    record: SelectEvent;
    organization: Organization;
    registration: { id: string; userId: string | null; status: string };
    reason: string;
  }
) {
  const { record, organization, registration, reason } = params;
  if (registration.status === 'declined') return { status: 'declined' };
  const updated = isAwaitingReview(registration.status)
    ? await declineAwaitingRegistration(registration.id, reason)
    : null;
  if (!updated) {
    throw conflict(
      'Only registrations waiting for approval can be declined.',
      'registration_not_pending'
    );
  }
  if (registration.userId) {
    await sendEventRegistrationDeclinedEmail(h3Event, {
      userId: registration.userId,
      organization,
      event: { id: record.id, title: record.title },
      reason,
    });
  }
  return { status: 'declined' };
}

/** Door tools (QR check-in, walk-ins) and the manual reminder are for in-person events. */
function assertInPerson(record: SelectEvent) {
  if (record.format === 'in_person') return;
  throw conflict('This is an online event.', 'event_is_online');
}

function assertWalkInWindow(record: SelectEvent) {
  if (
    checkInPhase(record.startsAt, record.endsAt, record.timeZone) !== 'live'
  ) {
    throw notFound('Event');
  }
}

/** Self walk-ins follow the event's registration mode; staff walk-ins don't. */
function assertSelfWalkInMode(record: SelectEvent) {
  if (record.registrationMode === 'open') return;
  throw forbidden(
    registrationBlockMessage(record.registrationMode),
    `registration_${record.registrationMode}`
  );
}

function assertCheckInOpen(record: SelectEvent) {
  const phase = checkInPhase(record.startsAt, record.endsAt, record.timeZone);
  if (phase === 'live') return;
  throw conflict(
    phase === 'before'
      ? 'Check-in opens on the event day.'
      : 'This event has ended.',
    phase === 'before' ? 'check_in_not_open' : 'event_ended'
  );
}

/** The attendee behind a scanned card, only if they hold a confirmed registration. */
async function findTicket(record: SelectEvent, cardSlug: string) {
  const card = await findCardWithContextBySlug(cardSlug);
  if (
    !card ||
    card.card.organizationId !== record.organizationId ||
    !card.card.userId
  ) {
    return null;
  }
  const registration = await findRegistrationByEventAndUser(
    record.id,
    card.card.userId
  );
  return { card, registration };
}

export async function lookUpTicket(
  record: SelectEvent,
  cardSlug: string
): Promise<TicketLookup> {
  assertInPerson(record);
  assertCheckInOpen(record);
  const ticket = await findTicket(record, cardSlug);
  if (!ticket) return { status: 'not_found' };
  const { card, registration } = ticket;
  if (!registration || !isConfirmed(registration.status)) {
    return { status: 'not_found', slug: card.card.slug };
  }

  const holder = card.card;
  const membership = holder.position
    ? null
    : await findMembership(holder.userId!, record.organizationId);
  const attendee = {
    id: registration.id,
    name: [holder.firstName, holder.lastName].filter(Boolean).join(' ').trim(),
    role: holder.position || formatCommunityRole(membership?.role),
    company: holder.company || '',
    splineUrl: holder.splineUrl,
    slug: holder.slug,
    firstName: holder.firstName,
    lastName: holder.lastName,
    position: holder.position,
    phone: holder.phone,
    phoneCountryCode: holder.phoneCountryCode,
    email: holder.email,
    website: holder.website,
    planCode: card.subscription?.planCode ?? null,
    joinedAt: holder.createdAt.toISOString(),
    checkedInAt: registration.checkedInAt?.toISOString() ?? null,
  };
  return {
    status: registration.status === 'checked_in' ? 'already' : 'ready',
    attendee,
  };
}

/** Checks in a confirmed attendee (repeat scans are a no-op). */
export async function checkInAttendee(
  h3Event: H3Event,
  params: { record: SelectEvent; organization: Organization; cardSlug: string }
) {
  const { record, organization, cardSlug } = params;
  assertInPerson(record);
  assertCheckInOpen(record);
  const ticket = await findTicket(record, cardSlug);
  if (!ticket?.registration || !isConfirmed(ticket.registration.status)) {
    throw notFound('Attendee');
  }
  const { card, registration } = ticket;
  if (registration.status === 'checked_in')
    return { registration, created: false };

  const updated = await checkInRegistration(registration.id, new Date());
  // Another scanner checked them in first: no second email.
  if (!updated) return { registration, created: false };

  await sendEventCheckInEmail(h3Event, {
    userId: card.card.userId!,
    cardSlug: card.card.slug,
    cardFirstName: card.card.firstName,
    event: { id: record.id, title: record.title },
    organization: { id: organization.id, slug: organization.slug },
  });
  return { registration: updated, created: true };
}

/**
 * Staff register a walk-in who has no email. They are already at the venue,
 * so registration mode and capacity do not apply; only the check-in window does.
 */
export async function createWalkInRegistration(params: {
  record: SelectEvent;
  createdByUserId: string;
  request: CreateWalkInRequest;
}) {
  const { record, createdByUserId, request } = params;
  assertInPerson(record);
  assertCheckInOpen(record);
  const phoneFields = resolvedPhoneFields(
    request.phone,
    request.phoneCountryCode
  );
  return insertWalkInRegistration({
    eventId: record.id,
    createdByUserId,
    guestName: request.name,
    guestPhone: phoneFields.phone,
    guestPhoneCountryCode: phoneFields.phoneCountryCode,
    guestCompany: request.company,
    guestPosition: request.position,
    guestNote: request.note,
  });
}

export async function broadcastToAttendees(
  h3Event: H3Event,
  params: {
    record: SelectEvent;
    organization: Organization;
    kind: EventBroadcastKind;
  }
) {
  const { record, organization, kind } = params;
  // Online events send their reminders on a schedule.
  if (kind === 'reminder') assertInPerson(record);
  const phase = eventPhase(record.startsAt, record.endsAt);
  if (kind === 'reminder' && phase === 'past') {
    throw conflict('This event has ended.', 'event_ended');
  }
  if (kind === 'after_event' && phase === 'before') {
    throw conflict('This event has not started yet.', 'event_not_started');
  }
  return sendEventBroadcastEmail(h3Event, {
    kind,
    event: { id: record.id, title: record.title, format: record.format },
    organization: { id: organization.id, slug: organization.slug },
  });
}

/** Adds the event to the caller's Google Calendar (confirmed attendees only). */
export async function addEventToGoogleCalendar(
  h3Event: H3Event,
  params: {
    record: SelectEvent;
    organization: Organization;
    userId: string;
  }
): Promise<AddToGoogleCalendarResult> {
  const { record, organization, userId } = params;
  const registration = await findRegistrationByEventAndUser(record.id, userId);
  const logContext = { event_id: record.id, registration_id: registration?.id };

  if (
    !registration ||
    (registration.status !== 'registered' &&
      registration.status !== 'checked_in')
  ) {
    enrichLog(h3Event, {
      google_calendar: { ...logContext, result: 'not_registered' },
    });
    throw forbidden(
      'Only confirmed registrations can be added.',
      'not_registered'
    );
  }

  const accessToken = await getGoogleCalendarAccessToken(h3Event, userId);
  if (!accessToken) {
    enrichLog(h3Event, {
      google_calendar: { ...logContext, result: 'consent_required' },
    });
    return { status: 'consent_required' };
  }

  const [card, setting] = await Promise.all([
    findUserCardInOrganization(userId, organization.id),
    findCommunitySettingByOrganizationId(organization.id),
  ]);

  try {
    // One entry per registration, keyed by attendee and event.
    const { result, htmlLink } = await upsertGoogleCalendarEntry(
      accessToken,
      `${userId}:${record.id}`,
      toGoogleEventBody(record, {
        organizationName: organization.name,
        qrTicketUrl:
          card && record.format === 'in_person'
            ? qrTicketImageUrl(card.slug, setting?.updatedAt.getTime() ?? 0)
            : null,
        joinUrl:
          record.format === 'online' && registration.joinToken
            ? eventJoinUrl(record.id, registration.joinToken)
            : null,
      })
    );
    enrichLog(h3Event, { google_calendar: { ...logContext, result } });
    return { status: result, htmlLink: htmlLink ?? null };
  } catch (error) {
    if (error instanceof GoogleCalendarConsentRequiredError) {
      enrichLog(h3Event, {
        google_calendar: { ...logContext, result: 'consent_required' },
      });
      return { status: 'consent_required' };
    }
    enrichLog(h3Event, {
      google_calendar: {
        ...logContext,
        result: 'google_error',
        ...(error instanceof GoogleCalendarApiError && {
          google_status: error.status,
          google_reason: error.reason,
        }),
      },
    });
    throw upstreamFailed(
      'Could not add event to Google Calendar.',
      'google_calendar_failed'
    );
  }
}

function isConfirmed(status: string | undefined) {
  return status === 'registered' || status === 'checked_in';
}

async function viewerOfEvent(
  viewer: { id: string; email: string },
  record: SelectEvent
): Promise<PublicEventViewer> {
  const [membership, registration, request] = await Promise.all([
    findMembership(viewer.id, record.organizationId),
    findRegistrationByEventAndUser(record.id, viewer.id),
    findRegistrationRequest(record.id, viewer.email.toLowerCase()),
  ]);
  const card = membership
    ? await findUserCardInOrganization(viewer.id, record.organizationId)
    : null;
  return {
    isMember: !!membership,
    cardSlug: card?.slug || null,
    viewerRegistrationStatus: toViewerStatus(registration?.status),
    hasRegistrationRequest: !!request,
    joinPath:
      record.format === 'online' &&
      isConfirmed(registration?.status) &&
      registration?.joinToken
        ? ROUTES.EVENTS.JOIN(record.id, registration.joinToken)
        : null,
  };
}

export async function describePublicEvent(
  eventId: string,
  viewer: { id: string; email: string } | null
): Promise<PublicEventDTO> {
  const row = await findPublicEventById(eventId);
  if (!row) throw notFound('Event');
  const [
    viewerState,
    organizerCardSlug,
    registeredCount,
    hasWaitlist,
    attendees,
    imageSizes,
  ] = await Promise.all([
    viewer ? viewerOfEvent(viewer, row.event) : null,
    findOrganizerCardSlug(row.event.organizationId),
    countCountedRegistrations(eventId),
    existsWaitlistedRegistration(eventId),
    // The page shows up to 4 faces, then "+N".
    listRecentAttendees(eventId, row.event.organizationId, 4),
    readImageSizes([row.event.coverUrl, ...(row.event.photoUrls ?? [])]),
  ]);
  return {
    ...toEventDTO(row.event),
    fields: visitorFormFields(row.event.fields),
    organizer: {
      name: row.organizationName,
      logoUrl: row.organizationLogo,
      slug: row.organizationSlug,
      cardSlug: organizerCardSlug,
    },
    registeredCount,
    hasWaitlist,
    attendees,
    viewer: viewerState,
    recordingUrl:
      row.event.recordingUrl &&
      eventStatus(row.event.endsAt) === 'past' &&
      (row.event.recordingVisibility === 'public' ||
        isConfirmed(viewerState?.viewerRegistrationStatus))
        ? row.event.recordingUrl
        : null,
    imageSizes,
    theme: {
      color: row.event.themeColor ?? row.organizationThemeColor,
      mode: row.event.themeMode ?? row.organizationThemeMode,
    },
  };
}

/** A personal join link of an online event; pending and declined registrations can't use it. */
async function loadJoinLink(h3Event: H3Event, joinToken: string) {
  const row = await findRegistrationWithEventByJoinToken(joinToken);
  if (!row || row.event.format !== 'online') throw notFound('Join link');
  enrichLog(h3Event, {
    organization_id: row.event.organizationId,
    event: { id: row.event.id, title: row.event.title },
    registration: { id: row.registration.id },
  });
  if (!isConfirmed(row.registration.status)) {
    throw conflict(
      'Your registration is not confirmed yet.',
      'registration_not_confirmed'
    );
  }
  return row;
}

export async function describeJoinLink(
  h3Event: H3Event,
  joinToken: string
): Promise<EventJoinLink> {
  const {
    event: record,
    organizationName,
    organizationThemeColor,
    organizationThemeMode,
  } = await loadJoinLink(h3Event, joinToken);
  const now = Date.now();
  const phase = joinPhase(record.startsAt, record.endsAt, now);
  return {
    event: {
      id: record.id,
      title: record.title,
      coverUrl: record.coverUrl,
      startsAt: record.startsAt.toISOString(),
      endsAt: record.endsAt.toISOString(),
      timeZone: record.timeZone,
      organizerName: organizationName,
    },
    phase,
    recordingUrl: phase === 'ended' ? record.recordingUrl : null,
    serverTime: new Date(now).toISOString(),
    theme: {
      color: record.themeColor ?? organizationThemeColor,
      mode: record.themeMode ?? organizationThemeMode,
    },
  };
}

/**
 * The attendee clicked Join: records attendance once, then hands over the
 * meeting link. Only open from shortly before the start until the end.
 */
export async function joinOnlineEvent(
  h3Event: H3Event,
  joinToken: string
): Promise<EventJoinResult> {
  const { event: record, registration } = await loadJoinLink(
    h3Event,
    joinToken
  );
  const phase = joinPhase(record.startsAt, record.endsAt);
  if (phase !== 'live') {
    enrichLog(h3Event, { join: { result: phase } });
    throw phase === 'ended'
      ? conflict('This event has ended.', 'event_ended')
      : conflict('This event has not started yet.', 'event_not_started');
  }
  const joined = await checkInRegistration(registration.id, new Date());
  enrichLog(h3Event, {
    join: { result: joined ? 'recorded' : 'already_joined' },
  });
  // The format check keeps meetingUrl set for online events.
  return { meetingUrl: record.meetingUrl! };
}

export async function summarizeEventQuestions(
  record: SelectEvent,
  filters: EventQuestionStatsQuery
): Promise<EventQuestionStats> {
  const fields = visibleFormFields(record.fields);
  const idsOf = (matches: (field: FormField) => boolean) =>
    fields.filter(matches).map((field) => field.id);
  const counts = await countRegistrationAnswers(
    record.id,
    record.organizationId,
    filters,
    {
      choice: idsOf((field) => isChoiceField(field.type)),
      grid: idsOf((field) => isGridField(field.type)),
      scale: idsOf((field) => field.type === 'scale'),
    }
  );
  return {
    registrations: counts.registrations,
    choices: toChoiceStats(record.fields, counts.answered, counts.picks),
    grids: toGridStats(record.fields, counts.answered, counts.gridPicks),
    scales: toScaleStats(record.fields, counts.scalePicks),
  };
}
