import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import { z } from 'zod';
import type { event } from '~~/server/db/schema';
import {
  CreateLabelRequest,
  hasAnyField,
  LabelIds,
  type Label,
  type LabelSummary,
} from '~~/shared/contracts/label';
import {
  FORM_FIELDS_MAX,
  FormFieldInput,
  type FormAnswers,
  type FormStats,
} from '~~/shared/contracts/form';
import {
  BrandColor,
  PageThemeMode,
  TimeZoneName,
  type PageTheme,
} from '~~/shared/contracts/organization';
import { formatTimeLabel } from '~~/shared/utils/datetime';
import { eventStatus } from '~~/shared/utils/event-datetime';
import {
  formatZonedDate,
  zonedDateValue,
  zonedTimeValue,
} from '~~/shared/utils/time-zone';
import {
  EVENT_MAX_EXTRA_PHOTOS,
  isAllowedEventImageUrl,
} from '~~/shared/utils/event-media';
import {
  eventScheduleError,
  type JoinPhase,
} from '~~/shared/utils/event-datetime';
import {
  objectStorageKey,
  resolveObjectStorageUrl,
} from '~~/shared/utils/object-storage';

export type SelectEvent = InferSelectModel<typeof event>;
export type InsertEvent = InferInsertModel<typeof event>;

export const EVENT_FORMATS = ['in_person', 'online'] as const;
export type EventFormat = (typeof EVENT_FORMATS)[number];

/** Who sees an online event's recording on its public page. */
export const RECORDING_VISIBILITIES = ['registered', 'public'] as const;
export type RecordingVisibility = (typeof RECORDING_VISIBILITIES)[number];

/**
 * Leaves out the meeting and recording links: members and the public page
 * read this shape. Organizers get them as `EventManageFields`.
 */
export type EventDTO = Omit<
  SelectEvent,
  | 'startsAt'
  | 'endsAt'
  | 'registrationClosesAt'
  | 'reminderEmailSentAt'
  | 'afterEventEmailSentAt'
  | 'dayReminderSentAt'
  | 'startReminderSentAt'
  | 'meetingUrl'
  | 'recordingUrl'
  | 'createdAt'
  | 'updatedAt'
> & {
  startsAt: string;
  endsAt: string;
  registrationClosesAt: string | null;
  reminderEmailSentAt: string | null;
  afterEventEmailSentAt: string | null;
  createdAt: string;
  updatedAt: string;
};

/** Only for callers who can edit the event. */
export type EventManageFields = {
  meetingUrl: string | null;
  recordingUrl: string | null;
  /** Any registration, pending and declined included: the format is locked. */
  hasRegistrations: boolean;
};

export type EventOrganizer = {
  name: string;
  logoUrl?: string | null;
  slug?: string;
  cardSlug?: string | null;
};

export const EVENT_REGISTRATION_MODES = [
  'open',
  'closed',
  'invite_only',
] as const;
export const EVENT_APPROVAL_MODES = ['everyone', 'manual'] as const;
/** Emails an organizer sends to attendees from the event page. */
export const EVENT_BROADCAST_KINDS = ['reminder', 'after_event'] as const;
export type EventBroadcastKind = (typeof EVENT_BROADCAST_KINDS)[number];

export const EVENT_REGISTRATION_STATUSES = [
  'pending',
  'waitlisted',
  'registered',
  'checked_in',
  'declined',
] as const;
export type EventRegistrationStatus =
  (typeof EVENT_REGISTRATION_STATUSES)[number];

export type ViewerRegistrationStatus = 'none' | EventRegistrationStatus;

/** Statuses with no seat yet, waiting for the organizer to approve or decline. */
export function isAwaitingReview(status: string | null | undefined) {
  return status === 'pending' || status === 'waitlisted';
}

export type PublicEventViewer = {
  isMember: boolean;
  cardSlug: string | null;
  viewerRegistrationStatus: ViewerRegistrationStatus;
  /** They filled the form before signing in; the page confirms it now. */
  hasRegistrationRequest: boolean;
  /** Their personal join link, for a confirmed registration to an online event. */
  joinPath: string | null;
};

export type ImageDimensions = {
  width: number;
  height: number;
};

/** A face in the public "people are going" row. No avatar shows a color hashed from the id. */
export type PublicEventAttendee = {
  id: string;
  avatarUrl: string | null;
};

