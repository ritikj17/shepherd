# Environment and integrations

Run `make bootstrap && make dev` for a synthetic environment. Bootstrap generates private local secrets. The browser talks to the local core API and the core API talks to the local OCR and rules service. Use the corresponding templates for manual configuration.

| File template | Contents |
|---|---|
| [Root](../.env.example) | Local Compose overrides |
| [Web](../apps/web/.env.example) | Public API URL, optional Supabase Auth configuration and map provider options |
| [Core API](../services/api/.env.example) | Server credentials, persistence, notifications and referral settings |
| [Intelligence](../services/intelligence/.env.example) | Core service token, local OCR limits and optional external analysis |

## Hosted integrations

| Integration | Configuration |
|---|---|
| Core API and intelligence | Vercel exposes the Next.js app. Render runs the FastAPI core and a loopback-only OCR service. They use a generated server-to-server token. |
| Supabase | Auth tokens, PostgreSQL application records, and two private buckets. The web app uses a publishable key. A distinct server key belongs in the API environment only. |
| Redis-compatible quotas | Render Key Value for hosted request limits. The default local demo has process-local limits. |
| Maps | Leaflet displays OpenStreetMap streets. Destination search defaults to public Photon. These are best-effort services. A Google Maps directions link opens Google Maps separately. Embedded Google Maps needs its own integration. |
| Alerts and referrals | The public app simulates provider delivery and has external referrals disabled. Twilio, Fast2SMS, SMTP and contracted partner APIs require separately configured credentials. |
| Gemini | Optional and disabled on the public app. Local analysis does not require its key. |

## Local app with hosted Supabase

Use a disposable Supabase test project or synthetic data. This mode connects to the configured database and can create, update, or delete records there. Copy the four values from the Supabase Dashboard **Project URL**, **Publishable key**, **Secret key**, and the project’s Auth issuer if you use an override. Use matching `AI_SERVICE_TOKEN` values for the two local backend services. Store configuration in `.env.hosted` files beside each service, using its template as a reference. Set the API and intelligence bind hosts to loopback. For local email confirmation and recovery, add `http://localhost:3000/auth/confirm` and `http://localhost:3000/auth/confirm?flow=recovery` in Supabase’s Auth URL allowlist.

Run each command in its service directory in a separate terminal after installing dependencies. Stop the demo processes first if they use the same ports.

```bash
# services/intelligence
set -a && source .env.hosted && set +a
.venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8001 --no-access-log
```

```bash
# services/api
set -a && source .env.hosted && set +a
test -n "$SUPABASE_SERVICE_ROLE_KEY" && .venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --no-access-log
```

```bash
# apps/web
set -a && source .env.hosted && set +a
npm run dev -- --hostname 127.0.0.1
```

Keep the API origin at `http://localhost:8000/api/v1` and open `http://localhost:3000`. The exported hosted profile takes precedence over values in the demo files for these processes. Keep private keys and DSNs out of Git, chat, issue reports and client-side variables. [Deployment and verification](RUNBOOK.md)
