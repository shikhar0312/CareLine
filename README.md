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
