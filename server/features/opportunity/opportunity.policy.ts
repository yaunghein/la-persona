import type { H3Event } from 'h3';
import {
  findApplicationById,
  findOpportunityById,
} from '~~/server/features/opportunity/opportunity.repository';
import type { OrganizationPermissionKey } from '~~/shared/permissions/organization';

/** Opportunities belong to a community; non-members see "not found". */
export async function authorizeOpportunityAccess(
  event: H3Event,
  opportunityId: string,
  permission: OrganizationPermissionKey
) {
  const record = await findOpportunityById(opportunityId);
  if (!record) throw notFound('Opportunity');

  const access = await authorizeOrganizationAccessById(
    event,
    record.organizationId,
    permission
  );
  assertCommunityOrganization(access.organization);
  enrichLog(event, { opportunity: { id: record.id, title: record.title } });
  return { record, ...access };
}

/**
 * An application, opened by its community's reviewers (`opportunityApplication:<action>`),
 * by the member who sent it (`applicant`), or by either. Anyone else gets "not found".
 */
export async function authorizeApplicationAccess(
  event: H3Event,
  applicationId: string,
  allowed: {
    reviewer?: 'read' | 'update';
    applicant?: boolean;
  }
) {
  const found = await findApplicationById(applicationId);
  if (!found) throw notFound('Application');

  const principal = requirePrincipal(event);
  const asApplicant =
    !!allowed.applicant && found.application.userId === principal.user.id;
  if (!asApplicant && !allowed.reviewer) throw notFound('Application');

  const access = await authorizeOrganizationAccessById(
    event,
    found.opportunity.organizationId,
    asApplicant
      ? 'opportunity:read'
      : `opportunityApplication:${allowed.reviewer!}`
  );
  assertCommunityOrganization(access.organization);
  enrichLog(event, {
    opportunity: { id: found.opportunity.id, title: found.opportunity.title },
    application: { id: found.application.id, status: found.application.status },
  });
  return { ...found, asApplicant, ...access };
}
