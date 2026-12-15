# New Form Flow: Progress

## Done

### Event registration flow (Figma redesign)

- **Form first**
  - Events have custom form fields (`event.fields`).
  - `registration-form.vue` (new) uses Turnstile and saves a draft in sessionStorage.
  - The submit button reads one of:
    - **Continue** (signed out)
    - **Request to Join the Event** (approval is manual)
    - **Register**
    - **Register as Walk-in**
- **"Be part of {community}" screen** (`register-community.vue`)
  - 3-slide carousel (`public/carousel/`).
  - Send Verification Email:
    - stays enabled and waits for the Turnstile token on tap;
    - shows a spinner next to the label while sending, and the label doesn't move.
- **"Check your inbox" screen**
  - `IconInbox`, numbered steps, and a Resend button with a countdown.
  - Resend still works after a refresh.
- **Step in the URL:** `?step=form|community|sent` survives a refresh.
- **Clearing state:** the draft and the step are cleared when the success screen shows.
  - Helper: `app/features/event/utils/event-form-draft.ts`, imported explicitly.
- **Success screen** (`onboarding-registered.vue`)
  - Either "You're all set" or "Request sent / Almost there."
  - Adds "Your email has been verified" when the visitor came from the magic link.
- **Removed:** Mingalarbar onboarding, the community-setup page, and the `memberships` / `walk-in-memberships` routes.
- **Server**
  - `POST /api/public/events/{id}/registration-requests` (rate limit 30).
  - Migration `0042`:
    - new table `event_registration_request`;
    - new columns `event_registration.answers` and `decline_reason`, and `event.fields`.
  - New status `declined`.
  - New script `db:purge-registration-requests` (in AGENTS.md).
- **Community card:** a new card takes the first and last name typed in the form. An existing card's name is not changed.
- **Decline**
  - `decline-modal.vue` (new).
  - The Decline button in the attendee slideover uses the house secondary style.

### Signed-in members registering in the app

- Register on an event card still opens the details slideover first.
- No questions: Register there registers in one click, as before.
- With questions: the slideover swaps to the form (account email locked) instead of sending them to the public page. Cancel returns to the details; success shows the usual screen.

### Slideover state in the URL and email deep links

- **Attendee profile:** `?attendee=<registrationId>`. The organizer's "pending request" email links here.
- **Opportunity application:** `?application=<id>`, backed by the new `GET /api/opportunity-applications/{id}`. The new-application email links here.
- **Members list:** `?member=<id>`.
- **Thakhin organizations:** Brand Assets `?assets=<orgId>`, Company Cards `?cards=<orgId>`.

### Modals above slideovers (project-wide)

- `app.config.ts`: modal overlay and content at `z-60`.
- `main.css`: popper content wrapper at `z-index: 70`.

### Forms feature page

- Turnstile is `interaction-only`, and submit waits for the token.

### Email redesign (all templates)

- **Layout:** boxless, 520px wide (as in Figma), Red Hat Display with an Arial fallback.
- **Header and footer:**
  - left-aligned wordmark;
  - smaller round org logo (72px);
  - new footer.
- **Shared parts**
  - Rewritten: `email-styles.ts`, `EmailButton`, `EmailButtonPair` (button and link side by side, same size), `EmailEventDetails`, `EmailContactInfoCta`, `EmailDetails`, `EmailFallbackLink`.
  - Added: `EmailList`.
  - Deleted: `EmailSection`, `EmailStep`, `EmailContactsCta`.
- **Templates**
  - All templates are restyled and keep "Hi {name}".
  - Button labels are in Title Case.
  - New: `EventRegistrationPending`, `EventRegistrationDeclined`.
- **MagicLink:** the verification email now has the recipient's name and the organization's branding.

### vCard

- If there is no card photo and no org photo, the vCard falls back to the LA PERSONA iconmark (`public/images/iconmark_light.jpg`).
- Contacts with no live card get the iconmark too.

### Other

- **Label select:** search icon, rows of equal height, and no stuck highlight.
- **User menu:** theme switcher hidden.
- **Thakhin:** avatars on the organization and user lists; compact inbox buttons on mobile.
- **`server/plugins/strip-ignored-html-attributes.ts`:** removes the `onerror` that the CSP blocks and the `integrity` attribute on fetch preloads.
- **Event create slideover:** reworked.

## Not yet verified

- Signed-in organizer pages (the attendee, application and member deep links) haven't been checked in a browser. Sign-in needs a real magic link sent through SES.
- Registering with questions from the in-app slideover hasn't been clicked through in a browser.
- The full magic-link round trip to the success screen hasn't been run end to end.

## Next

- Split into Conventional Commits:
  - registration flow
  - email redesign
  - URL-state slideovers
  - miscellaneous UI
