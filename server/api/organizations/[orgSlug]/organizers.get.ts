import { authorizeCommunityAccess } from '~~/server/features/organization/organization.policy';
import { listOrganizers } from '~~/server/features/opportunity/opportunity.repository';
import type { Collection } from '~~/shared/contracts/collection';
import type { OpportunityOrganizer } from '~~/shared/contracts/opportunity';
import { OrganizationRouteParams } from '~~/shared/contracts/organization';

/** Organizers who can post opportunities or be an interview contact. */
export default defineEventHandler(
  async (event): Promise<Collection<OpportunityOrganizer>> => {
    const { orgSlug } = await parseRouteParams(event, OrganizationRouteParams);
    const { organization } = await authorizeCommunityAccess(
      event,
      orgSlug,
      'opportunity:create'
    );
    return { items: await listOrganizers(organization.id) };
  }
);
