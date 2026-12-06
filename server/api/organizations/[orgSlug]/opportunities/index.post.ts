import { authorizeCommunityAccess } from '~~/server/features/organization/organization.policy';
import { createOpportunity } from '~~/server/features/opportunity/opportunity.service';
import { CreateOpportunityRequest } from '~~/shared/contracts/opportunity';
import { OrganizationRouteParams } from '~~/shared/contracts/organization';

export default defineEventHandler(async (event) => {
  const { orgSlug } = await parseRouteParams(event, OrganizationRouteParams);
  const { organization, principal } = await authorizeCommunityAccess(
    event,
    orgSlug,
    'opportunity:create'
  );
  const request = await parseRequestBody(event, CreateOpportunityRequest);
  const created = await createOpportunity(
    organization.id,
    principal.user.id,
    request
  );
  enrichLog(event, {
    opportunity: {
      id: created.id,
      title: created.title,
      posted_by: request.postedByUserId,
    },
  });
  return respondCreated(event, `/api/opportunities/${created.id}`, created);
});
