import type { FormClosedReason } from '~~/shared/contracts/form';
import { isOrganizationManagerRole } from '~~/shared/permissions/organization';
import { ORGANIZATION_TYPES } from '~~/shared/utils/constants';

export function formStatusLabel(reason: FormClosedReason | null) {
  if (reason === 'archived') return 'Archived';
  if (reason === 'expired') return 'Ended';
  if (reason === 'full') return 'Full';
  if (reason === 'closed') return 'Closed';
  return 'Open';
}

/** Why the form isn't taking responses, in words an admin can act on. */
export function formClosedExplanation(
  reason: FormClosedReason | null,
  maxSubmissions: number | null
) {
  if (reason === 'archived')
    return 'This form is archived. Restore it to take responses again.';
  if (reason === 'expired')
    return 'The closing date has passed. Clear or move the date to reopen it.';
  if (reason === 'full')
    return `It reached its limit of ${maxSubmissions} responses. Raise or remove the limit to reopen it.`;
  if (reason === 'closed') return 'Responses are turned off.';
  return null;
}

/** Forms are for community organizers and company admins. */
export function canManageForms(
  org: { type: string; role?: string | null } | undefined
) {
  return (
    !!org &&
    (org.type === ORGANIZATION_TYPES.COMMUNITY ||
      org.type === ORGANIZATION_TYPES.COMPANY) &&
    isOrganizationManagerRole(org.role)
  );
}
