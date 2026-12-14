import { registerForEvent } from '~~/server/features/event/event.service';
import {
  EventRouteParams,
  RegisterForEventRequest,
} from '~~/shared/contracts/event';

/** The caller registers from the walk-in page and joins the community (idempotent). */
export default defineEventHandler(async (event) => {
  const { eventId } = await parseRouteParams(event, EventRouteParams);
  const principal = requirePrincipal(event);
  const request = await parseRequestBody(event, RegisterForEventRequest);

  const { registration, created, organization } = await registerForEvent(
    event,
    { eventId, registrant: principal.user, request, source: 'walk_in' }
  );
  enrichLog(event, {
    organization_id: organization.id,
    registration: {
      event_id: eventId,
      registration_id: registration.id,
      source: 'walk_in',
      result: created ? registration.status : 'already_registered',
    },
  });
  return created
    ? respondCreated(
        event,
        `/api/registrations/${registration.id}`,
        registration
      )
    : registration;
});
