import { eq } from 'drizzle-orm';
import { db } from '~~/server/db';
import { findCommunitySettingByOrganizationId } from '~~/server/features/organization/community-setting.repository';
import { findOrganizationById } from '~~/server/features/organization/community.repository';
import { organizationSender } from '~~/server/lib/email-sender';
import { emailBrand } from '~~/shared/utils/email-brand';
import { event as eventTable } from '~~/server/db/schema';
import { env } from '~~/env';
import { ROUTES } from '~~/shared/utils/routes';
import { timeZoneName } from '~~/shared/utils/time-zone';

function formatDate(date: Date, timeZone: string) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

function formatTimeOfDay(date: Date, timeZone: string) {
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: 'numeric',
    minute: 'numeric',
  }).format(date);
}

// "1:00 PM" → "1 PM"; keeps minutes when they matter.
function formatTime(date: Date, timeZone: string) {
  return formatTimeOfDay(date, timeZone).replace(':00', '');
}

/** "2:15 PM, 11 November 2026" in the event's time zone. */
export function formatEventDateTime(date: Date, timeZone: string) {
  return `${formatTimeOfDay(date, timeZone)}, ${formatDate(date, timeZone)}`;
}

/**
 * Event details and community artwork shared by every attendee email for one
 * event. Load once per send, then add per-recipient bits with the helpers below.
 */
export async function loadEventEmailContent(params: {
  eventId: string;
  organizationId: string;
}) {
  const [eventRow, setting, organization] = await Promise.all([
    db.query.event.findFirst({
      where: eq(eventTable.id, params.eventId),
      columns: {
        format: true,
        location: true,
        mapUrl: true,
        recordingUrl: true,
        startsAt: true,
        endsAt: true,
        timeZone: true,
      },
    }),
    findCommunitySettingByOrganizationId(params.organizationId),
    findOrganizationById(params.organizationId),
  ]);
  if (!eventRow || !organization) return null;

  return {
    organizationName: organization.name,
    fromName: organizationSender(organization),
    brand: emailBrand(organization),
    timeZone: eventRow.timeZone,
    isOnline: eventRow.format === 'online',
    recordingUrl: eventRow.recordingUrl,
    details: {
      eventDate: formatDate(eventRow.startsAt, eventRow.timeZone),
      // Named, because a recipient's own clock may differ from the event's.
      eventTime: `${formatTime(eventRow.startsAt, eventRow.timeZone)} - ${formatTime(eventRow.endsAt, eventRow.timeZone)} (${timeZoneName(eventRow.timeZone, eventRow.startsAt)})`,
      eventLocation: eventRow.location ?? 'Online',
      directionsUrl:
        eventRow.mapUrl ||
        (eventRow.location
          ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(eventRow.location)}`
          : null),
      assetBaseUrl: env.BASE_URL,
    },
    images: {
      qrBackgroundUrl: resolveObjectStorageUrl(setting?.emailQrBackgroundUrl),
      contactExchangeUrl: resolveObjectStorageUrl(
        setting?.emailContactExchangeUrl
      ),
      afterEventUrl: resolveObjectStorageUrl(setting?.emailAfterEventUrl),
      // Busts the year-long QR image cache when the background changes.
      version: setting?.updatedAt.getTime() ?? 0,
    },
  };
}

export type EventEmailContent = NonNullable<
  Awaited<ReturnType<typeof loadEventEmailContent>>
>;

/** The value encoded in a card's QR, same as the wallpaper download. */
export function publicCardUrl(cardSlug: string) {
  return `${env.BASE_URL}/c/${cardSlug}`;
}

/** The attendee's personal join link to an online event. */
export function eventJoinUrl(eventId: string, joinToken: string) {
  return `${env.BASE_URL}${ROUTES.EVENTS.JOIN(eventId, joinToken)}`;
}

export function qrTicketImageUrl(cardSlug: string, version: number) {
  return `${env.BASE_URL}/api/public/cards/${cardSlug}/qr-ticket?v=${version}`;
}

export function cardContactInfoUrl(orgSlug: string, cardSlug: string) {
  return `${env.BASE_URL}${ROUTES.PLATFORM.ROOT}/${orgSlug}/cards/${cardSlug}`;
}

/** Attendees open their own contacts. Community members cannot open the community contacts page. */
export function personalContactsUrl() {
  return `${env.BASE_URL}${ROUTES.PLATFORM.CONTACTS}`;
}

export function firstName(
  cardFirstName: string | null | undefined,
  accountName: string | null | undefined
) {
  return cardFirstName || accountName?.split(' ')[0] || 'there';
}
