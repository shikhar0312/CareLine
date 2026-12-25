# CareLine

CareLine is a hospital booking demo for made-up data. The local app shells run without service accounts or environment variables.

## Run locally

Use Node.js 22.12 or newer with npm for the frontend and Python 3.11 or newer with uv for the backend. Run the frontend and backend in separate terminals from the repository root. [Vite requirements](https://vite.dev/guide/#scaffolding-your-first-vite-project) · [uv installation](https://docs.astral.sh/uv/getting-started/installation/)

### Frontend

```sh
cd Frontend
npm ci
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open [the CareLine page](http://127.0.0.1:5173/) and check that the CareLine heading and hospital booking demo text appear. Run `npm run build` from `Frontend/` to check the production bundle.

### Backend

```sh
cd Backend
uv run --locked uvicorn main:app --host 127.0.0.1 --port 8000
```

From another terminal, run `curl --fail --silent --show-error http://127.0.0.1:8000/health`. Expect `{"status":"ok"}`.

### Supabase connection

Open your CareLine project in the [Supabase Dashboard](https://supabase.com/dashboard), or create it in a Free organization. Keep the Data API enabled. Get the Project URL from **Connect** and the backend secret key from **Settings → API Keys**. [Supabase API key guide](https://supabase.com/docs/guides/getting-started/api-keys)

In the repository root, use `.env.example` as a template for an ignored `.env` file. Set `SUPABASE_URL` to the hosted project URL and `SUPABASE_SECRET_KEY` to the `sb_secret_…` key from that same project. Keep the secret in the backend environment.

From `Backend/`, run the read-only connection check:

```sh
uv run --locked --env-file ../.env python check_supabase.py
```

Expect `Supabase Data API connection verified.` and exit status `0`. To exercise credential rejection without changing `.env`, override the key with a dummy value for one run:

```sh
SUPABASE_SECRET_KEY=sb_secret_invalid uv run --locked --env-file ../.env python check_supabase.py
```

Expect `Supabase rejected the credentials. Check the project URL and secret key.` and exit status `1`. The check displays neither credentials nor response bodies.

On macOS, if your Python installation lacks trusted CA certificates and `/etc/ssl/cert.pem` is available, run `export SSL_CERT_FILE=/etc/ssl/cert.pem` in the same terminal and retry both checks.

### Booking database

The [initial database migration](supabase/migrations/20261223000000_create_booking_queue.sql) creates the booking queue, staff allowlist, and shared token allocator. Apply it as a database administrator using your Supabase migration workflow.

After applying it to an empty development database, run this check as a database administrator. It uses made-up data and rolls back the two bookings.

```sql
begin;
set local role service_role;
select booking_date, token, source from public.create_booking(
    'Demo A', '1 Example Lane', 'Sample Ward', 'Test City', 'voice'
);
select booking_date, token, source from public.create_booking(
    'Demo B', '2 Example Lane', 'Sample Ward', 'Test City', 'dashboard'
);
rollback;
```

Expect today's date in `Asia/Kolkata` and tokens `1` and `2` in an empty queue.

### Backend booking checks

From `Backend/`, run `uv run --locked python -m unittest discover -s tests -v`. The checks use a simulated Supabase Data API and cover validation, saved tokens, write failures, protected staff booking routes, and denied access.

### Staff sign-in

1. Apply the [booking database migration](#booking-database) to the hosted CareLine project. In Supabase, add the approved Google test account's lowercase email to `public.staff`. Keep a second Google test account outside the allowlist.
2. In Google Cloud, set up the OAuth consent screen and create a Web application OAuth client. Use the Supabase callback URL shown in the Google provider settings as the authorized redirect URI. Add both accounts as Google test users if the consent screen is in testing mode.
3. In Supabase Auth, enable Google with that client ID and secret. Keep the provider's option to accept users without an email disabled. Use Google as the sign-in provider for this dedicated demo. Add `http://127.0.0.1:5173/staff` to the allowed redirect URLs. [Google provider setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) · [Redirect URL setup](https://supabase.com/docs/guides/auth/redirect-urls)
4. In the root `.env`, set `API_ALLOWED_ORIGINS=http://127.0.0.1:5173` and keep the Supabase backend credentials from the connection setup. Put the following public settings in `Frontend/.env.local`. Use the publishable key from the same Supabase project.

   ```dotenv
   VITE_API_BASE_URL=http://127.0.0.1:8000
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```

5. Run the frontend using the existing [local command](#frontend). From `Backend/`, run `uv run --locked --env-file ../.env uvicorn main:app --host 127.0.0.1 --port 8000`. Open [staff sign-in](http://127.0.0.1:5173/staff) and confirm the approved account receives **Staff access approved**. Remove its allowlist row and select **Check access again** in the same browser session. Expect the denial message, then restore the approved row. Sign out and try the unlisted account. It should receive the same denial message.

Run `uv run --locked python -m unittest discover -s tests -v` from `Backend/` for the simulated staff authorization checks.


### Staff dashboard

Apply the [staff queue migration](supabase/migrations/20261225000000_list_todays_bookings.sql) after the initial booking migration. Start both apps with the [staff sign-in settings](#staff-sign-in).

1. Sign in with an approved Google account at [the staff dashboard](http://127.0.0.1:5173/staff). Confirm the queue shows the current date in Kolkata.
2. Enter a made-up name, house or street, area or village, and city. Select **Save booking**. The page displays the assigned token and refreshes the queue. Confirm the new row appears under that token.
3. Remove the test account from the staff allowlist and select **Refresh queue** in the same session. The dashboard should disappear and show the denial message. Restore the test account when finished.

### Visitor text booking

1. Set `DEMO_ACCESS_CODE` and `GEMINI_API_KEY` in the ignored root `.env`. Use a key from a Gemini free-tier project. The backend defaults to `gemini-3.5-flash-lite`; set `GEMINI_MODEL` only if your free-tier project uses a different model with structured output. [Gemini API pricing](https://aistudio.google.com/docs/pricing#gemini-3.5-flash-lite)
2. Set `API_ALLOWED_ORIGINS=http://127.0.0.1:5173` in the backend environment and `VITE_API_BASE_URL=http://127.0.0.1:8000` in `Frontend/.env.local`. Keep the [Supabase credentials](#supabase-connection) configured on the backend.
3. Start the [frontend](#frontend) as usual. From `Backend/`, run:

   ```sh
   uv run --locked --env-file ../.env uvicorn main:app --host 127.0.0.1 --port 8000 --workers 1 --no-proxy-headers
   ```

4. Open the [CareLine home page](http://127.0.0.1:5173/). Select English or हिन्दी, enter the demo code, then enter a made-up name, house or street, and area or village. The form should ask for the city. Add a fictional city, review the name and full address, and select **Confirm and book**. The page displays the saved token and booking date. Approved staff can see the same entry in today's queue.

The local demo uses one FastAPI worker for its in-memory rate limits and 15-minute booking sessions. Restarting the worker ends active sessions. Run the [backend booking checks](#backend-booking-checks) for simulated Gemini and database responses, including failed saves and concurrent submissions.

### Visitor microphone and speech

Use the same [visitor booking setup](#visitor-text-booking). Open the app on localhost or HTTPS and choose English or हिन्दी before entering the demo code.

1. Read the demo warning and audio disclosure, then enter the code. Select **Use microphone**, grant permission, and say a made-up name and address. Check or edit the recognized text before selecting **Send reply**.
2. Continue with the mic or type the missing details. With browser speech synthesis available, the app reads the prompts and review aloud. Confirm the name and full address with **Confirm and book**. The app displays and reads the token after the save succeeds.
3. Repeat in the other language. Block microphone permission in the browser and check that you can still complete the same flow by typing.

Recognition support and playback voices depend on the browser and device. The page shows the prompts, review, and saved token even when playback is unavailable. [Browser speech recognition](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition) · [Browser speech synthesis](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis)
