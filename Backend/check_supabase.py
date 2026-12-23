"""Check the configured Supabase project's Data API from the backend."""

import sys
from http.client import HTTPException, HTTPSConnection

from supabase_config import load_supabase_credentials


def main() -> int:
    try:
        project_host, secret_key = load_supabase_credentials()
    except ValueError as error:
        print(error, file=sys.stderr)
        return 1

    connection = HTTPSConnection(project_host, timeout=10)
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
