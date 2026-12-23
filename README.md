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
