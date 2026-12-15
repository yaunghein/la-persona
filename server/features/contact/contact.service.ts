import { env } from '~~/env';
import {
  findCardOwnerEmail,
  findCardWithContextBySlug,
  findLatestCardInOrganization,
  listContactCardIds,
  listWorkspaceCards,
  type CardRecord,
} from '~~/server/features/card/card.repository';
import {
  getContactRow,
  insertContact,
  insertLegacyContactExchange,
  listContactEvents,
  listContacts,
  updateContact,
  upsertSeamlessExchange,
  type ContactScope,
} from '~~/server/features/contact/contact.repository';
import {
  findLiveCheckedInEventId,
  findRegistrationByEventAndUser,
} from '~~/server/features/event/registration.repository';
import {
  countUsersContactLabels,
  listContactLabelsByContactIds,
  replaceContactLabels,
} from '~~/server/features/contact/contact-label.repository';
import { toContactSummary } from '~~/server/features/contact/contact.mapper';
import {
  sendContactExchangeEmail,
  sendContactExchangeVisitorEmail,
  type CardOrganization,
  type ExchangedContact,
} from '~~/server/features/contact/contact.notifications';
import { findOrganizationById } from '~~/server/features/organization/community.repository';
import { cardPhotoCandidates } from '~~/server/features/card/card.service';
import { toCsv } from '~~/server/lib/csv';
import {
  buildVcard,
  loadVcardPhoto,
  PLATFORM_VCARD_PHOTO,
  vcardFileName,
  vcardLinkSignature,
} from '~~/server/lib/vcard';
import type { EmailSendResult } from '~~/server/utils/wide-event';
import type { Collection, Page } from '~~/shared/contracts/collection';
import type {
  ContactEvent,
  ContactSummary,
  CreateContactExchangeRequest,
  CreateLegacyContactExchangeRequest,
  CreateManualContactRequest,
  ListContactsQuery,
  UpdateContactRequest,
} from '~~/shared/contracts/contact';
import { cards as legacyCards } from '~~/shared/utils/cards';
import { contactOriginLabel } from '~~/shared/utils/contact-origin';
import { ORGANIZATION_TYPES } from '~~/shared/utils/constants';
import {
  internationalPhone,
  normalizePhoneCountryCode,
  resolvedPhoneFields,
} from '~~/shared/utils/phone';

type FormExchangeInput = Extract<
  CreateContactExchangeRequest,
  { mode: 'form' }
>;

/** Emails continue after the response; the handler tracks them on the wide event. */
export type EmailDeliveries = {
  recipients: string[];
  deliveries: Promise<EmailSendResult[]>;
};

function cardHolderName(value: Pick<CardRecord, 'firstName' | 'lastName'>) {
  return [value.firstName, value.lastName].filter(Boolean).join(' ').trim();
}

function cardAsExchangedContact(
  value: CardRecord,
  fallbackEmail: string | null
): ExchangedContact {
  return {
    name: cardHolderName(value),
    email: value.email || fallbackEmail || '',
    phone: value.phone
      ? internationalPhone(value.phone, value.phoneCountryCode)
      : '',
    company: value.company || '',
    position: value.position || '',
  };
}

type ContactExchangeSend = {
  to: string | null | undefined;
  contact: ExchangedContact;
  saveContactUrl?: string;
  contactOrganization: CardOrganization | null;
  recipientOrganization: CardOrganization | null;
};

function deliverContactExchangeEmails(
  sends: ContactExchangeSend[]
): EmailDeliveries {
  const addressed = sends.filter(
    (send): send is ContactExchangeSend & { to: string } => !!send.to
  );
  return {
    recipients: addressed.map((send) => send.to),
    deliveries: Promise.all(addressed.map(sendContactExchangeEmail)),
  };
}

function contactVcardEmailUrl(contactId: string) {
  return `${env.BASE_URL}/api/public/contacts/${contactId}/vcard?signature=${vcardLinkSignature(`contact:${contactId}`)}`;
}

/**
 * Locked to the holder at the exchange: once a company card passes to someone
 * else, the visitor's old link stops instead of saving the new holder.
 */
function cardVcardEmailUrl(card: {
  id: string;
  slug: string;
  userId: string | null;
}) {
  return `${env.BASE_URL}/api/public/cards/${card.slug}/vcard?signature=${vcardLinkSignature(`card:${card.id}:${card.userId}`)}`;
}

