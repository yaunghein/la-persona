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
import { updateUserName } from '~~/server/features/auth/user-admin.repository';
import {
  mergeFields,
  submissionSchema,
} from '~~/server/features/form/form-fields.service';
import { sendEventBroadcastEmail } from '~~/server/features/event/broadcast.notifications';
import { sendEventCheckInEmail } from '~~/server/features/event/check-in.notifications';
import {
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
  countCountedRegistrations,
  listRecentAttendees,
  countRegistrationsByEventIds,
  declinePendingRegistration,
  deleteEventRegistration,
  deleteRegistrationRequest,
  existsRegistrationForEvent,
  findRegistrationByEventAndUser,
  findRegistrationRequest,
  findViewerRegistrations,
  insertRegistrationWithinCapacity,
  insertWalkInRegistration,
  listEventAttendees,
  toViewerStatus,
  checkInRegistration,
  upsertRegistrationRequest,
} from '~~/server/features/event/registration.repository';
import {
  sendEventRegistrationDeclinedEmail,
  sendEventRegistrationEmails,
} from '~~/server/features/event/registration.notifications';
import { verifyTurnstileToken } from '~~/server/lib/turnstile';
import type { EventRegistrationSource } from '~~/server/db/schema';
import { toCsv } from '~~/server/lib/csv';
import { sanitizeRichText } from '~~/server/lib/html-sanitizer';
import { readEventImageSizes } from '~~/server/lib/image-dimensions';
import {
  compareCheckedInDesc,
  type AddToGoogleCalendarResult,
  type AttendeeExportQuery,
  type CreateEventRequest,
  type CreateWalkInRequest,
  type EventBroadcastKind,
  type EventCollection,
  type EventDetailDTO,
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
  registrationBlockMessage,
  registrationBlockReason,
} from '~~/shared/utils/event-datetime';
import {
  formatFormAnswer,
  visibleFormFields,
  type FormAnswers,
} from '~~/shared/contracts/form';
import { ROUTES } from '~~/shared/utils/routes';
import { resolvedPhoneFields } from '~~/shared/utils/phone';
import type { TimezoneOffset } from '~~/shared/utils/datetime';

type Organization = { id: string; slug: string; name: string };

function toEventValues(request: UpdateEventRequest) {
  return {
    title: request.title,
    description: sanitizeRichText(request.description),
    location: request.location,
    mapUrl: request.mapUrl || null,
    startsAt: new Date(request.startsAt),
    endsAt: new Date(request.endsAt),
    capacity: request.capacity,
    coverUrl: request.coverUrl,
    photoUrls: request.photoUrls,
    registrationMode: request.registrationMode,
    approvalMode: request.approvalMode,
    timeZone: request.timeZone,
  };
}

export async function listOrganizationEvents(
  organizationId: string,
  viewerUserId: string
): Promise<EventCollection> {
  const rows = await findEventsByOrganizationId(organizationId);
  const eventIds = rows.map((row) => row.id);
  const [counts, viewerStatuses, organizerCardSlug] = await Promise.all([
    countRegistrationsByEventIds(eventIds),
    findViewerRegistrations(eventIds, viewerUserId),
    findOrganizerCardSlug(organizationId),
  ]);
  return {
    items: rows.map((row) => ({
      ...toEventDTO(row),
      registeredCount: counts.get(row.id) ?? 0,
      viewerRegistrationStatus: toViewerStatus(viewerStatuses.get(row.id)),
    })),
    organizerCardSlug,
  };
}

export async function describeEvent(
  record: SelectEvent,
  viewerUserId: string,
  timezoneOffset?: TimezoneOffset
): Promise<EventDetailDTO> {
  const [registeredCount, viewer, overview] = await Promise.all([
    countCountedRegistrations(record.id),
    findRegistrationByEventAndUser(record.id, viewerUserId),
    buildEventOverview(
      record.id,
      record.organizationId,
      record.createdAt,
      record.endsAt,
      timezoneOffset
    ),
  ]);
  return {
    ...toEventDTO(record),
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
  return toEventDTO(inserted);
}

export async function updateEvent(
  record: SelectEvent,
  request: UpdateEventRequest
) {
  const updated = await updateEventByIdAndOrganizationId(
    record.id,
    record.organizationId,
    {
      ...toEventValues(request),
      // Questions with answers keep their type; removed ones stay hidden.
      ...(request.fields && {
        fields: mergeFields(
          record.fields,
          request.fields,
          await existsRegistrationForEvent(record.id)
        ),
      }),
    }
  );
  if (!updated) throw notFound('Event');
  return toEventDTO(updated);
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
  // Removed questions still have answers, so they come after the current ones.
  const fields = [
    ...visibleFormFields(record.fields),
    ...record.fields.filter((field) => field.hiddenAt),
  ];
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
        'Checked in at',
        'Labels',
        'Walk-in',
        ...fields.map((field) => field.label),
      ],
      ...items.map((attendee) => [
        attendee.name,
        attendee.hasEmail ? (attendee.email ?? '') : 'No Email',
        attendee.phone ?? '',
        attendee.role,
        attendee.company,
        attendee.status === 'checked_in' ? 'Checked-in' : 'Registered',
        when(attendee.registeredAt),
        when(attendee.checkedInAt),
        attendee.labels.map((label) => label.name).join(', '),
        attendee.isWalkIn ? 'Yes' : '',
        ...fields.map((field) =>
          formatFormAnswer(field, attendee.answers[field.id])
        ),
      ]),
    ]),
  };
}

