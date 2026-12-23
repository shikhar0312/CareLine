"""Check the configured Supabase project's Data API from the backend."""

import os
import re
import sys
from http.client import HTTPException, HTTPSConnection


def main() -> int:
    project_url = os.environ.get("SUPABASE_URL", "").strip().removesuffix("/")
    secret_key = os.environ.get("SUPABASE_SECRET_KEY", "").strip()
    if not project_url or not secret_key:
        print("Set SUPABASE_URL and SUPABASE_SECRET_KEY first.", file=sys.stderr)
        return 1

    project = re.fullmatch(r"https://([a-z0-9]+\.supabase\.co)", project_url)
    if project is None:
        print("Use the hosted Supabase project URL for SUPABASE_URL.", file=sys.stderr)
        return 1
    if not re.fullmatch(r"sb_secret_[A-Za-z0-9_-]+", secret_key):
        print("Use a Supabase secret API key for SUPABASE_SECRET_KEY.", file=sys.stderr)
        return 1

    connection = HTTPSConnection(project[1], timeout=10)
    try:
        connection.request("GET", "/rest/v1/", headers={"apikey": secret_key})
        with connection.getresponse() as response:
            status = response.status
    except (OSError, HTTPException):
        print("Could not reach the Supabase Data API over HTTPS.", file=sys.stderr)
        return 1
    finally:
        connection.close()

    if status in (401, 403):
        print("Supabase rejected the credentials. Check the project URL and secret key.", file=sys.stderr)
        return 1
    if status != 200:
        print(f"Supabase Data API check failed (HTTP {status}).", file=sys.stderr)
        return 1

    print("Supabase Data API connection verified.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
