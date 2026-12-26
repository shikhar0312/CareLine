"""Staff-only booking queue and creation endpoints."""

from datetime import date, datetime
from http.client import HTTPException as HTTPClientError
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Response
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from bookings import (
    BookingDetails,
    BookingSource,
    BookingWriteError,
    SavedBooking,
    create_booking,
)
from staff_auth import NO_STORE, require_staff, staff_error, supabase_get
from supabase_config import load_supabase_credentials


class QueueBooking(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")

    token: Annotated[int, Field(gt=0)]
    patient_name: str
    house_or_street: str
    area_or_village: str
    city: str
    source: Literal["online", "voice", "dashboard"]
    created_at: datetime


class BookingQueue(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")

    booking_date: date
    bookings: list[QueueBooking]


router = APIRouter(dependencies=[Depends(require_staff)])


@router.get("/staff/dashboard")
@router.get("/staff/bookings")
def list_bookings(response: Response) -> BookingQueue:
    response.headers.update(NO_STORE)
    try:
        host, secret_key = load_supabase_credentials()
        status, body = supabase_get(
            host, "/rest/v1/rpc/list_todays_bookings", {"apikey": secret_key}
        )
        if status != 200:
            raise staff_error(503, "The booking queue is temporarily unavailable.")
        return BookingQueue.model_validate_json(body)
    except (OSError, HTTPClientError, ValidationError, ValueError):
        raise staff_error(503, "The booking queue is temporarily unavailable.") from None


@router.post("/staff/bookings", status_code=201)
def add_booking(details: BookingDetails, response: Response) -> SavedBooking:
    response.headers.update(NO_STORE)
    try:
        return create_booking(details, BookingSource.DASHBOARD)
    except BookingWriteError:
        raise staff_error(502, "Could not confirm the save. Check the queue before trying again.") from None
