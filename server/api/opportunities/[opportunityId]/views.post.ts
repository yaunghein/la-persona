import { authorizeOpportunityAccess } from '~~/server/features/opportunity/opportunity.policy';
import { insertOpportunityView } from '~~/server/features/opportunity/opportunity.repository';
import { OpportunityRouteParams } from '~~/shared/contracts/opportunity';

// One view per member per opportunity per 10 minutes, so refreshes don't
// inflate views. Same rule as card views.
const VIEW_COOKIE_MAX_AGE = 60 * 10;

/** Counts a member opening the opportunity; no one is recorded. */
export default defineEventHandler(async (event) => {
  const { opportunityId } = await parseRouteParams(
    event,
    OpportunityRouteParams
  );
  const access = await authorizeOpportunityAccess(
    event,
    opportunityId,
    'opportunity:read'
  );
  // Organizers checking their own opportunity isn't interest from members.
  if (canAccessOrganization(access, 'opportunity:update')) {
    return respondNoContent(event);
  }

  const cookieName = `lp_viewed_opportunity_${access.record.id}`;
  if (getCookie(event, cookieName)) return respondNoContent(event);
  setCookie(event, cookieName, '1', {
    httpOnly: true,
    secure: !import.meta.dev,
    sameSite: 'lax',
    path: '/',
    maxAge: VIEW_COOKIE_MAX_AGE,
  });

  await insertOpportunityView(access.record.id);
  return respondNoContent(event);
});
