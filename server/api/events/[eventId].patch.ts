import { authorizeEventAccess } from '~~/server/features/event/event.policy';
import { updateEvent } from '~~/server/features/event/event.service';
import {
  EventRouteParams,
  UpdateEventRequest,
} from '~~/shared/contracts/event';

export default defineEventHandler(async (event) => {
  const { eventId } = await parseRouteParams(event, EventRouteParams);
  const { record } = await authorizeEventAccess(event, eventId, 'event:update');
  const request = await parseRequestBody(event, UpdateEventRequest);
  const updated = await updateEvent(record, request);
  enrichLog(event, {
    event: {
      title: updated.title,
      time_zone: updated.timeZone,
      previous_time_zone:
        record.timeZone === updated.timeZone ? undefined : record.timeZone,
    },
  });
  return updated;
});
