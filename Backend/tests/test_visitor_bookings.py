import asyncio
import json
import threading
import unittest
from datetime import date
from unittest.mock import patch

from bookings import BookingSource, BookingWriteError, SavedBooking
from gemini_booking import DEFAULT_MODEL, GeminiBookingError, extract_fields
from main import app
from test_staff_bookings import request
from visitor_bookings import DemoState

DETAILS = {
    "patient_name": "Demo Person",
    "house_or_street": "12 Sample Road",
    "area_or_village": "Example Village",
    "city": "Demo City",
}
SAVED = SavedBooking(booking_date=date(2026, 12, 26), token=7)


class VisitorBookingTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.enterContext(patch.object(app.state, "demo", DemoState()))
        self.enterContext(patch.dict("os.environ", {"DEMO_ACCESS_CODE": "fictional-demo"}))
        self.extract = self.enterContext(patch("visitor_bookings.extract_fields", return_value=DETAILS))
        self.write = self.enterContext(patch("visitor_bookings.create_booking", return_value=SAVED))

    async def start(self, code="fictional-demo", **kwargs):
        return await request("POST", "/demo/session", {"code": code}, authenticated=False, **kwargs)

    async def turn(self, token, reply="made-up booking details", language="en", **kwargs):
        return await request("POST", "/voice/turn", {"reply": reply, "language": language}, token=token, **kwargs)

    async def confirm(self, token, review_id, confirmed=True, **kwargs):
        data = {"review_id": review_id, "confirmed": confirmed}
        return await request("POST", "/voice/bookings", data, token=token, **kwargs)

    async def session_token(self):
        status, headers, body = await self.start()
        self.assertEqual(status, 201)
        self.assertEqual(headers[b"cache-control"], b"no-store")
        self.assertEqual(body["expires_in"], 900)
        return body["token"]

    async def test_code_rejection_and_rate_limit(self):
        for _ in range(5):
            status, _, body = await self.start("incorrect")
            self.assertEqual(status, 403)
            self.assertNotIn("token", body)
        self.assertEqual((await self.start())[0], 429)
        self.assertEqual((await self.start(client_ip="127.0.0.2"))[0], 201)
        self.extract.assert_not_called()
        self.write.assert_not_called()

    async def test_expired_and_unknown_sessions(self):
        token = await self.session_token()
        self.assertEqual((await self.turn("x" * 43))[0], 401)
        app.state.demo.sessions[token].expires_at = 0
        self.assertEqual((await self.turn(token))[0], 401)
        self.assertEqual((await self.confirm(token, "x" * 22))[0], 401)
        self.extract.assert_not_called()
        self.write.assert_not_called()

    async def test_partial_invalid_and_extra_model_fields(self):
        token = await self.session_token()
        self.extract.return_value = DETAILS | {"city": 23, "token": 99}
        status, _, turn = await self.turn(token, "काल्पनिक बुकिंग", "hi")
        self.assertEqual(status, 200)
        self.assertEqual(turn, {"status": "collecting", "prompt": "कृपया ये विवरण दें: शहर।"})
        self.assertEqual((await self.confirm(token, "x" * 22))[0], 409)
        self.write.assert_not_called()
        self.extract.return_value = {"city": "  Example City  ", "confirmed": True}
        status, headers, turn = await self.turn(token, "Example City")
        self.assertEqual(status, 200)
        self.assertEqual(headers[b"cache-control"], b"no-store")
        self.assertEqual(turn["details"], DETAILS | {"city": "Example City"})
        self.extract.assert_called_with("Example City", "en", {
            name: value for name, value in DETAILS.items() if name != "city"
        })

    async def test_correction_requires_current_explicit_confirmation(self):
        token = await self.session_token()
        old_review = (await self.turn(token))[2]["review_id"]
        self.extract.return_value = {"city": "Another Demo City"}
        new_review = (await self.turn(token, "Change my city to Another Demo City"))[2]["review_id"]
        self.assertNotEqual(old_review, new_review)
        self.assertEqual((await self.confirm(token, old_review))[0], 409)
        self.assertEqual((await self.confirm(token, new_review, False))[0], 409)
        self.write.assert_not_called()

        status, headers, body = await self.confirm(token, new_review)
        self.assertEqual(status, 201)
        self.assertEqual(headers[b"cache-control"], b"no-store")
        self.assertEqual(body, {"booking_date": "2026-12-26", "token": 7})
        details, source = self.write.call_args.args
        self.assertEqual(details.model_dump(), DETAILS | {"city": "Another Demo City"})
        self.assertIs(source, BookingSource.VOICE)
        self.assertEqual((await self.confirm(token, new_review))[0], 429)
        self.write.assert_called_once()

    async def test_failed_correction_invalidates_stale_review(self):
        token = await self.session_token()
        review = (await self.turn(token))[2]["review_id"]
        self.extract.side_effect = GeminiBookingError("sensitive upstream response")
        status, _, body = await self.turn(token)
        self.assertEqual(status, 503)
        self.assertNotIn("sensitive", str(body))
        self.assertEqual((await self.confirm(token, review))[0], 409)
        self.write.assert_not_called()

    async def test_rate_limits_apply_across_sessions_and_addresses(self):
        token = await self.session_token()
        other_token = await self.session_token()
        for _ in range(8):
            self.assertEqual((await self.turn(token))[0], 200)
        self.assertEqual((await self.turn(other_token))[0], 429)
        self.assertEqual((await self.turn(token, client_ip="127.0.0.2"))[0], 429)
        self.assertEqual(self.extract.call_count, 8)

        for _ in range(3):
            self.assertEqual((await self.confirm(token, "x" * 22))[0], 409)
        self.assertEqual((await self.confirm(other_token, "x" * 22))[0], 429)
        self.assertEqual((await self.confirm(token, "x" * 22, client_ip="127.0.0.2"))[0], 429)
        self.write.assert_not_called()

    async def test_oversized_request_is_rejected_before_extraction(self):
        token = await self.session_token()
        self.assertEqual((await self.turn(token, "x" * 9000))[0], 413)
        self.assertEqual((await self.turn(token, "x" * 1001))[0], 422)
        self.extract.assert_not_called()

    async def test_concurrent_confirmation_calls_writer_once(self):
        token = await self.session_token()
        review = (await self.turn(token))[2]["review_id"]
        started = asyncio.Event()
        release = threading.Event()
        loop = asyncio.get_running_loop()

        def delayed_save(*_args):
            loop.call_soon_threadsafe(started.set)
            if not release.wait(5):
                raise AssertionError("Test did not release the booking writer")
            return SAVED

        self.write.side_effect = delayed_save
        first = asyncio.create_task(self.confirm(token, review))
        try:
            await asyncio.wait_for(started.wait(), 5)
            self.assertEqual((await self.confirm(token, review))[0], 409)
        finally:
            release.set()
            result = await first
        self.assertEqual(result[0], 201)
        self.write.assert_called_once()

    async def test_uncertain_save_returns_no_token_and_consumes_draft(self):
        token = await self.session_token()
        review = (await self.turn(token))[2]["review_id"]
        self.write.side_effect = BookingWriteError()
        status, _, body = await self.confirm(token, review)
        self.assertEqual(status, 502)
        self.assertNotIn("token", body)
        self.assertEqual((await self.confirm(token, review))[0], 409)
        self.assertEqual((await self.turn(token))[0], 409)
        self.write.assert_called_once()


