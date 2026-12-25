import json
import unittest
from datetime import date
from http.client import IncompleteRead
from unittest.mock import patch

from pydantic import ValidationError

from bookings import BookingDetails, BookingSource, BookingWriteError, create_booking
from main import app


DETAILS = {
    "patient_name": "  डेमो नाम  ",
    "house_or_street": "1 Example Lane",
    "area_or_village": "Sample Ward",
    "city": "Test City",
}
ENVIRONMENT = {
    "SUPABASE_URL": "https://example.supabase.co/",
    "SUPABASE_SECRET_KEY": "sb_secret_test_only",
}
SAVED_RESPONSE = b'{"booking_date":"2026-12-23","token":7}'


class BookingDetailsTests(unittest.TestCase):
    def test_each_field_is_required_and_must_be_valid_text(self):
        for field in DETAILS:
            with self.subTest(field=field, error="missing"), self.assertRaises(ValidationError):
                BookingDetails(**{key: value for key, value in DETAILS.items() if key != field})
            for value in (None, 42, " \t\n", "x" * 201, "x\x00y"):
                with self.subTest(field=field, value=value), self.assertRaises(ValidationError):
                    BookingDetails(**(DETAILS | {field: value}))

    def test_source_and_token_cannot_be_supplied_as_booking_details(self):
        for field in ("source", "token", "booking_date"):
            with self.subTest(field=field), self.assertRaises(ValidationError):
                BookingDetails(**DETAILS, **{field: "unexpected"})


class BookingWriteTests(unittest.TestCase):
    def setUp(self):
        self.details = BookingDetails(**DETAILS)
        self.enterContext(patch.dict("os.environ", ENVIRONMENT, clear=True))
        self.connect = self.enterContext(patch("bookings.HTTPSConnection"))
        self.connection = self.connect.return_value
        self.response = self.connection.getresponse.return_value.__enter__.return_value
        self.response.status = 200
        self.response.read.return_value = SAVED_RESPONSE

    def test_receipt_comes_from_the_shared_allocator_for_both_sources(self):
        for source in BookingSource:
            with self.subTest(source=source):
                self.connection.reset_mock()
                saved = create_booking(self.details, source)

                self.assertEqual(saved.model_dump(), {"booking_date": date(2026, 12, 23), "token": 7})
                self.connect.assert_called_with("example.supabase.co", timeout=10)
                self.connection.request.assert_called_once()
                request = self.connection.request.call_args
                self.assertEqual(request.args, ("POST", "/rest/v1/rpc/create_booking?select=booking_date,token"))
                self.assertEqual(request.kwargs["headers"], {
                    "apikey": ENVIRONMENT["SUPABASE_SECRET_KEY"],
                    "Content-Type": "application/json",
                    "Accept": "application/vnd.pgrst.object+json",
                })
                self.assertEqual(json.loads(request.kwargs["body"]), {
                    "p_patient_name": "डेमो नाम",
                    "p_house_or_street": DETAILS["house_or_street"],
                    "p_area_or_village": DETAILS["area_or_village"],
                    "p_city": DETAILS["city"],
                    "p_source": source.value,
                })
                self.connection.close.assert_called_once()

    def test_missing_credentials_or_invalid_project_do_not_connect(self):
        for environment in ({}, ENVIRONMENT | {"SUPABASE_URL": "https://other.example"}):
            with self.subTest(environment=environment), patch.dict("os.environ", environment, clear=True):
                with self.assertRaises(BookingWriteError):
                    create_booking(self.details, BookingSource.VOICE)
                self.connect.assert_not_called()

    def test_http_errors_do_not_read_the_body_or_retry(self):
        for status in (204, 302, 403, 404, 500):
            with self.subTest(status=status):
                self.connection.reset_mock()
                self.response.status = status
                self.assert_write_failure()
                self.response.read.assert_not_called()

    def test_bad_receipts_do_not_return_a_token(self):
        for body in (
            b"not JSON",
            b"[]",
            b'{"token":7}',
            b'{"booking_date":"yesterday","token":7}',
            b'{"booking_date":"2026-12-23","token":0}',
            b'{"booking_date":"2026-12-23","token":"7"}',
        ):
            with self.subTest(body=body):
                self.connection.reset_mock()
                self.response.read.return_value = body
                self.assert_write_failure()

    def test_timeout_or_truncated_response_does_not_retry(self):
        self.connection.getresponse.side_effect = TimeoutError("backend response timed out")
        self.assert_write_failure()
        self.connection.reset_mock(side_effect=True)
        self.response.read.side_effect = IncompleteRead(SAVED_RESPONSE, 2)
        self.assert_write_failure()

    def assert_write_failure(self):
        with self.assertRaisesRegex(BookingWriteError, r"^Could not confirm the booking write\.$"):
            create_booking(self.details, BookingSource.VOICE)
        self.connection.request.assert_called_once()
        self.connection.close.assert_called_once()


class BookingRouteTests(unittest.TestCase):
    def test_no_public_booking_routes(self):
        self.assertEqual(
            {route.path for route in app.routes},
            {"/health", "/staff/access", "/openapi.json", "/docs", "/docs/oauth2-redirect", "/redoc"},
        )
