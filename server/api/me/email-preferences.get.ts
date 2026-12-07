import { listCommunityEmailPreferences } from '~~/server/features/opportunity/opportunity-email-opt-out.repository';
import type { Collection } from '~~/shared/contracts/collection';
import type { CommunityEmailPreference } from '~~/shared/contracts/opportunity';

/** Which communities may email the caller about opportunities. */
export default defineEventHandler(
  async (event): Promise<Collection<CommunityEmailPreference>> => {
    const principal = requirePrincipal(event);
    const rows = await listCommunityEmailPreferences(principal.user.id);
    return {
      items: rows.map(({ optedOutAt, ...organization }) => ({
        organization,
        opportunityEmails: !optedOutAt,
      })),
    };
  }
);
