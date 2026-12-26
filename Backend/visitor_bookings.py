"""Public booking, bounded voice drafts, and request limits."""

import asyncio
import re
import secrets
from dataclasses import dataclass, field
from time import monotonic
from typing import Annotated, Literal, TypeVar

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, StrictBool, StringConstraints, TypeAdapter, ValidationError
from starlette.concurrency import run_in_threadpool
from starlette.requests import ClientDisconnect

from bookings import (
    BookingConflictError,
    BookingDetails,
    BookingSource,
    BookingText,
    BookingWriteError,
    SavedBooking,
    create_booking,
)
from gemini_booking import FIELD_NAMES, GeminiBookingError, extract_fields

router = APIRouter()
SESSION_SECONDS = 900
RATE_WINDOW_SECONDS = 60
MAX_SESSIONS = 500
MAX_RATE_BUCKETS = 3000
MAX_BODY_BYTES = 8192
NO_STORE = {"Cache-Control": "no-store"}
booking_text = TypeAdapter(BookingText)

Language = Literal["en", "hi"]
ReviewId = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{22}$")]
Reply = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000, pattern=r"^[^\x00]+$")]

FIELD_LABELS = {
    "en": ("full name", "house or street", "area or village", "city"),
    "hi": ("पूरा नाम", "मकान या सड़क", "इलाका या गाँव", "शहर"),
}


