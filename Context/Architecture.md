# CareLine architecture

CareLine is a free-tier, web-only hospital booking demo using made-up data. Visitors book for today using the mic or its text fallback. Staff use a Google-authenticated dashboard to view today's queue and add bookings. Both paths use one hospital-wide queue. Each date is determined by Postgres in `Asia/Kolkata`, and the first booking of each day gets token `1`.

## Components

| Component | Responsibility |
| --- | --- |
| React and Vite (`Frontend/`) | Demo warning and access-code entry, Hindi and English voice interface, text fallback, confirmation screen, token display, and staff dashboard. Browser speech recognition transcribes speech and browser speech synthesis reads prompts and the saved token. |
| FastAPI (`Backend/`) | Demo and staff access checks, request validation, rate limits, ephemeral booking drafts, server-side Gemini calls, and booking operations. |
| Gemini API free tier | Extracts name and address fields from the made-up transcript or typed reply, and asks for missing details in the selected language. Its output is untrusted input to FastAPI. |
| Supabase Free | Postgres stores bookings and the staff allowlist. Supabase Auth handles Google sign-in. The owner adds and removes staff emails manually in Supabase. |

## Visitor booking flow

1. Show **Demo only. Use a made-up name and address. Do not enter real patient information.** before enabling the mic or text entry. Explain that browser speech recognition may send audio to the browser vendor and that the transcript goes to Gemini for extraction.
2. Ask for the demo access code and send it to FastAPI over HTTPS in the hosted demo. FastAPI checks it against its environment value. After a valid code, start a short-lived demo session. Use the same access check for mic and text bookings.
3. Let the visitor select Hindi or English and start the mic. Offer typed replies when recognition is unavailable, permission is denied, or recognition fails. Both paths use the same booking conversation. Verify Hindi and English on supported browsers. Mixed-language recognition and installed speech voices vary by browser and device.
4. Send each recognized or typed reply to FastAPI. Gemini extracts the name, house or street, area or village, and city from the reply. FastAPI validates the structured result, ignores unexpected fields, and determines which details are missing or invalid. Gemini asks for those details in the selected language. Keep the draft only in short-lived memory and avoid logging request bodies or model payloads.
5. Show the complete name and address for review and speak them when synthesis is available. Require an explicit confirmation of the current draft. A correction returns the draft to review and requires fresh confirmation. FastAPI revalidates the complete draft before writing. Gemini cannot save a booking or issue a token.
6. FastAPI saves the confirmed booking and waits for Postgres to return the assigned token. Show the token on screen and speak it when synthesis is available. A save failure returns an error without a token. Prevent concurrent duplicate submissions of the same draft and avoid automatic retries when the save outcome is unknown.

## Database

| Table | Stored fields |
| --- | --- |
| `bookings` | Name, address with house or street, area or village, and city, booking date, token, source (`voice` or `dashboard`), and creation timestamp. Use booking date and token as the composite primary key. |
| `staff` | Unique normalized email for each approved Google identity. |

Use the same database function for both booking sources. In one transaction, derive the local date from the database clock, take a transaction-scoped lock for that date, assign the next token starting from `1`, and insert and return the booking. Booking date, token, creation time, and source come from trusted server or database logic. The primary key enforces uniqueness across concurrent writes. Keep audio, transcripts, phone numbers, and draft contents out of persistent storage. The booking retention period is deferred.

## Proposed API

| Endpoint | Access and behavior |
| --- | --- |
| `GET /health` | Basic service status with no credentials or booking details. |
| `POST /demo/session` | Check the access code and start an expiring demo session. Rate-limit attempts. |
| `POST /voice/turn` | Require a valid demo session. Rate-limit Gemini requests. Accept one transcript segment or typed reply and return the next prompt or validated draft for confirmation. |
| `POST /voice/bookings` | Require a valid demo session and explicit confirmation of its current complete draft. Rate-limit creation and return the saved token and booking date. |
| `GET /staff/bookings` | Require a valid Supabase session and current allowlist membership. Return today's bookings in token order. |
| `POST /staff/bookings` | Require the same staff checks and booking fields. Validate and create today's dashboard booking through the shared allocator. |

## Security and free-tier boundaries

- Enable Row Level Security on every project table. Restrict direct client access to booking and allowlist tables and to the token-allocation function. Expose booking operations through FastAPI. Apply schema, function, and policy changes through migrations.
- Verify the Supabase session and the verified Google email server-side. Check the `staff` table on every protected request so removing an email revokes dashboard access even if its session is still valid.
- Keep the Gemini API key, Supabase server credentials, and demo access code server-side. Only public URLs and the Supabase publishable key may go into Vite configuration. Keep the Google OAuth client secret in Supabase provider configuration.
- Bound request sizes and rate-limit demo code attempts, voice turns, and booking creation. Apply booking limits by demo session and client IP, using only trusted proxy information for the IP. Return `429` when a limit is reached. Verify short-lived limits and draft handling in the deployment topology before exposing the demo.
- Do not log the access code, auth tokens, audio, transcripts, names, or addresses. Limit the demo to made-up information because unpaid Gemini services prohibit sending personal, confidential, or sensitive data. A real-patient launch requires separate review of browser audio processing, provider terms, retention, and hosting.
- Keep Gemini and Supabase on their free tiers. If free access or quota is insufficient, report it to the owner before adding a paid service. Select and verify free hosting in the deployment chapter.

## Later options

LiveKit Agents, Plivo with SIP, and the Deepgram, Sarvam, and ElevenLabs speech providers are options for a later release. Compare coverage, quality, and cost if phone calls or external speech processing enter scope.

## References

- [Gemini API terms](https://ai.google.dev/gemini-api/terms)
- [Gemini API pricing](https://ai.google.dev/gemini-api/docs/pricing)
- [Supabase pricing](https://supabase.com/pricing)
- [Supabase Google sign-in](https://supabase.com/docs/guides/auth/social-login/auth-google)
- [Browser speech recognition](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition)
- [Browser speech synthesis](https://developer.mozilla.org/en-US/docs/Web/API/Window/speechSynthesis)
