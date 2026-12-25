import os

from fastapi import Depends, FastAPI, Response
from fastapi.middleware.cors import CORSMiddleware

from staff_auth import NO_STORE, require_staff

app = FastAPI(title="CareLine API")

allowed_origins = [
    origin.strip()
    for origin in os.environ.get("API_ALLOWED_ORIGINS", "").split(",")
    if origin.strip() and "*" not in origin
]
if allowed_origins:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=allowed_origins,
        allow_methods=["GET"],
        allow_headers=["Authorization"],
    )


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/staff/access", dependencies=[Depends(require_staff)])
async def staff_access(response: Response) -> dict[str, str]:
    response.headers.update(NO_STORE)
    return {"status": "ok"}
