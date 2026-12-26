import asyncio
import json
import os
import subprocess
import unittest
from pathlib import Path
from uuid import uuid4
from unittest.mock import patch

from bookings import BookingConflictError, BookingSource, BookingWriteError
from main import app
from test_staff_bookings import request
from test_visitor_bookings import DETAILS, SAVED
from visitor_bookings import DemoState


class OnlineBookingTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.enterContext(patch.object(app.state, "demo", DemoState()))
        self.write = self.enterContext(patch("visitor_bookings.create_booking", return_value=SAVED))
        self.extract = self.enterContext(patch("visitor_bookings.extract_fields"))
        self.submission = {"details": DETAILS, "confirmed": True, "request_id": str(uuid4())}

    async def book(self, data=None):
        return await request("POST", "/bookings", self.submission if data is None else data, False)

    async def test_books_without_login_and_returns_only_own_token_and_date(self):
        status, headers, body = await self.book()
        self.assertEqual(status, 201)
        self.assertEqual(headers[b"cache-control"], b"no-store")
        self.assertEqual(body, {"booking_date": "2026-12-26", "token": 7})
        details, source, request_id = self.write.call_args.args
        self.assertEqual(details.model_dump(), DETAILS)
        self.assertIs(source, BookingSource.ONLINE)
        self.assertEqual(request_id, self.submission["request_id"])
        self.extract.assert_not_called()
        self.assertEqual((await request("GET", "/bookings", authenticated=False))[0], 405)

    async def test_validation_rejects_unconfirmed_and_malformed_submissions(self):
        for changes in (
            {"confirmed": False}, {"confirmed": "true"}, {"request_id": "invalid"},
            {"details": DETAILS | {"city": " "}}, {"details": DETAILS | {"city": 123}},
            {"details": DETAILS | {"city": "a" * 201}}, {"details": DETAILS | {"city": "a\x00b"}},
            {"details": DETAILS | {"source": "dashboard"}},
        ):
            app.state.demo = DemoState()
            status, _, body = await self.book(self.submission | changes)
            self.assertEqual(status, 422)
            self.assertNotIn("token", body)
        status, _, _ = await self.book(self.submission | {"details": DETAILS | {"city": "a" * 8200}})
        self.assertEqual(status, 413)
        self.write.assert_not_called()
        self.extract.assert_not_called()

    async def test_missing_receipt_preserves_id_for_retry_and_respects_shared_limit(self):
        self.write.side_effect = [BookingWriteError(), SAVED, BookingConflictError()]
        self.assertEqual((await self.book())[0], 502)
        self.assertEqual((await self.book())[0], 201)
        self.assertEqual((await self.book())[0], 409)
        self.assertEqual((await self.book())[0], 429)
        self.assertEqual([call.args[-1] for call in self.write.call_args_list], [self.submission["request_id"]] * 3)


@unittest.skipUnless(os.environ.get("CARELINE_TEST_DATABASE"), "requires a fresh disposable Postgres database")
class ConcurrentBookingTests(unittest.IsolatedAsyncioTestCase):
    """Run only against a disposable database with all migrations installed and an empty queue."""

    def sql(self, statement):
        return subprocess.check_output(
            ["psql", "-XqAt", "-v", "ON_ERROR_STOP=1", "-d", os.environ["CARELINE_TEST_DATABASE"],
             "-c", statement],
            text=True,
        ).strip()

    async def test_concurrent_sources_and_double_click_share_one_sequence(self):
        self.assertEqual(self.sql("select count(*) from public.bookings"), "0")
        request_id = str(uuid4())

        async def save(source, key=None):
            args = "'Demo Name', 'Example Street', 'Sample Ward', 'Example City', " + f"'{source}'"
            if key:
                args += f", '{key}'::uuid"
            return await asyncio.to_thread(self.sql, f"""
                set role service_role;
                select token from public.create_booking({args});
            """)

        tokens = await asyncio.gather(
            save("online", request_id), save("online", request_id),
            *(save("online", str(uuid4())) for _ in range(10)),
            *(save("voice") for _ in range(6)),
            save("dashboard"),
        )
        self.assertEqual(tokens[0], tokens[1])
        self.assertEqual(sorted(int(token) for token in tokens[1:]), list(range(1, 19)))
        queue = json.loads(self.sql("set role service_role; select public.list_todays_bookings()"))
        self.assertEqual({row["source"] for row in queue["bookings"]}, {"online", "voice", "dashboard"})
        self.assertTrue(all("created_at" in row and "request_id" not in row for row in queue["bookings"]))
