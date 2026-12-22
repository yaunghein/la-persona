import { formatZonedDate, formatZonedTime, startOfZonedDay } from './time-zone';

const TIME_VALUE_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_VALUE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isEventDateValue(value: string) {
  return DATE_VALUE_RE.test(value);
}

export function isEventTimeValue(value: string) {
  return TIME_VALUE_RE.test(value);
}

function asDate(value: Date | string) {
  return typeof value === 'string' ? new Date(value) : value;
}

/** "12 Dec 2026\n6:00 PM - 9:00 PM" in the event's zone. */
export function formatEventDateTimeRange(
  startsAt: Date | string,
  endsAt: Date | string,
  timeZone: string
) {
  return `${formatZonedDate(startsAt, timeZone)}\n${formatZonedTime(startsAt, timeZone)} - ${formatZonedTime(endsAt, timeZone)}`;
}

export type EventPhase = 'before' | 'live' | 'past';

export type RegistrationBlock = 'past' | 'closed' | 'invite_only' | 'full';

export function eventPhase(
  startsAt: Date | string,
  endsAt: Date | string
): EventPhase {
  const now = Date.now();
  if (asDate(endsAt).getTime() < now) return 'past';
  if (asDate(startsAt).getTime() > now) return 'before';
  return 'live';
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** The personal join link opens the meeting this long before an online event starts. */
export const JOIN_OPENS_BEFORE_MS = 15 * 60 * 1000;

export type JoinPhase = 'not_started' | 'live' | 'ended';

export function joinPhase(
  startsAt: Date | string,
  endsAt: Date | string,
  now = Date.now()
): JoinPhase {
  if (asDate(endsAt).getTime() < now) return 'ended';
  if (asDate(startsAt).getTime() - JOIN_OPENS_BEFORE_MS > now)
    return 'not_started';
  return 'live';
}

/** Check-in opens at midnight in the event's zone on the start day and closes when the event ends. */
export function checkInPhase(
  startsAt: Date | string,
  endsAt: Date | string,
  timeZone: string
): EventPhase {
  const now = Date.now();
  if (asDate(endsAt).getTime() < now) return 'past';
  if (startOfZonedDay(asDate(startsAt), timeZone).getTime() > now)
    return 'before';
  return 'live';
}

/** True from midnight on the start day through midnight at the end of the end day, in `timeZone`. */
export function isDuringEventDays(
  now: Date,
  startsAt: Date | string,
  endsAt: Date | string,
  timeZone: string
) {
  const time = now.getTime();
  const start = startOfZonedDay(asDate(startsAt), timeZone).getTime();
  const end = startOfZonedDay(asDate(endsAt), timeZone).getTime() + DAY_MS;
  return time >= start && time < end;
}

export function eventStatus(endsAt: Date | string): 'upcoming' | 'past' {
  return asDate(endsAt).getTime() >= Date.now() ? 'upcoming' : 'past';
}

export function eventScheduleError(
  startsAt: Date,
  endsAt: Date,
  options: { allowPast: boolean }
) {
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) {
    return null;
  }

  if (endsAt <= startsAt) return 'End time must be after start time';

  if (!options.allowPast && eventStatus(endsAt) === 'past') {
    return 'This event has already ended';
  }

  return null;
}

export function registrationBlockReason(input: {
  startsAt: Date | string;
  endsAt: Date | string;
  registrationMode: 'open' | 'closed' | 'invite_only';
  registrationClosesAt: Date | string | null;
  capacity: number | null;
  registeredCount: number;
  /** A full event takes waitlist entries instead. Walk-ins leave it out. */
  waitlistEnabled?: boolean;
}): RegistrationBlock | null {
  if (eventStatus(input.endsAt) === 'past') return 'past';
  if (input.registrationMode === 'closed') return 'closed';
  if (
    input.registrationClosesAt &&
    new Date(input.registrationClosesAt) <= new Date()
  ) {
    return 'closed';
  }
  if (input.registrationMode === 'invite_only') return 'invite_only';
  if (
    input.capacity != null &&
    input.registeredCount >= input.capacity &&
    !input.waitlistEnabled
  ) {
    return 'full';
  }
  return null;
}

/**
 * A new online registration joins the waitlist: the event is full, or people
 * already wait, so a freed seat goes to them first (the organizer approves).
 */
export function joinsWaitlist(input: {
  capacity: number | null;
  registeredCount: number;
  waitlistEnabled: boolean;
  hasWaitlist: boolean;
}) {
  return (
    input.waitlistEnabled &&
    input.capacity != null &&
    (input.registeredCount >= input.capacity || input.hasWaitlist)
  );
}

export function registrationBlockMessage(reason: RegistrationBlock) {
  switch (reason) {
    case 'past':
      return 'This event has ended';
    case 'closed':
      return 'Registration is closed for this event';
    case 'invite_only':
      return 'This event is invite only';
    case 'full':
      return 'This event is at capacity';
  }
}

export function spotsRemaining(
  capacity: number | null,
  registeredCount: number
) {
  if (capacity == null) return null;
  return Math.max(capacity - registeredCount, 0);
}

function timeOptionLabel(value: string) {
  const [hour = 0, minute = 0] = value.split(':').map(Number);
  const suffix = hour < 12 ? 'AM' : 'PM';
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${hour12}:${String(minute).padStart(2, '0')} ${suffix}`;
}

/** Half-hour slots, plus any current values off the grid (e.g. an event created in another timezone). */
export function eventTimeOptions(currentValues: string[] = []) {
  const values = new Set<string>();

  for (let hour = 0; hour < 24; hour += 1) {
    for (const minute of [0, 30]) {
      values.add(
        `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
      );
    }
  }
  for (const value of currentValues) {
    if (isEventTimeValue(value)) values.add(value);
  }

  return [...values]
    .sort()
    .map((value) => ({ label: timeOptionLabel(value), value }));
}
