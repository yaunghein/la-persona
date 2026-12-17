import { describeJoinLink } from '~~/server/features/event/event.service';
import { EventJoinLinkParams } from '~~/shared/contracts/event';

/** The personal join link page. Reading it never records attendance. */
export default defineEventHandler(async (event) => {
  const { joinToken } = await parseRouteParams(event, EventJoinLinkParams);
  return describeJoinLink(event, joinToken);
});
