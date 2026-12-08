import { env } from '~~/env';
import { publicCardUrl } from '~~/server/features/event/event-email-content';
import { personSender } from '~~/server/lib/email-sender';
import { sendEmail } from '~~/server/lib/mailer';
import {
  emailErrorLabel,
  type EmailSendResult,
} from '~~/server/utils/wide-event';
import type { OrganizationType } from '~~/shared/utils/constants';
import { emailBrand } from '~~/shared/utils/email-brand';
import { ROUTES } from '~~/shared/utils/routes';

const TEMPLATE = 'contact_exchange';

/** The person whose details the recipient is receiving. */
export type ExchangedContact = {
  name: string;
  email: string;
  phone: string;
  company: string;
  position: string;
};

/** The organization a card belongs to; personal ones brand as the platform. */
export type CardOrganization = {
  name: string;
  slug: string;
  type: OrganizationType;
  logo: string | null;
  brandColor: string | null;
};

/**
 * One recipient per message. Subject and body come from a fixed template, so
 * public callers can never choose the content or fan out to many addresses.
 */
export async function sendContactExchangeEmail(params: {
  to: string;
  contact: ExchangedContact;
  /** Downloads the contact's vCard; left out for pre-platform cards' visitors. */
  saveContactUrl?: string;
  /** The card the contact exchanged from (null for a form visitor). */
  contactOrganization: CardOrganization | null;
  /** The card the recipient was exchanged with. */
  recipientOrganization: CardOrganization | null;
}): Promise<EmailSendResult> {
  const to = [params.to];
  const name = params.contact.name.trim() || 'Someone';
  try {
    const html = await renderEmailComponent('ContactExchange', {
      ...params.contact,
      // null, not undefined: the template's preview default would show a dead button.
      saveContactUrl: params.saveContactUrl ?? null,
      // The workspace the card lives in, so company and community members
      // land on that workspace's contacts, not their personal one.
      contactsUrl: params.recipientOrganization
        ? `${env.BASE_URL}${ROUTES.PLATFORM.ROOT}/${params.recipientOrganization.slug}/contacts`
        : `${env.BASE_URL}${ROUTES.PLATFORM.CONTACTS}`,
      brand: emailBrand(params.recipientOrganization),
      reason: `You received this because ${name} exchanged contacts with your digital card.`,
    });
    await sendEmail({
      to,
      fromName: personSender(name, params.contactOrganization),
      subject: `${name} exchanged contacts with you`,
      html,
    });
    return { ok: true, template: TEMPLATE, to };
  } catch (error) {
    return { ok: false, template: TEMPLATE, to, error: emailErrorLabel(error) };
  }
}

/** A public-form visitor without an account gets the card holder's details and a link to their card. */
export async function sendContactExchangeVisitorEmail(params: {
  to: string;
  recipientName: string;
  contact: ExchangedContact;
  cardSlug: string;
  saveContactUrl: string;
  cardOrganization: CardOrganization | null;
}): Promise<EmailSendResult> {
  const template = 'contact_exchange_visitor';
  const to = [params.to];
  try {
    const html = await renderEmailComponent('ContactExchangeVisitor', {
      ...params.contact,
      recipientName: params.recipientName,
      cardUrl: publicCardUrl(params.cardSlug),
      saveContactUrl: params.saveContactUrl,
      brand: emailBrand(params.cardOrganization),
      reason: `You received this because you shared your details with ${params.contact.name}'s digital card.`,
    });
    await sendEmail({
      to,
      fromName: personSender(params.contact.name, params.cardOrganization),
      subject: `${params.contact.name}'s contact details`,
      html,
    });
    return { ok: true, template, to };
  } catch (error) {
    return { ok: false, template, to, error: emailErrorLabel(error) };
  }
}
