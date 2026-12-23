import os
import re


def load_supabase_credentials() -> tuple[str, str]:
    project_url = os.environ.get("SUPABASE_URL", "").strip().removesuffix("/")
    secret_key = os.environ.get("SUPABASE_SECRET_KEY", "").strip()
    if not project_url or not secret_key:
        raise ValueError("Set SUPABASE_URL and SUPABASE_SECRET_KEY first.")

    project = re.fullmatch(r"https://([a-z0-9]+\.supabase\.co)", project_url)
    if project is None:
        raise ValueError("Use the hosted Supabase project URL for SUPABASE_URL.")
    if not re.fullmatch(r"sb_secret_[A-Za-z0-9_-]+", secret_key):
        raise ValueError("Use a Supabase secret API key for SUPABASE_SECRET_KEY.")

    return project[1], secret_key