export type PublicEventDTO = EventDTO & {
  organizer: EventOrganizer;
  registeredCount: number;
  /** Someone is waitlisted: new online registrations join the waitlist even with a seat free. */
  hasWaitlist: boolean;
  /** The most recent registrations, newest first. */
  attendees: PublicEventAttendee[];
  viewer: PublicEventViewer | null;
  /** After an online event, when the organizer shares it with this viewer. */
  recordingUrl: string | null;
  /** Keyed by the stored cover and photo values. Present before the file loads. */
  imageSizes: Record<string, ImageDimensions>;
  theme: PageTheme;
};

export type EventListItemDTO = EventDTO &
  Partial<EventManageFields> & {
    registeredCount: number;
    viewerRegistrationStatus: ViewerRegistrationStatus;
  };

export type AddToGoogleCalendarResult =
  | { status: 'added' | 'updated'; htmlLink: string | null }
  | { status: 'consent_required' };

export type EventOverviewStats = {
  registrations: number;
  checkedIn: number;
  attendanceRate: string;
  newMembersJoined: number;
  /** Contact exchanges tagged with this event (each side of a seamless swap counts). */
  connectionsMade: number;
  registrationTrend: {
    labels: string[];
    values: number[];
  };
};

export type EventDetailDTO = EventListItemDTO & {
  overview: EventOverviewStats;
};

const eventImageUrlSchema = z
  .string()
  .trim()
  .min(1, 'Image is required')
  .refine((url) => isAllowedEventImageUrl(url), {
    message: 'Invalid image URL',
  })
  .transform(objectStorageKey);

const httpsLink = (message: string) =>
  z
    .string()
    .trim()
    .pipe(
      z.union([
        z.literal(''),
        z.url({ protocol: /^https$/, message }).max(2048),
      ])
    )
    .transform((value) => value || null);

const eventBodyFields = {
  title: z.string().trim().min(1, 'Event name is required'),
  description: z.string().trim().optional().or(z.literal('')),
  format: z.enum(EVENT_FORMATS).default('in_person'),
  /** In-person only; required there. */
  location: z.string().trim().optional(),
  mapUrl: z
    .string()
    .trim()
    .pipe(
      z.union([
        z.literal(''),
        z.url({ protocol: /^https?$/, message: 'Enter a valid map link' }),
      ])
    )
    .optional(),
  /** Online only; required there. */
  meetingUrl: httpsLink('Enter a valid https meeting link').optional(),
  recordingUrl: httpsLink('Enter a valid https recording link').optional(),
  recordingVisibility: z.enum(RECORDING_VISIBILITIES).default('registered'),
  startsAt: z.iso.datetime({ offset: true, message: 'Start time is required' }),
  endsAt: z.iso.datetime({ offset: true, message: 'End time is required' }),
  capacity: z.number().int().positive().nullable(),
  /** Ignored without a capacity. */
  waitlistEnabled: z.boolean().default(false),
  coverUrl: eventImageUrlSchema,
  photoUrls: z.array(eventImageUrlSchema).max(EVENT_MAX_EXTRA_PHOTOS),
  registrationMode: z.enum(EVENT_REGISTRATION_MODES).default('open'),
  /** Null keeps registration open until the event ends. */
  registrationClosesAt: z.iso
    .datetime({ offset: true })
    .nullable()
    .default(null),
  approvalMode: z.enum(EVENT_APPROVAL_MODES).default('everyone'),
  /** Registration questions after the fixed name and email. Omitted on edit: kept as they are. */
  fields: z
    .array(FormFieldInput)
    .max(FORM_FIELDS_MAX, `Add up to ${FORM_FIELDS_MAX} questions.`)
    .refine((fields) => fields.every((field) => field.type !== 'file'), {
      message: "Event forms can't ask for files.",
    })
    .optional(),
  /** Omitted: a new event takes its organization's zone, an edit keeps its own. */
  timeZone: TimeZoneName.optional(),
  /** null uses the organization's page theme; omitted keeps it. */
  themeColor: BrandColor.optional(),
  themeMode: PageThemeMode.optional(),
};

function withEventRules<
  T extends z.ZodType<{
    startsAt: string;
    endsAt: string;
    format: EventFormat;
    location?: string;
    meetingUrl?: string | null;
  }>,
