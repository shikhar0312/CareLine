# CareLine progress

**0 of 10 implementation chapters complete.** The project instructions and design are ready for review. The apps, database, and services are pending. Next action is to approve the Chapter 01 setup plan.

Current phase is project setup. The initial release is a web-only demo using made-up data and free tiers. Read the [architecture and API design](Architecture.md) before planning any chapter. Update the chapter status, task boxes, test results, and total together after each chapter. Get approval before starting the next chapter.

## Chapter 01 — Empty apps

Status: Pending · [Component layout](Architecture.md#components)

- [ ] Create the React and Vite frontend and FastAPI backend shells.
- [ ] Document and run the setup, startup, and smoke-test commands.

**Checkpoint.** Open the local page and request the health endpoint. The page loads and the API reports it is running. Verification is pending.

## Chapter 02 — Supabase connection

Status: Pending · [Free-tier and credential boundaries](Architecture.md#security-and-free-tier-boundaries)

- [ ] Set up the Supabase Free project and configure the backend environment.
- [ ] Verify backend connectivity and exercise a failed connection without exposing secrets.

**Checkpoint.** Run the connectivity check with valid and invalid configuration. Valid configuration connects and invalid configuration returns a clear error. Verification is pending.

## Chapter 03 — Tables and token allocation

Status: Pending · [Database design](Architecture.md#database)

- [ ] Add migrations for `bookings`, `staff`, RLS, and the shared database function.
- [ ] Verify concurrent writes, consecutive tokens, source values, and reset at midnight in `Asia/Kolkata`.

**Checkpoint.** Submit simultaneous bookings from both sources with made-up data. Each receives a unique token, and the first booking for a new local date receives `1`. Verification is pending.

## Chapter 04 — Booking API

Status: Pending · [API design](Architecture.md#proposed-api)

- [ ] Add shared backend validation and booking creation against the database function.
- [ ] Test required fields and database failures. Verify that a token is returned only after a successful write and that the booking functions are private until their access controls are ready.

**Checkpoint.** Run the booking API checks. Complete details save once per successful submission, invalid details fail validation, and failed writes return no token. Verification is pending.

## Chapter 05 — Staff login

Status: Pending · [Staff access rules](Architecture.md#security-and-free-tier-boundaries)

- [ ] Configure Supabase Google sign-in and verify staff authorization in FastAPI.
- [ ] Test staff endpoints with an allowlisted email, an unlisted email, and a removed email with an existing session.

**Checkpoint.** Try the dashboard access check with an approved and an unapproved Google account. The API grants access only to the approved account. Verification is pending.

## Chapter 06 — Staff dashboard

Status: Pending · [Dashboard API](Architecture.md#proposed-api)

- [ ] Show today's queue and let staff create bookings using the required fields.
- [ ] Verify unauthorized access, invalid fields, and the refresh after a successful save.

**Checkpoint.** Sign in as approved staff and add a made-up booking. It appears in today's list with its assigned token. Verification is pending.

## Chapter 07 — Gemini agent and text input

Status: Pending · [Visitor booking flow](Architecture.md#visitor-booking-flow)

- [ ] Implement the warning, backend demo-code check, expiring session, and rate limits for code attempts, turns, and booking creation.
- [ ] Implement text turns, Gemini extraction, backend validation, missing-field prompts, corrections, and explicit confirmation before saving.
- [ ] Verify that invalid codes, unconfirmed drafts, and over-limit requests cannot create bookings.

**Checkpoint.** Enter a demo code and submit a partial made-up address. The agent asks for the missing detail, and the token appears only after confirmation and a successful save. Verification is pending.

## Chapter 08 — Browser mic and speech

Status: Pending · [Browser and fallback behavior](Architecture.md#visitor-booking-flow)

- [ ] Add user-initiated speech recognition and synthesis with Hindi and English selection.
- [ ] Verify the warning appears before mic startup and the text fallback works if recognition is unsupported, denied, or fails.

**Checkpoint.** Use the mic on a supported browser and complete a made-up booking. Disable mic permission and repeat with text. Both paths request confirmation and show the saved token. Verification is pending.

## Chapter 09 — End-to-end testing

Status: Pending · [Security and data boundaries](Architecture.md#security-and-free-tier-boundaries)

- [ ] Test both booking paths together, including concurrent submissions, date rollover, unauthorized access, rate limits, and booking failures.
- [ ] Verify that transcripts, audio, and secrets stay out of app storage and logs. Record the tested browsers, languages, and any remaining gaps.

**Checkpoint.** Alternate made-up voice and staff bookings and inspect today's dashboard. Both sources share one sequence and all tested access restrictions hold. Verification is pending.

## Chapter 10 — Free-tier demo deployment

Status: Pending · [Deployment boundaries](Architecture.md#security-and-free-tier-boundaries)

- [ ] Verify the proposed hosting is free for the demo and get approval for the deployment plan.
- [ ] Configure HTTPS, secrets, OAuth redirects, and API access. Verify rate limits and session behavior on the hosted setup.
- [ ] Smoke-test staff login, browser voice, text fallback, and the shared queue using made-up data.

**Checkpoint.** Open the hosted demo, review the warning, and create a booking with a demo code. Sign in as approved staff and confirm the booking appears in today's queue. Verification is pending.

## Open decisions

- Booking data retention period is deferred.
- Confirm free hosting, a free-tier Gemini model, and supported browsers during their build chapters.

## Later milestones

- Evaluate phone calls and external speech providers when the web demo is complete and the owner revisits scope.

## Session notes

- 2026-12-23 — The owner approved the web-only demo, transcript extraction, demo-code gate, endpoint rate limiting, text fallback, and versioned instruction files. Created the project instructions and architecture. Application verification is pending.