function assertRegistrationOpen(record: SelectEvent, registeredCount: number) {
  const block = registrationBlockReason({
    startsAt: record.startsAt,
    endsAt: record.endsAt,
    registrationMode: record.registrationMode,
    capacity: record.capacity,
    registeredCount,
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
  if (!(await verifyTurnstileToken(request.turnstileToken))) {
    throw badRequest(
      "We couldn't confirm you're not a bot. Please try again.",
      'bot_check_failed'
    );
  }
  const { record } = await loadPublicEvent(eventId);
  await assertCanRegister(record, request.source);
  const answers = parseRegistrationAnswers(
    record,
    request.answers,
    request.version
  );

  const previous = await findRegistrationRequest(record.id, request.email);
  const shouldSend =
    !previous || Date.now() - previous.sentAt.getTime() >= RESEND_AFTER_MS;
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
      result: shouldSend ? 'sent' : 'throttled',
    },
    email: { attempted: shouldSend, to: [request.email] },
  });
  if (!shouldSend) return;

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
 * walk-ins skip approval. A declined person can register again.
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
    status: inserted.status === 'pending' ? 'pending' : 'registered',
    notifyOwner: true,
  });
  return { registration: inserted, created: true, organization };
}

export async function cancelOwnRegistration(
  record: SelectEvent,
  userId: string
) {
  const existing = await findRegistrationByEventAndUser(record.id, userId);
  if (!existing) return null;
  if (existing.status === 'checked_in') {
    throw conflict(
      'Checked-in attendees cannot unregister.',
      'already_checked_in'
    );
  }
  await deleteEventRegistration(record.id, userId);
  return existing;
}

/** An organizer confirms a pending registration if a seat is still free. */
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
  if (registration.status !== 'pending') return { status: registration.status };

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

/** An organizer declines a pending registration; the reason goes in the email. */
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
  const updated =
    registration.status === 'pending'
      ? await declinePendingRegistration(registration.id, reason)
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
  assertCheckInOpen(record);
  const ticket = await findTicket(record, cardSlug);
  if (!ticket) return { status: 'not_found' };
  const { card, registration } = ticket;
  if (
    !registration ||
    registration.status === 'pending' ||
    registration.status === 'declined'
  ) {
    return { status: 'not_found', slug: card.card.slug };
  }

  const holder = card.card;
  const attendee = {
    id: registration.id,
    name: [holder.firstName, holder.lastName].filter(Boolean).join(' ').trim(),
    role: holder.position || 'Member',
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
  assertCheckInOpen(record);
  const ticket = await findTicket(record, cardSlug);
  if (
    !ticket?.registration ||
    ticket.registration.status === 'pending' ||
    ticket.registration.status === 'declined'
  ) {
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
  const phase = eventPhase(record.startsAt, record.endsAt);
  if (kind === 'reminder' && phase === 'past') {
    throw conflict('This event has ended.', 'event_ended');
  }
  if (kind === 'after_event' && phase === 'before') {
    throw conflict('This event has not started yet.', 'event_not_started');
  }
  return sendEventBroadcastEmail(h3Event, {
    kind,
    event: { id: record.id, title: record.title },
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
        qrTicketUrl: card
          ? qrTicketImageUrl(card.slug, setting?.updatedAt.getTime() ?? 0)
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

async function viewerOfEvent(
  viewer: { id: string; email: string },
  organizationId: string,
  eventId: string
): Promise<PublicEventViewer> {
  const [membership, registration, request] = await Promise.all([
    findMembership(viewer.id, organizationId),
    findRegistrationByEventAndUser(eventId, viewer.id),
    findRegistrationRequest(eventId, viewer.email.toLowerCase()),
  ]);
  const card = membership
    ? await findUserCardInOrganization(viewer.id, organizationId)
    : null;
  return {
    isMember: !!membership,
    cardSlug: card?.slug || null,
    viewerRegistrationStatus: toViewerStatus(registration?.status),
    hasRegistrationRequest: !!request,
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
    attendees,
    imageSizes,
  ] = await Promise.all([
    viewer ? viewerOfEvent(viewer, row.event.organizationId, eventId) : null,
    findOrganizerCardSlug(row.event.organizationId),
    countCountedRegistrations(eventId),
    // The page shows up to 7 faces, then a plus.
    listRecentAttendees(eventId, row.event.organizationId, 7),
    readEventImageSizes([row.event.coverUrl, ...(row.event.photoUrls ?? [])]),
  ]);
  return {
    ...toEventDTO(row.event),
    fields: visibleFormFields(row.event.fields),
    organizer: {
      name: row.organizationName,
      logoUrl: row.organizationLogo,
      slug: row.organizationSlug,
      cardSlug: organizerCardSlug,
    },
    registeredCount,
    attendees,
    viewer: viewerState,
    imageSizes,
  };
}
