import { listOrganizers } from '~~/server/features/opportunity/opportunity.repository';
import type { Collection } from '~~/shared/contracts/collection';
import type { OpportunityOrganizer } from '~~/shared/contracts/opportunity';
import { OrganizationRouteParams } from '~~/shared/contracts/organization';

/**
 * Organizers who can post opportunities, be an interview contact, or get form
 * response emails. Forms exist for companies too, so any workspace type.
 */
export default defineEventHandler(
  async (event): Promise<Collection<OpportunityOrganizer>> => {
    const { orgSlug } = await parseRouteParams(event, OrganizationRouteParams);
    const { organization } = await authorizeOrganizationAccess(
      event,
      orgSlug,
      'opportunity:create'
    );
    return { items: await listOrganizers(organization.id) };
  }
);
