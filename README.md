# CareLine

CareLine is a hospital token booking demo in English and Hindi. Visitors can book a token for today without creating an account. All bookings share one daily queue based on India Standard Time (`Asia/Kolkata`).

**Demo only. Use fictional names and addresses.**

## Features

- **Online booking** lets visitors enter and review their details before confirming and printing a token receipt.
- **Voice booking** accepts microphone input or typed replies in English or Hindi. Gemini extracts the booking details, and visitors can review and correct them before confirming.
- **Staff dashboard** lets approved staff sign in with Google, search the day's queue by name or token, and add bookings.

## Tech stack

React and Vite power the frontend. FastAPI handles booking and access checks, Supabase provides Postgres and Google sign-in, and Gemini extracts booking details from voice transcripts or typed replies. Speech recognition and playback use browser capabilities.

## Screenshots

### Home

![CareLine home page with online and voice booking options and today's queue date](docs/screenshots/home.png)

### Book online

![Online booking form with fields for a full name, house or street, area or village, and city](docs/screenshots/book-online.png)

### Book by voice

![Voice booking page with a processing disclosure, microphone button, and typed reply box](docs/screenshots/book-by-voice.png)

## Run locally

Use Node.js 22.12 or newer with npm for the frontend and Python 3.11 or newer with uv for the backend. Run the frontend and backend in separate terminals from the repository root. [Vite requirements](https://vite.dev/guide/#scaffolding-your-first-vite-project) · [uv installation](https://docs.astral.sh/uv/getting-started/installation/)

### Frontend

```sh
cd Frontend
npm ci
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open [the CareLine page](http://127.0.0.1:5173/) and check that the “Book online” and “Book by voice” options appear. Run `npm run build` from `Frontend/` to check the production bundle.

### Backend

```sh
cd Backend
uv run --locked --env-file ../.env uvicorn main:app --host 127.0.0.1 --port 8000 --workers 1 --no-proxy-headers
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

Apply the three files under [supabase/migrations](supabase/migrations) in timestamp order as a database administrator using your Supabase migration workflow. If the first two are already applied, apply only the [portal migration](supabase/migrations/20261226000000_public_booking_portal.sql). It adds the online source, duplicate-submit protection, and the timestamp returned to staff.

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

From `Backend/`, run `uv run --locked python -m unittest discover -s tests -v`. The checks cover anonymous booking, validation, receipts, write failures, rate limits, and staff access. To include the concurrent database test, set `CARELINE_TEST_DATABASE` to a fresh disposable database with the migrations already applied and an empty queue. The database test requires `psql` on your PATH and writes fictional test bookings.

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

5. Start the [frontend](#frontend) and [backend](#backend). Open [staff sign-in](http://127.0.0.1:5173/staff) and confirm the approved account opens the **Staff dashboard**. Remove its allowlist row and select **Check access again** in the same browser session. Expect the denial message, then restore the approved row. Sign out and try the unlisted account. It should receive the same denial message.

Run `uv run --locked python -m unittest discover -s tests -v` from `Backend/` for the simulated staff authorization checks.


### Staff dashboard

Apply the [database migrations](#booking-database) and start both apps with the [staff sign-in settings](#staff-sign-in).

1. Sign in with an approved Google account at [the staff dashboard](http://127.0.0.1:5173/staff). Confirm the queue shows the current date in Kolkata.
2. Enter a made-up name, house or street, area or village, and city. Select **Save booking**. The page displays the assigned token and refreshes the queue. Confirm the new row appears under that token.
3. Remove the test account from the staff allowlist and select **Refresh queue** in the same session. The dashboard should disappear and show the denial message. Restore the test account when finished.

### Patient online booking

Set `API_ALLOWED_ORIGINS=http://127.0.0.1:5173` in the root `.env` with the backend Supabase credentials. Put `VITE_API_BASE_URL=http://127.0.0.1:8000` in `Frontend/.env.local`. Start both apps, open [Book online](http://127.0.0.1:5173/book-online), and enter a made-up name and address. Review, confirm and check that the receipt shows the token, name and date. Select **Print confirmation** to print the receipt. Online booking can run without Google OAuth or a Gemini key.

### Patient voice and typed replies

1. Use the same setup as online booking and add `GEMINI_API_KEY` from a Gemini free-tier project to the root `.env`. The backend defaults to `gemini-3.5-flash-lite`. Use `GEMINI_MODEL` to configure a free-tier model with structured output if needed.
2. Open [Book by voice](http://127.0.0.1:5173/book-by-voice) on localhost or HTTPS and choose English or हिन्दी. Read the demo notice and the processing disclosure. Select **Use microphone** or type a fictional name and address into the reply box.
3. Send the reply, add any missing fields, correct the review if needed, then select **Confirm and book**. The page displays the saved token and speaks it when browser synthesis is available. Approved staff can see the entry and its source in the day's queue.

The demo uses one FastAPI worker for in-memory rate limits and 15-minute voice drafts. Restarting the worker ends open drafts. Speech recognition and synthesis support vary by browser. Typed replies stay available when recognition is unavailable or permission is denied.
