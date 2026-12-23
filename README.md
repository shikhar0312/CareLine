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

From `Backend/`, run `uv run --locked python -m unittest discover -s tests -v`. The checks use a simulated Supabase Data API and cover validation, saved tokens, write failures, and the absence of public booking routes while access controls are under development.