/** A seamless contact gets the photo of the live card it mirrors; other contacts get the iconmark. */
export async function contactVcard(contactId: string) {
  const contact = toContactSummary(await getContactRow(contactId), []);
  const liveCard = contact.personaCardSlug
    ? await findCardWithContextBySlug(contact.personaCardSlug)
    : null;
  const photo = await loadVcardPhoto(
    liveCard ? cardPhotoCandidates(liveCard) : [PLATFORM_VCARD_PHOTO]
  );
  const parts = contact.name.trim().split(/\s+/).filter(Boolean);
  return {
    vcard: buildVcard(
      {
        firstName:
          parts.length > 1 ? parts.slice(0, -1).join(' ') : (parts[0] ?? ''),
        lastName: parts.length > 1 ? parts[parts.length - 1]! : '',
        phone: contact.phone,
        phoneCountryCode: contact.phoneCountryCode,
        email: contact.email,
        position: contact.position,
        company: contact.company,
      },
      photo?.base64 ?? null
    ),
    fileName: vcardFileName(contact.name),
    photoSource: photo?.source ?? null,
    card: liveCard,
  };
}

/** Labels are the viewer's own, so a manager never sees a member's labels. */
export async function listContactPage(
  scope: ContactScope,
  query: ListContactsQuery,
  viewerUserId: string
): Promise<Page<ContactSummary>> {
  const { rows, total } = await listContacts(scope, {
    ...query,
    labelOwnerUserId: viewerUserId,
    assignmentUserId:
      'cardOwnerUserId' in scope && scope.cardOwnerUserId
        ? viewerUserId
        : undefined,
  });
  const labels = await listContactLabelsByContactIds(
    rows.map((row) => row.contact.id),
    viewerUserId
  );
  return {
    items: rows.map((row) =>
      toContactSummary(row, labels.get(row.contact.id) ?? [])
    ),
    total,
    limit: query.limit,
    offset: query.offset,
  };
}

export async function listContactEventCollection(
  scope: ContactScope
): Promise<Collection<ContactEvent>> {
  const rows = await listContactEvents(scope);
  return {
    items: rows.map((row) => ({
      id: row.id,
      title: row.title,
      startsAt: row.startsAt.toISOString(),
    })),
  };
}

/** A contact's event must be one the card holder registered for, so it can't point at arbitrary events. */
async function assertRegisteredEvent(
  eventId: string,
  cardUserId: string | null
) {
  const registration = cardUserId
    ? await findRegistrationByEventAndUser(eventId, cardUserId)
    : null;
  if (!registration) {
    throw badRequest(
      'Choose an event you registered for.',
      'event_not_registered'
    );
  }
}

/**
 * Edits a contact. A seamless contact shows the other member's live card, so
 * its details can't change while that card exists; labels are the viewer's own.
 */
export async function editContact(
  contact: {
    id: string;
    cardUserId: string | null;
    source: string;
    liveCardId: string | null;
  },
  input: UpdateContactRequest,
  viewerUserId: string
): Promise<ContactSummary> {
  const { labelIds, note, eventId, phone, phoneCountryCode, ...details } =
    input;
  const changesDetails =
    phone !== undefined ||
    phoneCountryCode !== undefined ||
    Object.values(details).some((value) => value !== undefined);
  if (
    changesDetails &&
    contact.source === 'seamless_exchange' &&
    contact.liveCardId
  ) {
    throw conflict(
      "This contact shows their La Persona card, so its details can't be changed.",
      'contact_live_card'
    );
  }

  if (eventId) await assertRegisteredEvent(eventId, contact.cardUserId);
  if (
    labelIds &&
    (await countUsersContactLabels(viewerUserId, labelIds)) !== labelIds.length
  ) {
    throw badRequest('Choose labels from your own list.', 'label_not_found');
  }

  const values = {
    note,
    eventId,
    ...details,
    // An omitted country code keeps the stored one, so saving a number without
    // touching it never stamps the default country on it.
    ...(phone !== undefined
      ? {
          phone,
          phoneCountryCode: !phone
            ? null
            : phoneCountryCode === undefined
              ? undefined
              : normalizePhoneCountryCode(phoneCountryCode),
        }
      : {}),
  };
  // Drizzle rejects an update with nothing to set.
  if (Object.values(values).some((value) => value !== undefined)) {
    await updateContact(contact.id, values);
  }
  if (labelIds) await replaceContactLabels(contact.id, viewerUserId, labelIds);

  const [row, labels] = await Promise.all([
    getContactRow(contact.id),
    listContactLabelsByContactIds([contact.id], viewerUserId),
  ]);
  return toContactSummary(row, labels.get(contact.id) ?? []);
}

/** Managers see every card's contacts; members only their own cards'. */
export function organizationContactScope(
  organizationId: string,
  ownerUserId: string | null
): ContactScope {
  return ownerUserId
    ? { organizationId, cardOwnerUserId: ownerUserId }
    : { organizationId };
}

/**
 * Every card the user holds across personal, community and company
 * workspaces, plus cards they removed or left with, so those contacts stay.
 */
export async function workspaceContactScope(
  userId: string
): Promise<ContactScope> {
  return { cardIds: await listContactCardIds(userId), holderUserId: userId };
}

