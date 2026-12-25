import os

from fastapi import Depends, FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware

from fastapi.responses import JSONResponse

from staff_auth import NO_STORE, require_staff
from staff_bookings import router as staff_bookings_router
from visitor_bookings import DemoState, router as visitor_bookings_router

app = FastAPI(title="CareLine API")
app.state.demo = DemoState()
app.include_router(staff_bookings_router)
app.include_router(visitor_bookings_router)

allowed_origins = [
    origin.strip()
    for origin in os.environ.get("API_ALLOWED_ORIGINS", "").split(",")
    if origin.strip() and "*" not in origin
]
if allowed_origins:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=allowed_origins,
        allow_methods=["GET", "POST"],
        allow_headers=["Authorization", "Content-Type"],
    )


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/staff/access", dependencies=[Depends(require_staff)])
async def staff_access(response: Response) -> dict[str, str]:
    response.headers.update(NO_STORE)
    return {"status": "ok"}


@app.exception_handler(RequestValidationError)
async def invalid_request(_request: Request, _error: RequestValidationError) -> JSONResponse:
    return JSONResponse(
        status_code=422,
        content={"detail": "The submitted fields are invalid."},
        headers=NO_STORE,
    )
