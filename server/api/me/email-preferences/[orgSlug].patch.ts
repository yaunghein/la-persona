import {
  deleteOpportunityEmailOptOut,
  insertOpportunityEmailOptOut,
} from '~~/server/features/opportunity/opportunity-email-opt-out.repository';
import type { CommunityEmailPreference } from '~~/shared/contracts/opportunity';
import { UpdateCommunityEmailPreferenceRequest } from '~~/shared/contracts/opportunity';
import { OrganizationRouteParams } from '~~/shared/contracts/organization';

/** Members only: a non-member gets 404 from the membership check. */
export default defineEventHandler(
  async (event): Promise<CommunityEmailPreference> => {
    const { orgSlug } = await parseRouteParams(event, OrganizationRouteParams);
    const request = await parseRequestBody(
      event,
      UpdateCommunityEmailPreferenceRequest
    );
    const { organization, principal } = await authorizeOrganizationAccess(
      event,
      orgSlug
    );
    assertCommunityOrganization(organization);

    if (request.opportunityEmails) {
      await deleteOpportunityEmailOptOut(principal.user.id, organization.id);
    } else {
      await insertOpportunityEmailOptOut(principal.user.id, organization.id);
    }
    enrichLog(event, {
      opportunity_email_opt_out: {
        action: request.opportunityEmails ? 'opt_in' : 'opt_out',
      },
    });
    return {
      organization: {
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
      },
      opportunityEmails: request.opportunityEmails,
    };
  }
);