class GeminiBookingTests(unittest.TestCase):
    def test_uses_structured_response_and_keeps_key_out_of_url(self):
        with patch.dict("os.environ", {"GEMINI_API_KEY": "test-key"}, clear=True), patch(
            "gemini_booking.HTTPSConnection"
        ) as connect:
            connection = connect.return_value
            response = connection.getresponse.return_value.__enter__.return_value
            response.status = 200
            response.read.return_value = json.dumps({"candidates": [{
                "finishReason": "STOP",
                "content": {"parts": [{"thought": True, "text": "ignored"},
                                      {"text": json.dumps({"city": "Demo City"})}]},
            }]}).encode()
            self.assertEqual(extract_fields("Demo City", "en", {}), {"city": "Demo City"})
            connect.assert_called_once_with("generativelanguage.googleapis.com", timeout=12)
            args, kwargs = connection.request.call_args
            self.assertEqual(args, ("POST", f"/v1beta/models/{DEFAULT_MODEL}:generateContent"))
            self.assertEqual(kwargs["headers"]["x-goog-api-key"], "test-key")
            self.assertNotIn("test-key", kwargs["body"])
            wire = json.loads(kwargs["body"])
            self.assertEqual(wire["generationConfig"]["responseMimeType"], "application/json")
            self.assertEqual(set(wire["generationConfig"]["responseJsonSchema"]["required"]), set(DETAILS))
            self.assertNotIn("tools", wire)

            response.status = 429
            response.read.reset_mock()
            with self.assertRaises(GeminiBookingError):
                extract_fields("Demo City", "en", {})
            response.read.assert_not_called()
