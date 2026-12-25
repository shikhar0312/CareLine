import json
import unittest
from urllib.parse import parse_qs, urlsplit
from unittest.mock import patch

from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials

from staff_auth import require_staff

ENVIRONMENT = {
    "SUPABASE_URL": "https://example.supabase.co",
    "SUPABASE_SECRET_KEY": "sb_secret_test_only",
}
EMAIL = "staff+demo@example.com"
SESSION = HTTPAuthorizationCredentials(scheme="Bearer", credentials="session-for-test")
GOOGLE_IDENTITY = {
    "provider": "google",
    "identity_data": {"email": EMAIL, "email_verified": True},
}


def auth_user(*identities):
    return json.dumps({"email": EMAIL.upper(), "identities": identities}).encode()


class StaffAuthTests(unittest.TestCase):
    def setUp(self):
        self.enterContext(patch.dict("os.environ", ENVIRONMENT, clear=True))
        self.get = self.enterContext(patch("staff_auth.supabase_get"))

    def test_missing_session_does_not_contact_supabase(self):
        error = self.assert_denied(401, None)
        self.assertEqual(error.headers["WWW-Authenticate"], "Bearer")
        self.get.assert_not_called()

    def test_invalid_session_does_not_query_allowlist(self):
        self.get.return_value = (401, b"")
        self.assert_denied(401)
        self.get.assert_called_once()

    def test_google_identity_must_be_verified_and_match_account_email(self):
        for identities in (
            (),
            (GOOGLE_IDENTITY | {"provider": "email"},),
            (GOOGLE_IDENTITY | {"identity_data": {"email": EMAIL, "email_verified": False}},),
            (GOOGLE_IDENTITY | {"identity_data": {"email": "other@example.com", "email_verified": True}},),
        ):
            with self.subTest(identities=identities):
                self.get.reset_mock()
                self.get.return_value = (200, auth_user(*identities))
                self.assert_denied(403)
                self.get.assert_called_once()

    def test_access_is_revoked_for_the_same_session_after_removal(self):
        auth = (200, auth_user(GOOGLE_IDENTITY))
        self.get.side_effect = [auth, (200, json.dumps([{"email": EMAIL}]).encode()), auth, (200, b"[]")]

        require_staff(SESSION)
        self.assert_denied(403)

        auth_call, staff_call, repeated_auth, repeated_staff = self.get.call_args_list
        self.assertEqual(auth_call, repeated_auth)
        self.assertEqual(staff_call, repeated_staff)
        self.assertEqual(auth_call.args, (
            "example.supabase.co",
            "/auth/v1/user",
            {"apikey": ENVIRONMENT["SUPABASE_SECRET_KEY"], "Authorization": "Bearer session-for-test"},
        ))
        host, path, headers = staff_call.args
        self.assertEqual(host, "example.supabase.co")
        self.assertEqual(urlsplit(path).path, "/rest/v1/staff")
        self.assertEqual(parse_qs(urlsplit(path).query), {
            "select": ["email"], "email": [f'eq."{EMAIL}"'], "limit": ["1"],
        })
        self.assertEqual(headers, {"apikey": ENVIRONMENT["SUPABASE_SECRET_KEY"]})

    def test_invalid_or_unavailable_upstream_fails_closed(self):
        for responses in (
            [TimeoutError()],
            [(500, b"")],
            [(200, b"invalid json")],
            [(200, auth_user(GOOGLE_IDENTITY)), (403, b"")],
            [(200, auth_user(GOOGLE_IDENTITY)), (200, b"{}")],
        ):
            with self.subTest(responses=responses):
                self.get.side_effect = responses
                error = self.assert_denied(503)
                self.assertEqual(error.detail, "Staff access is temporarily unavailable.")

    def assert_denied(self, status, session=SESSION):
        with self.assertRaises(HTTPException) as caught:
            require_staff(session)
        self.assertEqual(caught.exception.status_code, status)
        self.assertEqual(caught.exception.headers["Cache-Control"], "no-store")
        return caught.exception
