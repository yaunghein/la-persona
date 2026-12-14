/** sessionStorage key for a visitor's unsent answers to an event's form. */
export function eventFormDraftKey(eventId: string) {
  return `lp-event-form:${eventId}`;
}

/** Drops the saved answers once they've become a registration. */
export function clearEventFormDraft(eventId: string) {
  try {
    sessionStorage.removeItem(eventFormDraftKey(eventId));
  } catch {
    // Storage off: there's nothing saved.
  }
}
