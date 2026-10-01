"""Initialize private local configuration, preserving unrelated operator settings."""
import os
import secrets
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
os.umask(0o077)


def values(path):
    return dict(line.split("=", 1) for line in path.read_text().splitlines()
                if "=" in line and not line.startswith("#")) if path.exists() else {}


def configure(relative, updates):
    path = ROOT / relative
    template = path.with_name(".env.example")
    lines = (path if path.exists() else template).read_text().splitlines()
    result = []
    for line in lines:
        key = line.partition("=")[0]
        if key in updates:
            line = key + "=" + updates.pop(key)
        result.append(line)
    result.extend(f"{key}={value}" for key, value in updates.items())
    path.write_text("\n".join(result) + "\n")
    path.chmod(0o600)


api = values(ROOT / "services/api/.env")
web = values(ROOT / "apps/web/.env.local")
token = api.get("AI_SERVICE_TOKEN", "")
if len(token) != 64 or not all(c in "0123456789abcdef" for c in token):
    token = secrets.token_hex(32)
configure(".env", {"AI_SERVICE_TOKEN": token})
configure("services/api/.env", {
    "APP_ENV": "development", "USE_IN_MEMORY_ADAPTER": "true", "ALLOW_MOCK_AUTH": "true",
    "NOTIFICATION_PROVIDER": "mock", "HELPLINE_PROVIDER": "mock", "AI_SERVICE_TOKEN": token,
    "AI_SERVICE_URL": "http://127.0.0.1:8001",
    **{key: api.get(key) or secrets.token_hex(32) for key in ("PARTNER_WEBHOOK_SECRET", "HELPLINE_HMAC_SECRET")},
})
configure("services/intelligence/.env", {"AI_SERVICE_TOKEN": token, "ALLOW_EXTERNAL_AI": "false",
          "ALLOW_EXTERNAL_IMAGE_AI": "false", "GEMINI_API_KEY": ""})
configure("apps/web/.env.local", {"NEXT_PUBLIC_DEMO_MODE": "true", "NEXT_PUBLIC_USE_MOCK_API": "false",
          "NEXT_PUBLIC_API_BASE_URL": "http://localhost:8000/api/v1", "NEXT_PUBLIC_SUPABASE_URL": "",
          "NEXT_PUBLIC_SUPABASE_ANON_KEY": "", "NEXT_PUBLIC_PARTNER_PORTAL_ENABLED":"true",
          "DEMO_COOKIE_SECRET": web.get("DEMO_COOKIE_SECRET") or secrets.token_hex(32)})
