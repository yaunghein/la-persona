/**
 * Calendar times (event start, interview, deadline, form close) belong to a
 * zone: the event's own, or its organization's. Read and show them in that
 * zone, never the device's, so every viewer and email sees the same wall time.
 * One exception: pages show an online event in the viewer's own zone, because
 * its attendees can be anywhere (`eventDisplayTimeZone`).
 */

/** La Persona's home zone: new organizations start here, and platform dates (billing, back office) use it. */
export const PLATFORM_TIME_ZONE = 'Asia/Yangon';

type DateInput = Date | string;

const asDate = (value: DateInput) =>
  typeof value === 'string' ? new Date(value) : value;

/** True for an IANA zone name the runtime knows, e.g. "Asia/Yangon". */
export function isTimeZone(value: string) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

function zonedParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)!.value;
  return {
    weekday: part('weekday'),
    year: part('year'),
    monthName: part('month'),
    day: part('day'),
    hour: Number(part('hour')),
    minute: part('minute'),
  };
}

/** Milliseconds `timeZone` is ahead of UTC at `date`. */
function timeZoneOffsetMs(date: Date, timeZone: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
      .formatToParts(date)
      .map((part) => [part.type, Number(part.value)])
  );
  const wallClock = Date.UTC(
    parts.year!,
    parts.month! - 1,
    parts.day!,
    parts.hour!,
    parts.minute!,
    parts.second!
  );
  return wallClock - Math.floor(date.getTime() / 1000) * 1000;
}

/** A wall-clock date (`YYYY-MM-DD`) and time (`HH:mm`, `HH:mm:ss`) in `timeZone`, as an instant. */
export function zonedDateTime(day: string, time: string, timeZone: string) {
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number);
  const [hours = 0, minutes = 0, seconds = 0] = time.split(':').map(Number);
  const wallClock = Date.UTC(year, month - 1, date, hours, minutes, seconds);
  // The offset can change between the guess and the answer (DST), so check twice.
  const guess = wallClock - timeZoneOffsetMs(new Date(wallClock), timeZone);
  return new Date(wallClock - timeZoneOffsetMs(new Date(guess), timeZone));
}

/** `YYYY-MM-DD`: the calendar day `date` falls on in `timeZone`. */
export function zonedDateValue(date: DateInput, timeZone: string) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(asDate(date));
}

/** `HH:mm` in `timeZone`. */
export function zonedTimeValue(date: DateInput, timeZone: string) {
  const { hour, minute } = zonedParts(asDate(date), timeZone);
  return `${String(hour).padStart(2, '0')}:${minute}`;
}

/** The day after a `YYYY-MM-DD` day. */
export function nextDateValue(day: string) {
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, date + 1))
    .toISOString()
    .slice(0, 10);
}

/** Midnight starting `date`'s calendar day in `timeZone`. */
export function startOfZonedDay(date: DateInput, timeZone: string) {
  return zonedDateTime(zonedDateValue(date, timeZone), '00:00', timeZone);
}

/** "12 Dec 2026" */
export function formatZonedDate(date: DateInput, timeZone: string) {
  const { day, monthName, year } = zonedParts(asDate(date), timeZone);
  return `${day} ${monthName} ${year}`;
}

/** "Sat, 12 Dec 2026" */
export function formatZonedWeekdayDate(date: DateInput, timeZone: string) {
  const parts = zonedParts(asDate(date), timeZone);
  return `${parts.weekday}, ${parts.day} ${parts.monthName} ${parts.year}`;
}

/** "6:30 PM" */
export function formatZonedTime(date: DateInput, timeZone: string) {
  const { hour, minute } = zonedParts(asDate(date), timeZone);
  return `${hour % 12 || 12}:${minute} ${hour < 12 ? 'AM' : 'PM'}`;
}

/** "Myanmar Time", "Indochina Time", "Eastern Time": the zone's name in English. */
export function timeZoneName(timeZone: string, date: DateInput = new Date()) {
  return (
    new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longGeneric' })
      .formatToParts(asDate(date))
      .find((part) => part.type === 'timeZoneName')?.value ?? timeZone
  );
}

/**
 * " (Myanmar Time)" when the viewer's clock differs from `timeZone` at `date`,
 * else "". Reads the device clock, so call it in the browser only.
 */
export function viewerTimeZoneSuffix(date: DateInput, timeZone: string) {
  const value = asDate(date);
  const isSameClock =
    timeZoneOffsetMs(value, timeZone) === -value.getTimezoneOffset() * 60_000;
  return isSameClock ? '' : ` (${timeZoneName(timeZone, value)})`;
}

// Runtimes still list some zones under a city's old name (Asia/Saigon, Asia/Calcutta).
const RENAMED_CITIES: Record<string, string> = {
  Rangoon: 'Yangon',
  Saigon: 'Ho Chi Minh',
  Calcutta: 'Kolkata',
  Kiev: 'Kyiv',
  Katmandu: 'Kathmandu',
  Godthab: 'Nuuk',
  Faeroe: 'Faroe',
  Asmera: 'Asmara',
};

/**
 * One picker option per city, e.g. "Myanmar Time - Yangon (GMT+6:30)", so a
 * search for "Bangkok" finds its zone. `current` goes first, so it wins over
 * an alias that renders the same label (runtimes list Asia/Yangon as
 * Asia/Rangoon, for one).
 */
export function timeZoneOptions(current: string) {
  const now = new Date();
  const options = new Map<
    string,
    { value: string; label: string; city: string; offset: number }
  >();
  const zones = Intl.supportedValuesOf('timeZone');
  for (const value of isTimeZone(current) ? [current, ...zones] : zones) {
    const gmt = new Intl.DateTimeFormat('en-US', {
      timeZone: value,
      timeZoneName: 'shortOffset',
    })
      .formatToParts(now)
      .find((part) => part.type === 'timeZoneName')?.value;
    // "America/Argentina/Buenos_Aires" → "Buenos Aires"; "UTC" has no city.
    const zoneCity = value.includes('/')
      ? value.split('/').pop()!.replaceAll('_', ' ')
      : '';
    const city = RENAMED_CITIES[zoneCity] ?? zoneCity;
    const name = timeZoneName(value, now);
    const label = `${city ? `${name} - ${city}` : name} (${gmt})`;
    if (options.has(label)) continue;
    options.set(label, {
      value,
      label,
      city,
      offset: timeZoneOffsetMs(now, value),
    });
  }
  return [...options.values()]
    .sort((a, b) => a.offset - b.offset || a.label.localeCompare(b.label))
    .map(({ value, label, city }) => ({ value, label, city }));
}
