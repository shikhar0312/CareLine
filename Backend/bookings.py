"""Shared booking operations for backend handlers."""

import json
from datetime import date
from enum import StrEnum
from http.client import HTTPException, HTTPSConnection
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, ValidationError

from supabase_config import load_supabase_credentials

BookingText = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=200, pattern=r"^[^\x00]+$"),
]


class BookingDetails(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid", frozen=True, hide_input_in_errors=True)

    patient_name: BookingText
    house_or_street: BookingText
    area_or_village: BookingText
    city: BookingText


class BookingSource(StrEnum):
    ONLINE = "online"
    VOICE = "voice"
    DASHBOARD = "dashboard"


class SavedBooking(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")

    booking_date: date
    token: Annotated[int, Field(gt=0)]


class BookingWriteError(Exception):
    """A booking write could not be confirmed."""

    def __init__(self) -> None:
        super().__init__("Could not confirm the booking write.")


class BookingConflictError(BookingWriteError):
    """The request ID was already used with different booking details."""


def create_booking(
    details: BookingDetails, source: BookingSource, request_id: str | None = None
) -> SavedBooking:
    """Write once through the database allocator and return its date and token."""
    try:
        project_host, secret_key = load_supabase_credentials()
    except ValueError:
        raise BookingWriteError() from None

    payload = {
        "p_patient_name": details.patient_name,
        "p_house_or_street": details.house_or_street,
        "p_area_or_village": details.area_or_village,
        "p_city": details.city,
        "p_source": source.value,
    }
    if request_id is not None:
        payload["p_request_id"] = request_id
    headers = {
        "apikey": secret_key,
        "Content-Type": "application/json",
        "Accept": "application/vnd.pgrst.object+json",
    }

    connection = HTTPSConnection(project_host, timeout=10)
    try:
        connection.request(
            "POST",
            "/rest/v1/rpc/create_booking?select=booking_date,token",
            body=json.dumps(payload),
            headers=headers,
        )
        with connection.getresponse() as response:
            if request_id is not None and response.status == 409:
                raise BookingConflictError()
            if response.status != 200:
                raise BookingWriteError()
            return SavedBooking.model_validate_json(response.read())
    except (OSError, HTTPException, ValidationError):
        raise BookingWriteError() from None
    finally:
        connection.close()
