import asyncio
import json
import unittest
from datetime import date
from unittest.mock import patch

from bookings import BookingSource, BookingWriteError, SavedBooking
from main import app
from test_bookings import DETAILS, ENVIRONMENT
from test_staff_auth import EMAIL, GOOGLE_IDENTITY, auth_user


async def request(
    method, path="/staff/bookings", body=None, authenticated=True, *, token="demo-session", client_ip="127.0.0.1"
):
    messages = []
    headers = [(b"content-type", b"application/json")]
    if authenticated:
        headers.append((b"authorization", f"Bearer {token}".encode()))

    async def receive():
        return {"type": "http.request", "body": json.dumps(body).encode()}

    async def send(message):
        messages.append(message)

    await app(
        {
            "type": "http",
            "method": method,
            "path": path,
            "headers": headers,
            "query_string": b"",
            "client": (client_ip, 12345),
        },
        receive,
        send,
    )
    return messages[0]["status"], dict(messages[0]["headers"]), json.loads(messages[1]["body"])


class StaffBookingTests(unittest.TestCase):
    def setUp(self):
        self.enterContext(patch.dict("os.environ", ENVIRONMENT, clear=True))
        self.auth = self.enterContext(patch("staff_auth.supabase_get"))
        self.read = self.enterContext(patch("staff_bookings.supabase_get"))
        self.create = self.enterContext(patch("staff_bookings.create_booking"))

    def allow_staff(self, allowed=True):
        self.auth.side_effect = [
            (200, auth_user(GOOGLE_IDENTITY)),
            (200, json.dumps([{"email": EMAIL}] if allowed else []).encode()),
        ]

    def test_missing_and_revoked_sessions_cannot_read_or_write(self):
        for method in ("GET", "POST"):
            with self.subTest(method=method):
                status, headers, _ = asyncio.run(request(method, body=DETAILS, authenticated=False))
                self.assertEqual(status, 401)
                self.assertEqual(headers[b"cache-control"], b"no-store")
                self.auth.assert_not_called()

        self.read.return_value = (200, b'{"booking_date":"2026-12-25","bookings":[]}')
        for method in ("GET", "POST"):
            with self.subTest(method=method):
                self.allow_staff()
                self.assertEqual(asyncio.run(request("GET"))[0], 200)
                self.read.reset_mock()

                self.allow_staff(allowed=False)
                self.assertEqual(asyncio.run(request(method, body=DETAILS))[0], 403)
                self.read.assert_not_called()
                self.create.assert_not_called()

    def test_dashboard_rejects_missing_credentials_and_unlisted_staff(self):
        path = "/staff/dashboard"
        self.assertEqual(asyncio.run(request("GET", path, authenticated=False))[0], 401)
        self.allow_staff(allowed=False)
        self.assertEqual(asyncio.run(request("GET", path))[0], 403)
        self.read.assert_not_called()

    def test_list_returns_the_database_queue_and_date(self):
        self.allow_staff()
        row = DETAILS | {"token": 1, "source": "online", "created_at": "2026-12-25T04:00:00Z"}
        queue = {"booking_date": "2026-12-25", "bookings": [row]}
        self.read.return_value = (200, json.dumps(queue).encode())

        status, headers, body = asyncio.run(request("GET"))

        self.assertEqual(status, 200)
        self.assertEqual(headers[b"cache-control"], b"no-store")
        self.assertEqual(body, queue)
        self.read.assert_called_once_with(
            "example.supabase.co",
            "/rest/v1/rpc/list_todays_bookings",
            {"apikey": ENVIRONMENT["SUPABASE_SECRET_KEY"]},
        )

    def test_list_hides_upstream_errors(self):
        for upstream in ((401, b"sensitive"), (200, b"invalid response")):
            self.allow_staff()
            self.read.return_value = upstream
            status, headers, body = asyncio.run(request("GET"))
            self.assertEqual(status, 503)
            self.assertEqual(headers[b"cache-control"], b"no-store")
            self.assertEqual(body, {"detail": "The booking queue is temporarily unavailable."})

    def test_create_uses_shared_allocator_and_returns_its_receipt(self):
        self.allow_staff()
        self.create.return_value = SavedBooking(booking_date=date(2026, 12, 25), token=2)

        status, headers, body = asyncio.run(request("POST", body=DETAILS))

        self.assertEqual(status, 201)
        self.assertEqual(headers[b"cache-control"], b"no-store")
        self.assertEqual(body, {"booking_date": "2026-12-25", "token": 2})
        self.create.assert_called_once()
        details, source = self.create.call_args.args
        self.assertEqual(details.patient_name, DETAILS["patient_name"].strip())
        self.assertIs(source, BookingSource.DASHBOARD)

    def test_invalid_fields_are_not_echoed_and_no_booking_is_created(self):
        for invalid in ({"unexpected": "made-up private value"}, {"city": " "}, {"source": "voice"}):
            self.allow_staff()
            status, headers, body = asyncio.run(request("POST", body=DETAILS | invalid))
            self.assertEqual(status, 422)
            self.assertEqual(headers[b"cache-control"], b"no-store")
            self.assertEqual(body, {"detail": "The submitted fields are invalid."})
        self.create.assert_not_called()

    def test_write_failure_returns_no_token_and_is_not_retried(self):
        self.allow_staff()
        self.create.side_effect = BookingWriteError()

        status, headers, body = asyncio.run(request("POST", body=DETAILS))

        self.assertEqual(status, 502)
        self.assertEqual(headers[b"cache-control"], b"no-store")
        self.assertEqual(body, {"detail": "Could not confirm the save. Check the queue before trying again."})
        self.create.assert_called_once()

    def test_staff_session_cannot_create_visitor_booking(self):
        self.assertEqual(asyncio.run(request("POST", "/voice/bookings", DETAILS))[0], 401)