/** Upper bound for one export; far above any real workspace today. */
const CONTACT_EXPORT_LIMIT = 10_000;

export async function exportContactsCsv(
  scope: ContactScope,
  query: Omit<ListContactsQuery, 'limit' | 'offset'>,
  options: { includeOrigin: boolean; viewerUserId: string }
) {
  const { items } = await listContactPage(
    scope,
    { ...query, limit: CONTACT_EXPORT_LIMIT, offset: 0 },
    options.viewerUserId
  );
  const header = [
    'Name',
    'Role',
    'Company',
    'Phone',
    'Email',
    'Event',
    'Labels',
    'Note',
    'Holder',
    'Department',
  ];
  return toCsv([
    options.includeOrigin ? [...header, 'Origin'] : header,
    ...items.map((contact) => {
      const row = [
        contact.name,
        contact.position,
        contact.company,
        contact.phone,
        contact.email,
        contact.event?.title ?? null,
        contact.labels.map((label) => label.name).join(', ') || null,
        contact.note,
        contact.card?.holderName ?? null,
        contact.card?.departmentName ?? null,
      ];
      return options.includeOrigin
        ? [...row, contactOriginLabel(contact)]
        : row;
    }),
  ]);
}

export async function createManualContact(params: {
  organizationId: string;
  ownerUserId: string | null;
  input: CreateManualContactRequest;
}) {
  const targetCard = await findLatestCardInOrganization(
    params.organizationId,
    params.ownerUserId ?? undefined
  );
  if (!targetCard) {
    throw conflict(
      'Create a card in this workspace before adding contacts.',
      'card_required'
    );
  }

  const { input } = params;
  if (input.eventId)
    await assertRegisteredEvent(input.eventId, targetCard.userId);

  const phoneFields = resolvedPhoneFields(input.phone, input.phoneCountryCode);
  return insertContact({
    name: [input.firstName, input.lastName].filter(Boolean).join(' '),
    phone: phoneFields.phone || input.phone,
    phoneCountryCode: phoneFields.phoneCountryCode,
    email: input.email || null,
    position: input.position || null,
    company: input.company || null,
    note: input.note,
    eventId: input.eventId ?? null,
    cardId: targetCard.id,
    source: 'manual',
  });
}

/**
 * A visitor fills the public form on a card: save the contact for the card,
 * email the card holder the visitor's details and, when the visitor left an
 * email, send them the card holder's details.
 */
export async function exchangeContactViaForm(
  ownerCard: CardRecord,
  input: FormExchangeInput
) {
  const phone = input.phone.trim();
  const eventId = ownerCard.userId
    ? await findLiveCheckedInEventId([ownerCard.userId], new Date())
    : null;
  const saved = await insertContact({
    cardId: ownerCard.id,
    source: 'public_form',
    eventId,
    name: input.name,
    phone,
    phoneCountryCode: phone
      ? normalizePhoneCountryCode(input.phoneCountryCode)
      : null,
    email: input.email || null,
    company: input.company || null,
    position: input.position || null,
  });

  const [ownerAccountEmail, ownerOrganization] = await Promise.all([
    findCardOwnerEmail(ownerCard.id),
    findOrganizationById(ownerCard.organizationId),
  ]);
  const visitor: ExchangedContact = {
    name: input.name,
    email: input.email || '',
    phone: phone ? internationalPhone(phone, input.phoneCountryCode) : '',
    company: input.company || '',
    position: input.position || '',
  };

  const ownerEmail = ownerCard.email || ownerAccountEmail;
  const recipients: string[] = [];
  const deliveries: Promise<EmailSendResult>[] = [];
  if (ownerEmail) {
    recipients.push(ownerEmail);
    deliveries.push(
      sendContactExchangeEmail({
        to: ownerEmail,
        contact: visitor,
        saveContactUrl: contactVcardEmailUrl(saved.id),
        contactOrganization: null,
        recipientOrganization: ownerOrganization,
      })
    );
  }
  if (input.email) {
    recipients.push(input.email);
    deliveries.push(
      sendContactExchangeVisitorEmail({
        to: input.email,
        recipientName: input.name,
        contact: cardAsExchangedContact(ownerCard, ownerAccountEmail),
        cardSlug: ownerCard.slug,
        saveContactUrl: cardVcardEmailUrl(ownerCard),
        cardOrganization: ownerOrganization,
      })
    );
  }

  return {
    contactId: saved.id,
    eventId,
    emails: { recipients, deliveries: Promise.all(deliveries) },
  };
}

/**
 * The card a visitor shares: their card in the owner's community, else their
 * personal card. Several personal cards need `cardId` to pick one.
 */