>(schema: T, allowPast: boolean) {
  return schema.superRefine((value, ctx) => {
    if (value.format === 'in_person' && !value.location) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['location'],
        message: 'Location is required',
      });
    }
    if (value.format === 'online' && !value.meetingUrl) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['meetingUrl'],
        message: 'Meeting link is required',
      });
    }
    const message = eventScheduleError(
      new Date(value.startsAt),
      new Date(value.endsAt),
      { allowPast }
    );
    if (!message) return;
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['endsAt'],
      message,
    });
  });
}

export const CreateEventRequest = withEventRules(
  z.object(eventBodyFields),
  false
);

export type CreateEventRequest = z.infer<typeof CreateEventRequest>;

/** Same fields as create; past dates are allowed when editing an existing event. */
export const UpdateEventRequest = withEventRules(
  z.object(eventBodyFields),
  true
);

export type UpdateEventRequest = z.infer<typeof UpdateEventRequest>;

export const EventRouteParams = z.object({
  eventId: z.string().trim().min(1),
});

/**
 * CSV roster. `registered` is the guest list (registered and later checked in).
 * `checked_in` is only people who showed up.
 */
export const AttendeeExportQuery = z.object({
  roster: z.enum(['registered', 'checked_in']),
});

export type AttendeeExportQuery = z.infer<typeof AttendeeExportQuery>;

/** `active` is every registration except declined ones. */
export const EventQuestionStatsQuery = z.object({
  status: z.enum(['active', ...EVENT_REGISTRATION_STATUSES]).default('active'),
  source: z.enum(['online', 'walk_in']).optional(),
  labelId: z.string().trim().min(1).max(64).optional(),
  membership: z.enum(['member', 'guest']).optional(),
});
export type EventQuestionStatsQuery = z.infer<typeof EventQuestionStatsQuery>;

export type EventQuestionStats = {
  /** Registrations that match the filters, answered or not. */
  registrations: number;
  choices: FormStats['choices'];
  grids: FormStats['grids'];
  scales: FormStats['scales'];
};

export const EventJoinLinkParams = z.object({
  joinToken: z.string().trim().min(1).max(64),
});

/** What the personal join link page shows. Never carries the meeting link. */
export type EventJoinLink = {
  event: {
    id: string;
    title: string;
    coverUrl: string;
    startsAt: string;
    endsAt: string;
    timeZone: string;
    organizerName: string;
  };
  phase: JoinPhase;
  /** Only once the event has ended. */
  recordingUrl: string | null;
  /** Lets the page correct for a wrong device clock. */
  serverTime: string;
  theme: PageTheme;
};

export type EventJoinResult = { meetingUrl: string };

export const RegistrationRouteParams = z.object({
  registrationId: z.string().trim().min(1),
});

export const TicketRouteParams = EventRouteParams.extend({
  cardSlug: z.string().trim().min(1),
});

/** An organizer approves or declines a registration that waits for approval. */
export const ReviewRegistrationRequest = z.discriminatedUnion('status', [
  z.object({ status: z.literal('registered') }),
  z.object({
    status: z.literal('declined'),
    reason: z
      .string()
      .trim()
      .min(1, 'Tell them why.')
      .max(500, 'Keep the reason under 500 characters.'),
  }),
]);
export type ReviewRegistrationRequest = z.infer<
  typeof ReviewRegistrationRequest
>;

const RegistrantName = z
  .string()
  .trim()
  .min(1, 'Enter your name.')
  .max(120, 'Keep your name under 120 characters.');

const RegistrationAnswers = z.record(z.string().max(32), z.unknown());

/**
 * A signed-in visitor registers. Name and answers come from the event form;
 * a member with no questions to answer sends neither.
 */
export const RegisterForEventRequest = z.object({
  name: RegistrantName.optional(),
  answers: RegistrationAnswers.default({}),
  /** The event version the visitor loaded; a newer one means "please refresh". */
  version: z.iso.datetime().optional(),
});
export type RegisterForEventRequest = z.infer<typeof RegisterForEventRequest>;

/** A visitor who isn't signed in sends the event form; a magic link confirms it. */
export const SubmitEventFormRequest = z.object({
  name: RegistrantName,
  email: z
    .email('Enter a valid email.')
    .max(254)
    .transform((email) => email.toLowerCase()),
  answers: RegistrationAnswers,
  version: z.iso.datetime(),
  /** Which page they used; walk-ins return to the walk-in page. */
  source: z.enum(['online', 'walk_in']),
  /** One-time Cloudflare Turnstile token from the bot check. */
  turnstileToken: z.string().min(1).max(2048),
});
export type SubmitEventFormRequest = z.infer<typeof SubmitEventFormRequest>;

