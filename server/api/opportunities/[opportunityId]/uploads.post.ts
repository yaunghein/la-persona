import { authorizeOpportunityAccess } from '~~/server/features/opportunity/opportunity.policy';
import { issueApplicationUploadTicket } from '~~/server/features/opportunity/opportunity.service';
import { CreateFormUploadRequest } from '~~/shared/contracts/form';
import { OpportunityRouteParams } from '~~/shared/contracts/opportunity';

/** Presigned PUT for one file answer (CV, portfolio) before applying. */
export default defineEventHandler(async (event) => {
  const { opportunityId } = await parseRouteParams(
    event,
    OpportunityRouteParams
  );
  const { record, principal } = await authorizeOpportunityAccess(
    event,
    opportunityId,
    'opportunityApplication:create'
  );
  const request = await parseRequestBody(event, CreateFormUploadRequest);
  enrichLog(event, {
    upload: { field_id: request.fieldId, content_type: request.contentType },
  });
  return issueApplicationUploadTicket(record, principal.user.id, request);
});
