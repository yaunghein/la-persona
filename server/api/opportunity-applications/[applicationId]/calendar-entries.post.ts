import { env } from '~~/env';
import { authorizeApplicationAccess } from '~~/server/features/opportunity/opportunity.policy';
import { addInterviewToGoogleCalendar } from '~~/server/features/opportunity/opportunity.service';
import { OpportunityApplicationRouteParams } from '~~/shared/contracts/opportunity';

/** The applicant adds their interview to Google Calendar. */
export default defineEventHandler(async (event) => {
  if (!env.GOOGLE_CALENDAR_ENABLED) throw notFound();
  const { applicationId } = await parseRouteParams(
    event,
    OpportunityApplicationRouteParams
  );
  const found = await authorizeApplicationAccess(event, applicationId, {
    applicant: true,
  });
  return addInterviewToGoogleCalendar(event, found, found.organization);
});