class VisitorInput(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid", hide_input_in_errors=True)


class OnlineInput(VisitorInput):
    details: BookingDetails
    confirmed: StrictBool
    request_id: Annotated[str, StringConstraints(
        pattern=r"^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$"
    )]


class TurnInput(VisitorInput):
    reply: Reply
    language: Language


class ConfirmInput(VisitorInput):
    confirmed: StrictBool
    review_id: ReviewId


@dataclass
class DemoSession:
    expires_at: float
    fields: dict[str, str] = field(default_factory=dict)
    review_id: str | None = None
    busy: bool = False
    consumed: bool = False


@dataclass
class RateBucket:
    expires_at: float
    count: int = 0


class DemoState:
    def __init__(self) -> None:
        self.sessions: dict[str, DemoSession] = {}
        self.rate_buckets: dict[tuple[str, str, str], RateBucket] = {}

    def limit(
        self, action: str, ip: str, maximum: int, token: str | None = None,
        *, total: int | None = None,
    ) -> None:
        now = monotonic()
        expired = [key for key, bucket in self.rate_buckets.items() if bucket.expires_at <= now]
        for key in expired:
            del self.rate_buckets[key]

        limits = {(action, "ip", ip): maximum}
        if token is not None:
            limits[action, "session", token] = maximum
        if total is not None:
            limits[action, "total", ""] = total
        new_keys = [key for key in limits if key not in self.rate_buckets]
        if len(self.rate_buckets) + len(new_keys) > MAX_RATE_BUCKETS or any(
            self.rate_buckets[key].count >= limits[key] for key in limits if key in self.rate_buckets
        ):
            raise error(429, "Too many requests. Try again in a minute.")
        for key in new_keys:
            self.rate_buckets[key] = RateBucket(now + RATE_WINDOW_SECONDS)
        for key in limits:
            self.rate_buckets[key].count += 1


def demo_state(request: Request) -> DemoState:
    # All state changes happen on the server event loop, outside worker threads.
    return request.app.state.demo


def error(status: int, detail: str) -> HTTPException:
    return HTTPException(status, detail, headers=NO_STORE)


def client_ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"


InputModel = TypeVar("InputModel", bound=VisitorInput)


async def read_input(request: Request, model: type[InputModel]) -> InputModel:
    if request.headers.get("content-type", "").split(";", 1)[0].strip().lower() != "application/json":
        raise error(415, "Send a JSON request.")
    body = bytearray()
    try:
        async for chunk in request.stream():
            if len(body) + len(chunk) > MAX_BODY_BYTES:
                raise error(413, "The request is too large.")
            body.extend(chunk)
        return model.model_validate_json(body)
    except (ValidationError, ClientDisconnect):
        raise error(422, "The submitted fields are invalid.") from None


def require_session(request: Request) -> tuple[str, DemoSession]:
    scheme, _, token = request.headers.get("authorization", "").partition(" ")
    if scheme.lower() != "bearer" or not re.fullmatch(r"[A-Za-z0-9_-]{43}", token):
        raise error(401, "Start a voice booking first.")
    session = demo_state(request).sessions.get(token)
    if session is None or session.expires_at <= monotonic():
        raise error(401, "The voice session expired.")
    return token, session


def require_open(session: DemoSession) -> None:
    if session.expires_at <= monotonic():
        raise error(401, "The voice session expired.")
    if session.busy:
        raise error(409, "A request is already in progress.")
    if session.consumed:
        raise error(409, "This booking session has already submitted a save.")


def missing_prompt(language: Language, fields: dict[str, str]) -> str:
    missing = [
        label for name, label in zip(FIELD_NAMES, FIELD_LABELS[language], strict=True)
        if name not in fields
    ]
    if language == "hi":
        return f"कृपया ये विवरण दें: {', '.join(missing)}।"
    return f"Please provide the following: {', '.join(missing)}."


@router.post("/bookings", status_code=201)
async def online_booking(request: Request, response: Response) -> SavedBooking:
    demo_state(request).limit("booking", client_ip(request), 3, total=90)
    submission = await read_input(request, OnlineInput)
    if not submission.confirmed:
        raise error(422, "Review the booking details before confirming.")
    try:
        saved = await run_in_threadpool(
            create_booking, submission.details, BookingSource.ONLINE, submission.request_id
        )
    except BookingConflictError:
        raise error(409, "This request ID belongs to a different submission.") from None
    except BookingWriteError:
        raise error(502, "The save could not be confirmed. Retry the same submission.") from None
    response.headers.update(NO_STORE)
    return saved


@router.post("/voice/session", status_code=201)
async def start_session(request: Request, response: Response) -> dict:
    state = demo_state(request)
    state.limit("session", client_ip(request), 5)
    await read_input(request, VisitorInput)
    if len(state.sessions) >= MAX_SESSIONS:
        raise error(503, "Demo booking is busy. Try again later.")
    token = secrets.token_urlsafe(32)
    state.sessions[token] = DemoSession(monotonic() + SESSION_SECONDS)
    asyncio.get_running_loop().call_later(SESSION_SECONDS, state.sessions.pop, token, None)
    response.headers.update(NO_STORE)
    return {"token": token, "expires_in": SESSION_SECONDS}


@router.post("/voice/turn")
async def voice_turn(request: Request, response: Response) -> dict:
    token, session = require_session(request)
    demo_state(request).limit("turn", client_ip(request), 8, token, total=60)
    submission = await read_input(request, TurnInput)
    require_open(session)
    session.review_id = None
    session.busy = True
    previous_fields = session.fields.copy()
    try:
        result = await run_in_threadpool(
            extract_fields, submission.reply, submission.language, previous_fields
        )
    except GeminiBookingError:
        raise error(503, "Booking details could not be read. Try sending your reply again.") from None
    finally:
        session.busy = False
    if session.expires_at <= monotonic():
        raise error(401, "The voice session expired.")

    for name in FIELD_NAMES:
        if result.get(name) is None:
            continue
        try:
            session.fields[name] = booking_text.validate_python(result[name], strict=True)
        except ValidationError:
            session.fields.pop(name, None)

    response.headers.update(NO_STORE)
    if len(session.fields) < len(FIELD_NAMES):
        return {"status": "collecting", "prompt": missing_prompt(submission.language, session.fields)}
    if session.fields == previous_fields:
        prompt = (
            "कृपया बताएं कि कौन-सा विवरण बदलना है और नया विवरण लिखें।"
            if submission.language == "hi" else
            "Please name the detail you want to change and give its new value."
        )
        return {"status": "collecting", "prompt": prompt}

    details = BookingDetails.model_validate(session.fields)
    session.review_id = secrets.token_urlsafe(16)
    return {"status": "review", "review_id": session.review_id, "details": details}


@router.post("/voice/bookings", status_code=201)
async def confirm_booking(request: Request, response: Response) -> SavedBooking:
    token, session = require_session(request)
    demo_state(request).limit("booking", client_ip(request), 3, token, total=90)
    submission = await read_input(request, ConfirmInput)
    require_open(session)
    if not submission.confirmed or submission.review_id != session.review_id:
        raise error(409, "Review the current booking details before confirming.")
    details = BookingDetails.model_validate(session.fields)
    # Consume the draft before the first await. An uncertain write must never be retried.
    session.consumed = True
    session.review_id = None
    session.fields.clear()
    try:
        saved = await run_in_threadpool(create_booking, details, BookingSource.VOICE)
    except BookingWriteError:
        raise error(502, "The save could not be confirmed. Check with staff before trying again.") from None
    response.headers.update(NO_STORE)
    return saved
