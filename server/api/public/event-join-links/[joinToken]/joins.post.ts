import { joinOnlineEvent } from '~~/server/features/event/event.service';
import { EventJoinLinkParams } from '~~/shared/contracts/event';

/** The attendee clicked Join: records attendance and returns the meeting link. */
export default defineEventHandler(async (event) => {
  const { joinToken } = await parseRouteParams(event, EventJoinLinkParams);
  const result = await joinOnlineEvent(event, joinToken);
  return respondCreated(
    event,
    `/api/public/event-join-links/${joinToken}`,
    result
  );
});
