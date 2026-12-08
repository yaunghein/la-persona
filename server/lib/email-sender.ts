import type { OrganizationType } from '~~/shared/utils/constants';

/**
 * Display names beside no-reply@ in the From header.
 *
 * Person names are typed by users, so they always carry "via LA PERSONA":
 * the name alone could impersonate anyone. Companies are white-label;
 * communities keep the platform name.
 */
type SenderOrganization = { name: string; type: OrganizationType };

export const PLATFORM_SENDER = 'LA PERSONA';

export function organizationSender(organization: SenderOrganization) {
  return organization.type === 'company'
    ? organization.name
    : `${organization.name} via ${PLATFORM_SENDER}`;
}

/** `organization` is the card's company or community; a personal one is left out. */
export function personSender(
  name: string,
  organization?: SenderOrganization | null
) {
  const person = name.trim() || 'Someone';
  // The organization name already makes the From header long, so keep the first name.
  if (organization && organization.type !== 'personal') {
    return `${person.split(/\s+/)[0]} @ ${organization.name} via ${PLATFORM_SENDER}`;
  }
  return `${person} via ${PLATFORM_SENDER}`;
}