async function resolveVisitorCard(
  ownerCard: CardRecord,
  visitor: { userId: string; cardId?: string }
) {
  const rows = await listWorkspaceCards(visitor.userId);
  const communityCard = rows.find(
    (row) =>
      row.organization.type === ORGANIZATION_TYPES.COMMUNITY &&
      row.card.organizationId === ownerCard.organizationId
  );
  if (communityCard) return communityCard.card;

  const personalCards = rows
    .filter((row) => row.organization.type === ORGANIZATION_TYPES.PERSONAL)
    .map((row) => row.card);
  if (visitor.cardId) {
    const chosen = personalCards.find((item) => item.id === visitor.cardId);
    if (!chosen) throw notFound('Card');
    return chosen;
  }
  if (personalCards.length === 1) return personalCards[0]!;
  if (personalCards.length === 0) {
    throw conflict(
      'Create your La Persona card before using Seamless Exchange.',
      'card_required'
    );
  }
  throw conflict('Choose which card to share.', 'card_choice_required');
}

/** A signed-in member swaps cards with the card holder; both get each other. */
export async function exchangeContactSeamlessly(
  ownerCard: CardRecord,
  visitor: { userId: string; email: string; cardId?: string }
) {
  if (!ownerCard.userId) {
    throw conflict(
      'This card is not linked to a La Persona account yet.',
      'card_unclaimed'
    );
  }
  if (ownerCard.userId === visitor.userId) {
    throw badRequest(
      'You cannot exchange contact with your own card.',
      'own_card'
    );
  }

  const visitorCard = await resolveVisitorCard(ownerCard, visitor);
  const eventId = await findLiveCheckedInEventId(
    [ownerCard.userId, visitor.userId],
    new Date()
  );

  const toSide = (holderCard: CardRecord, contactCard: CardRecord) => ({
    cardId: holderCard.id,
    name: cardHolderName(contactCard),
    phone: contactCard.phone || '',
    phoneCountryCode: contactCard.phone
      ? normalizePhoneCountryCode(contactCard.phoneCountryCode)
      : null,
    email: contactCard.email || null,
    company: contactCard.company || null,
    position: contactCard.position || null,
    laPersonaUserId: contactCard.userId,
    laPersonaCardId: contactCard.id,
    eventId,
  });

  const { ownerContactId, visitorContactId } = await upsertSeamlessExchange(
    toSide(ownerCard, visitorCard),
    toSide(visitorCard, ownerCard)
  );

  const [ownerAccountEmail, ownerOrganization, visitorOrganization] =
    await Promise.all([
      findCardOwnerEmail(ownerCard.id),
      findOrganizationById(ownerCard.organizationId),
      findOrganizationById(visitorCard.organizationId),
    ]);
  const ownerEmail = ownerAccountEmail || ownerCard.email || '';
  const visitorEmail = visitor.email || visitorCard.email || '';

  return {
    ownerContactId,
    visitorContactId,
    visitorCardId: visitorCard.id,
    eventId,
    emails: deliverContactExchangeEmails([
      {
        to: ownerEmail,
        contact: cardAsExchangedContact(visitorCard, visitorEmail),
        saveContactUrl: contactVcardEmailUrl(ownerContactId),
        contactOrganization: visitorOrganization,
        recipientOrganization: ownerOrganization,
      },
      {
        to: visitorEmail,
        contact: cardAsExchangedContact(ownerCard, ownerEmail),
        saveContactUrl: contactVcardEmailUrl(visitorContactId),
        contactOrganization: ownerOrganization,
        recipientOrganization: visitorOrganization,
      },
    ]),
  };
}

/** Pre-platform static cards keep their own table; the owner email comes from the card, never the client. */
export async function exchangeContactWithLegacyCard(
  legacyCardId: string,
  input: CreateLegacyContactExchangeRequest
) {
  const legacyCard = legacyCards.find((item) => item.id === legacyCardId);
  if (!legacyCard) throw notFound('Card');

  const saved = await insertLegacyContactExchange({
    name: input.name,
    phone: input.phone,
    email: input.email || '',
    company: input.company || null,
    position: input.position || null,
    ownerEmail: legacyCard.email,
  });

  return {
    contactId: saved.id,
    ownerEmail: legacyCard.email,
    emails: deliverContactExchangeEmails([
      {
        to: legacyCard.email,
        contact: {
          name: input.name,
          email: input.email || '',
          phone: input.phone,
          company: input.company || '',
          position: input.position || '',
        },
        contactOrganization: null,
        recipientOrganization: null,
      },
      {
        to: input.email,
        contact: {
          name: legacyCard.name,
          email: legacyCard.email,
          phone: legacyCard.phone,
          company: '',
          position: '',
        },
        // Pre-platform cards keep their hand-made vCard file.
        saveContactUrl: `${env.BASE_URL}${legacyCard.vcf}`,
        contactOrganization: null,
        recipientOrganization: null,
      },
    ]),
  };
}
