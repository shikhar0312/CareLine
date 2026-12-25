"""Verify staff sessions against Supabase Auth and the current allowlist."""

import json
from http.client import HTTPException as HTTPClientError, HTTPSConnection
from typing import Annotated
from urllib.parse import urlencode

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, ConfigDict, TypeAdapter, ValidationError

from supabase_config import load_supabase_credentials

bearer = HTTPBearer(auto_error=False)
NO_STORE = {"Cache-Control": "no-store"}


class GoogleIdentityData(BaseModel):
    model_config = ConfigDict(strict=True)

    email: str | None = None
    email_verified: bool = False


class AuthIdentity(BaseModel):
    model_config = ConfigDict(strict=True)

    provider: str
    identity_data: GoogleIdentityData | None = None


class AuthUser(BaseModel):
    model_config = ConfigDict(strict=True)

    email: str | None = None
    identities: list[AuthIdentity] | None = None


class StaffRow(BaseModel):
    model_config = ConfigDict(strict=True)

    email: str


staff_rows = TypeAdapter(list[StaffRow])


def staff_error(status: int, detail: str) -> HTTPException:
    headers = NO_STORE | ({"WWW-Authenticate": "Bearer"} if status == 401 else {})
    return HTTPException(status_code=status, detail=detail, headers=headers)


def supabase_get(host: str, path: str, headers: dict[str, str]) -> tuple[int, bytes]:
    connection = HTTPSConnection(host, timeout=5)
    try:
        connection.request("GET", path, headers=headers)
        with connection.getresponse() as response:
            return response.status, response.read() if response.status == 200 else b""
    finally:
        connection.close()


def verified_google_email(user: AuthUser) -> str:
    email = (user.email or "").strip().lower()
    if email and any(
        identity.provider == "google"
        and identity.identity_data is not None
        and identity.identity_data.email_verified
        and (identity.identity_data.email or "").strip().lower() == email
        for identity in user.identities or []
    ):
        return email
    raise staff_error(403, "Staff access denied.")


def require_staff(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> None:
    if credentials is None:
        raise staff_error(401, "A valid staff session is required.")

    try:
        host, key = load_supabase_credentials()
        auth_status, body = supabase_get(
            host,
            "/auth/v1/user",
            {"apikey": key, "Authorization": f"Bearer {credentials.credentials}"},
        )
        if auth_status in {401, 403}:
            raise staff_error(401, "A valid staff session is required.")
        if auth_status != 200:
            raise staff_error(503, "Staff access is temporarily unavailable.")

        email = verified_google_email(AuthUser.model_validate_json(body))
        # Quote the PostgREST value before URL encoding so punctuation stays literal.
        query = urlencode({"select": "email", "email": f"eq.{json.dumps(email, ensure_ascii=False)}", "limit": "1"})
        staff_status, body = supabase_get(host, f"/rest/v1/staff?{query}", {"apikey": key})
        if staff_status != 200:
            raise staff_error(503, "Staff access is temporarily unavailable.")
        rows = staff_rows.validate_json(body)
    except (OSError, HTTPClientError, ValidationError, ValueError):
        raise staff_error(503, "Staff access is temporarily unavailable.") from None

    if not any(row.email == email for row in rows):
        raise staff_error(403, "Staff access denied.")
