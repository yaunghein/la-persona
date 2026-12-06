import { authorizeApplicationAccess } from '~~/server/features/opportunity/opportunity.policy';
import { updateMyAnswers } from '~~/server/features/opportunity/opportunity.service';
import {
  ApplyToOpportunityRequest,
  OpportunityApplicationRouteParams,
} from '~~/shared/contracts/opportunity';

/** The applicant changes their answers until an organizer opens the application. */
export default defineEventHandler(async (event) => {
  const { applicationId } = await parseRouteParams(
    event,
    OpportunityApplicationRouteParams
  );
  const { application, opportunity } = await authorizeApplicationAccess(
    event,
    applicationId,
    { applicant: true }
  );
  const request = await parseRequestBody(event, ApplyToOpportunityRequest);
  return updateMyAnswers(opportunity, application, request);
});