/** Check-in scans the attendee's card QR; the client sends the card slug. */
export const CreateCheckInRequest = z.object({
  cardSlug: z.string().trim().min(1, 'QR code is required'),
});

const optionalGuestText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => value || null);

/** Staff enter a walk-in who has no email; saving also checks them in. */
export const CreateWalkInRequest = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
  phone: optionalGuestText(40),
  phoneCountryCode: z.string().trim().max(4).optional().nullable(),
  company: optionalGuestText(200),
  position: optionalGuestText(200),
  note: optionalGuestText(500),
});

export type CreateWalkInRequest = z.infer<typeof CreateWalkInRequest>;

export const CreateBroadcastRequest = z.object({
  kind: z.enum(EVENT_BROADCAST_KINDS),
});

export const CreateAttendeeLabelRequest = CreateLabelRequest.extend({
  carriesOver: z.boolean().default(false),
});

export type CreateAttendeeLabelRequest = z.input<
  typeof CreateAttendeeLabelRequest
>;

export const UpdateAttendeeLabelRequest = CreateLabelRequest.extend({
  carriesOver: z.boolean(),
})
  .partial()
  .refine(hasAnyField, 'Nothing to update');

export type UpdateAttendeeLabelRequest = z.infer<
  typeof UpdateAttendeeLabelRequest
>;

export const ReplaceRegistrationLabelsRequest = z.object({
  labelIds: LabelIds,
});

export type ReplaceRegistrationLabelsRequest = z.infer<
  typeof ReplaceRegistrationLabelsRequest
>;

/** A community's attendee label; `carriesOver` copies it onto the person's next registration. */
export type AttendeeLabelSummary = LabelSummary & { carriesOver: boolean };

export type EventCollection = {
  items: EventListItemDTO[];
  organizerCardSlug: string | null;
};

export type EventAttendeeCollection = { items: EventAttendee[] };

/** Result of looking up a scanned ticket before checking it in. */
export type TicketLookup =
  | { status: 'not_found'; slug?: string }
  | { status: 'ready' | 'already'; attendee: TicketAttendee };

export type TicketAttendee = {
  id: string;
  name: string;
  role: string;
  company: string;
  splineUrl: string | null;
  slug: string;
  firstName: string;
  lastName: string | null;
  position: string | null;
  phone: string | null;
  phoneCountryCode: string | null;
  email: string | null;
  website: string | null;
  planCode: string | null;
  joinedAt: string;
  checkedInAt: string | null;
};

// ── Event detail (organizer view) ──────────────────────────────────────────

export type CommunityEventDetailTab =
  | 'overview'
  | 'attendees'
  | 'check-in'
  | 'settings';

export type EventAttendeeStatus = EventRegistrationStatus;

/** Timestamps are UTC ISO strings; format them in the browser. */
export type EventAttendee = {
  id: string;
  name: string;
  role: string;
  company: string;
  status: EventAttendeeStatus;
  membershipStatus: string;
  joinedAt: string | null;
  registeredAt: string | null;
  checkedInAt: string | null;
  eventsAttended: number;
  connectionsMade: number;
  phone?: string;
  phoneCountryCode?: string | null;
  email?: string;
  avatarUrl?: string;
  cardSlug?: string;
  splineUrl?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  position?: string | null;
  website?: string | null;
  planCode?: string | null;
  /** False for a walk-in staff entered by hand; they have no account. */
  hasEmail: boolean;
  /** True when they registered on the walk-in page. Stays set after check-in. */
  isWalkIn: boolean;
  /** Staff note on a walk-in entered by hand. */
  note?: string | null;
  /** Organizer-only labels for this registration; never shown to the attendee. */
  labels: Label[];
  /** Keyed by the event's field ids; empty for registrations from before event forms. */
  answers: FormAnswers;
  declineReason: string | null;
};

export function attendeeStatusLabel(
  attendee: Pick<EventAttendee, 'status' | 'checkedInAt'>,
  format: EventFormat
) {
  if (attendee.status === 'checked_in') {
    const label = format === 'online' ? 'Joined' : 'Checked-in';
    return attendee.checkedInAt
      ? `${label} at ${formatTimeLabel(attendee.checkedInAt)}`
      : label;
  }
  if (attendee.status === 'pending') return 'Pending approval';
  if (attendee.status === 'waitlisted') return 'Waitlisted';
  if (attendee.status === 'declined') return 'Declined';
  return 'Registered';
}

