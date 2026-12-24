import { authorizeEventAccess } from '~~/server/features/event/event.policy';
import { summarizeEventQuestions } from '~~/server/features/event/event.service';
import {
  EventQuestionStatsQuery,
  EventRouteParams,
} from '~~/shared/contracts/event';

export default defineEventHandler(async (event) => {
  const { eventId } = await parseRouteParams(event, EventRouteParams);
  const access = await authorizeEventAccess(event, eventId, 'event:update');
  const filters = await parseRequestQuery(event, EventQuestionStatsQuery);
  enrichLog(event, { event: { id: access.record.id }, stats: filters });
  return summarizeEventQuestions(access.record, filters);
});
