import { submitEventForm } from '~~/server/features/event/event.service';
import {
  EventRouteParams,
  SubmitEventFormRequest,
} from '~~/shared/contracts/event';

/**
 * A visitor who isn't signed in sends the event form. The answers wait for
 * the magic link it emails; 202 either way, so nobody learns who has an account.
 */
export default defineEventHandler(async (event) => {
  const { eventId } = await parseRouteParams(event, EventRouteParams);
  const request = await parseRequestBody(event, SubmitEventFormRequest);
  await submitEventForm(event, eventId, request);
  return respondAccepted(event, { email: request.email });
});