/** Newest check-in first. A missing time stays at the end. */
export function compareCheckedInDesc(
  a: Pick<EventAttendee, 'id' | 'checkedInAt'>,
  b: Pick<EventAttendee, 'id' | 'checkedInAt'>
) {
  if (a.checkedInAt !== b.checkedInAt) {
    if (!a.checkedInAt) return 1;
    if (!b.checkedInAt) return -1;
    return a.checkedInAt < b.checkedInAt ? 1 : -1;
  }
  return a.id < b.id ? 1 : -1;
}

export type EventDetailOverview = {
  dateTime: string;
  place: string;
  registrationStatus: 'open' | 'closed' | 'invite_only';
  registrations: number;
  checkedIn: number;
  attendanceRate: string;
  newMembersJoined: number;
  /** Contact exchanges tagged with this event (each side of a seamless swap counts). */
  connectionsMade: number;
  registrationTrend: {
    labels: string[];
    values: number[];
  };
};

export type EventDetailSettings = {
  title: string;
  date: string;
  location: string;
  registration: 'open' | 'closed' | 'invite_only';
  approval: 'everyone' | 'manual';
};

export type CommunityEventDetailData = {
  id: string;
  title: string;
  status: 'upcoming' | 'past';
  overview: EventDetailOverview;
  attendees: EventAttendee[];
  settings: EventDetailSettings;
};

// ── Event list ──────────────────────────────────────────────────────────────

export type CommunityEventStatus = 'upcoming' | 'past';

export type CommunityEvent = {
  id: string;
  title: string;
  dateLabel: string;
  location: string;
  imageUrl: string;
  format: EventFormat;
  status: CommunityEventStatus;
  description: string;
  startsAt: string;
  endsAt: string;
  date: string;
  startTime: string;
  endTime: string;
  capacity: number | null;
  coverUrl: string;
  photoUrls: string[];
  registrationMode: EventDTO['registrationMode'];
  registrationClosesAt: string | null;
  approvalMode: EventDTO['approvalMode'];
  waitlistEnabled: boolean;
  registeredCount: number;
  viewerRegistrationStatus: ViewerRegistrationStatus;
};

export type CommunityEventsFilterOption = {
  label: string;
  value: string;
};

export type CommunityEventsData = {
  title: string;
  searchPlaceholder: string;
  statusOptions: CommunityEventsFilterOption[];
  infoItems: {
    icon: string;
    title: string;
    description: string;
  }[];
  events: CommunityEvent[];
};

export function toCommunityEvent(event: EventListItemDTO): CommunityEvent {
  return {
    id: event.id,
    title: event.title,
    dateLabel: formatZonedDate(event.startsAt, eventDisplayTimeZone(event)),
    location: eventPlace(event),
    imageUrl: resolveObjectStorageUrl(event.coverUrl),
    format: event.format,
    status: eventStatus(event.endsAt),
    description: event.description ?? '',
    startsAt: event.startsAt,
    endsAt: event.endsAt,
    date: zonedDateValue(event.startsAt, event.timeZone),
    startTime: zonedTimeValue(event.startsAt, event.timeZone),
    endTime: zonedTimeValue(event.endsAt, event.timeZone),
    capacity: event.capacity,
    coverUrl: event.coverUrl,
    photoUrls: event.photoUrls ?? [],
    registrationMode: event.registrationMode,
    registrationClosesAt: event.registrationClosesAt,
    approvalMode: event.approvalMode,
    waitlistEnabled: event.waitlistEnabled,
    registeredCount: event.registeredCount,
    viewerRegistrationStatus: event.viewerRegistrationStatus,
  };
}

/** The venue, or "Online". */
export function eventPlace(event: Pick<EventDTO, 'format' | 'location'>) {
  return event.format === 'online' ? 'Online' : (event.location ?? '');
}

/**
 * The zone to show an event's times in. Online: the viewer's own, in the
 * browser (the server render falls back to the event's). In person: the venue's.
 */
export function eventDisplayTimeZone(
  event: Pick<EventDTO, 'format' | 'timeZone'>
) {
  return event.format === 'online' && 'window' in globalThis
    ? Intl.DateTimeFormat().resolvedOptions().timeZone
    : event.timeZone;
}
