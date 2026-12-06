import { authorizeApplicationAccess } from '~~/server/features/opportunity/opportunity.policy';
import { changeApplicationStatus } from '~~/server/features/opportunity/opportunity.service';
import {
  OpportunityApplicationRouteParams,
  UpdateApplicationStatusRequest,
} from '~~/shared/contracts/opportunity';

/** Organizers move an application along; the applicant is emailed on each change. */
export default defineEventHandler(async (event) => {
  const { applicationId } = await parseRouteParams(
    event,
    OpportunityApplicationRouteParams
  );
  const found = await authorizeApplicationAccess(event, applicationId, {
    reviewer: 'update',
  });
  const request = await parseRequestBody(event, UpdateApplicationStatusRequest);
  const result = await changeApplicationStatus(
    found,
    found.organization,
    found.principal.user.id,
    request
  );
  enrichLog(event, {
    application: {
      from: found.application.status,
      to: result.row.status,
      interview_format: request.interview?.format,
    },
    email: { attempted: !!result.emails, to: result.to ? [result.to] : [] },
  });
  if (result.emails) trackEmailSends(event, result.emails);
  return result.row;
});
