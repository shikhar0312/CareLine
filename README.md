# CareLine Assistant

CareLine is a browser-first hospital receptionist project. The first milestone provides the web entry point and a dedicated call page. The scheduling backend supports guest appointments. The call page connects to Gemini Live through the Node.js server.

## Run locally

Use Node.js 24 with npm.

```sh
npm ci
npm run dev
```

Open [CareLine locally](http://localhost:3000). Select **Call CareLine** to open the call page.

## Verify

```sh
npm run typecheck
npm run build
```

## Scheduling backend

Apply the SQL files in supabase/migrations in order to a Supabase demo database, then load supabase/seed.sql. The fictional calendar has ten appointments on December 14 and 15, 2026, in Asia/Kolkata. Update the fixture dates for a later demo. The server operations in lib/server/scheduling.ts use the Supabase REST API. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the server environment.

Run `python3 scripts/check-scheduling.py` with psql configured for the demo database through standard PostgreSQL environment variables. For a local Docker database, set CARELINE_DB_CONTAINER to its container name. The check creates one temporary appointment time and removes its own test records.

## Browser voice booking

Use Node.js 24. Set GEMINI_API_KEY, SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local before starting the server. GEMINI_LIVE_MODEL optionally overrides the default gemini-4-live model. Both npm run dev and npm start run the WebSocket relay. For deployment, use a persistent Node process behind HTTPS with WebSocket upgrades enabled on /api/voice. HOSTNAME_BIND controls the listening interface and defaults to loopback.

Open /call, start a call, allow microphone access and ask for a demo specialty. Choose a time and confirm after CareLine reads it back. Match the displayed reference to careline.bookings in Supabase. Run `node scripts/check-voice-booking.mjs` for the simulated confirmation and conflict checks.
