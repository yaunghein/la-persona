import { authorizeEventAccess } from '~~/server/features/event/event.policy';
import { describeEvent } from '~~/server/features/event/event.service';
import { EventRouteParams } from '~~/shared/contracts/event';

export default defineEventHandler(async (event) => {
  const { eventId } = await parseRouteParams(event, EventRouteParams);
  const access = await authorizeEventAccess(event, eventId, 'event:read');
  return describeEvent(
    access.record,
    access.principal.user.id,
    canAccessOrganization(access, 'event:update'),
    requestTimezoneOffset(event)
  );
});
