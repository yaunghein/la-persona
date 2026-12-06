import { authorizeApplicationAccess } from '~~/server/features/opportunity/opportunity.policy';
import { createApplicationFileLink } from '~~/server/features/opportunity/opportunity.service';
import { OpportunityApplicationFileRouteParams } from '~~/shared/contracts/opportunity';

/** A short-lived link to one uploaded file, for reviewers or the applicant. */
export default defineEventHandler(async (event) => {
  const { applicationId, fieldId } = await parseRouteParams(
    event,
    OpportunityApplicationFileRouteParams
  );
  const { application } = await authorizeApplicationAccess(
    event,
    applicationId,
    { reviewer: 'read', applicant: true }
  );
  enrichLog(event, {
    audit: 'opportunity_file_read',
    file: { field_id: fieldId },
  });
  return createApplicationFileLink(application, fieldId);
});
