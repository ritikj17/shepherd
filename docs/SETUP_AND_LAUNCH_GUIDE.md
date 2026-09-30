# SHEPHERD — Setup, Environment Variables & Launch Guide

This guide takes you from a fresh clone to:

1. a **zero-credential demo** (for judges),
2. a **full local stack** with Supabase, SMS, and AI,
3. a **production deployment**,
4. a **government-pilot-ready** posture.

It matches the code as of commit `a802860` plus the fixes described in `docs/AUDIT_FINDINGS.md`. Some variables below are marked **TO ADD** because they are introduced by the Codex hardening work (see `docs/CODEX_MASTER_PROMPT.md`).

---

## 1. Prerequisites

| Tool | Version | Why |
|---|---|---|
| Node.js | 22 LTS (20+ works) | Next.js 16 |
| npm | 10+ | lockfile is npm |
| Python | 3.12 | FastAPI services |
| Tesseract | 5.x | OCR |
| Supabase CLI | latest | migrations, local DB |
| Docker Desktop | latest | optional full-stack compose |
| Git | 2.40+ | — |

Install on macOS:

```bash
brew install node@22 python@3.12 tesseract supabase/tap/supabase
```

Verify:

```bash
node --version
python3.12 --version
tesseract --version
supabase --version
```

---

## 2. Fast path: demo mode (no accounts, no keys)

This is the mode to use for a hackathon demo and for first-run evaluation.

```bash
git clone https://github.com/shreyvirmani/shepherd-redshift.git Shepherd
cd Shepherd

# Web
cd apps/web && npm ci && cd ../..

# API
cd services/api && python3.12 -m venv .venv && ./.venv/bin/pip install -r requirements.txt && cd ../..
cd services/intelligence && python3.12 -m venv .venv && ./.venv/bin/pip install -r requirements.txt && cd ../..
```

Create env files:

```bash
cp .env.example .env
cp apps/web/.env.example apps/web/.env.local
cp services/api/.env.example services/api/.env
cp services/intelligence/.env.example services/intelligence/.env
```

Edit the three service env files:

**`services/api/.env`**
```dotenv
APP_ENV=development
API_HOST=0.0.0.0
API_PORT=8000
CORS_ORIGINS=http://localhost:3000
USE_IN_MEMORY_ADAPTER=true
AI_SERVICE_URL=http://localhost:8001
AI_SERVICE_TOKEN=dev-secret-change-me
NOTIFICATION_PROVIDER=mock
APP_PUBLIC_URL=http://localhost:3000
```

**`services/intelligence/.env`**
```dotenv
AI_HOST=0.0.0.0
AI_PORT=8001
AI_SERVICE_TOKEN=dev-secret-change-me
GEMINI_API_KEY=
```

**`apps/web/.env.local`**
```dotenv
NEXT_PUBLIC_API_BASE_URL=http://localhost:8000/api/v1
NEXT_PUBLIC_USE_MOCK_API=false
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_DEMO_MODE=true
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
NEXT_PUBLIC_CARTO_API_KEY=
```

Run three terminals:

```bash
# Terminal 1 — Core API
cd services/api && ./.venv/bin/uvicorn app.main:app --reload --port 8000

# Terminal 2 — Intelligence
cd services/intelligence && ./.venv/bin/uvicorn app.main:app --reload --port 8001

# Terminal 3 — Web
cd apps/web && npm run dev
```

Open <http://localhost:3000>. Use the demo account:

```text
demo@shepherd.app
DemoUser123!
```

> **Important:** the current code shows the demo login even when Supabase is configured. The hardening work gates it behind `NEXT_PUBLIC_DEMO_MODE`. Until that lands, never deploy the current build to production with demo credentials enabled.

Health checks:

```bash
curl http://localhost:8000/health
curl http://localhost:8001/health
curl -I http://localhost:3000
```

Expected:
```json
{"status":"ok","service":"core-api"}
{"status":"ok","service":"intelligence-api"}
HTTP/1.1 200 OK
```

---

## 3. Full local stack with Supabase

### 3.1 Create the Supabase project

1. Go to <https://supabase.com/dashboard> → **New project**.
2. **Region:** choose **Mumbai (ap-south-1)** for India data residency. Document this choice for government conversations.
3. Set a strong database password and store it in a password manager.
4. Wait for provisioning.

From **Project Settings → API**, copy:

| Value | Where it goes |
|---|---|
| Project URL | `SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL` |
| `anon` public key | `SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` |
| `service_role` secret key | `SUPABASE_SERVICE_ROLE_KEY` **only** in the API `.env`; never in the browser |
| JWT secret (legacy) or JWKS URL | `SUPABASE_JWT_SECRET` or `SUPABASE_JWKS_URL` |
| Project ref | `supabase link --project-ref <ref>` |

> New Supabase projects may use asymmetric signing keys. Prefer `SUPABASE_JWKS_URL` (the API derives it from `SUPABASE_URL` if omitted). If you use the legacy JWT secret, set `SUPABASE_JWT_SECRET` and keep `SUPABASE_JWT_AUDIENCE=authenticated`.

### 3.2 Apply migrations

Option A — Supabase CLI (recommended):

```bash
supabase login
supabase link --project-ref <your-project-ref>
supabase db push
```

Option B — SQL editor: run these files in order:

```text
supabase/migrations/0001_initial_schema.sql
supabase/migrations/0002_rls_policies.sql
supabase/migrations/0003_storage_buckets.sql
supabase/migrations/20261115_sentinel_schema.sql
```

> The four `20231113_*` files are redundant legacy migrations. On a fresh project they are no-ops because `0001` runs first. The hardening work archives them. Do not delete applied migrations on an existing project; add new ones instead.

Verify:

```sql
select tablename, rowsecurity
from pg_tables
where schemaname = 'public'
order by tablename;
```

Every table should show `rowsecurity = true`.

### 3.3 Storage buckets

`0003_storage_buckets.sql` creates:

- `shepherd-evidence` — private, 10 MB, `image/jpeg`, `image/png`, `image/webp`.
- `shepherd-reports` — private, 20 MB, `application/pdf`.

Verify in **Storage** that both exist and are **private**.

### 3.4 Auth settings

In **Authentication → Providers → Email**:

- Enable email/password.
- Decide whether email confirmation is required. For a demo, you can disable it; for production, keep it on.
- Set **Site URL** to your web URL (`http://localhost:3000` locally).
- Add redirect URLs: `http://localhost:3000/**`, `https://your-domain/**`, `https://your-domain/auth/callback`.
- Set a minimum password length of 8–12.
- Enable CAPTCHA/Turnstile for production.
- Review **Rate Limits**; keep the defaults or tighten them.
- Enable MFA if you plan to handle sensitive evidence.

### 3.5 Seed demo data

The current `supabase/seed.sql` only inserts if an auth user with UUID `00000000-0000-4000-8000-000000000001` exists. That user does not exist by default, so the seed is inert.

**Recommended (until the Codex seed script lands):**

1. Create a demo user in **Authentication → Users → Add user**:
   - email: `demo@shepherd.app`
   - password: `DemoUser123!`
   - auto-confirm: yes
2. Copy the user's UUID.
3. Run a modified seed in the SQL editor, replacing the UUID in `supabase/seed.sql` with the real one. Or insert a few rows manually:

```sql
-- Replace <DEMO_USER_UUID> with the UUID from Authentication → Users.
insert into public.incidents (user_id, title, description, category, occurred_at, location_description, status)
values
  ('<DEMO_USER_UUID>', '[DEMO] Repeated unwanted messages',
   'Synthetic demo incident for evaluation.', 'general_harassment', now() - interval '2 days',
   'Online messaging app (synthetic)', 'open');
```

**Better:** use the `scripts/seed_demo.py` that the Codex work adds, which creates the user via the Admin API and seeds everything idempotently.

### 3.6 Core API env (`services/api/.env`)

```dotenv
APP_ENV=development
API_HOST=0.0.0.0
API_PORT=8000
CORS_ORIGINS=http://localhost:3000

USE_IN_MEMORY_ADAPTER=false

SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_ANON_KEY=<anon-key>
SUPABASE_SERVICE_ROLE_KEY=<service-role-key>

# Prefer JWKS for new projects; otherwise set the legacy JWT secret.
SUPABASE_JWKS_URL=https://<project-ref>.supabase.co/auth/v1/.well-known/jwks.json
SUPABASE_JWT_ISSUER=https://<project-ref>.supabase.co/auth/v1
SUPABASE_JWT_AUDIENCE=authenticated
# SUPABASE_JWT_SECRET=<legacy-jwt-secret>

SUPABASE_EVIDENCE_BUCKET=shepherd-evidence
SUPABASE_REPORTS_BUCKET=shepherd-reports
MAX_EVIDENCE_UPLOAD_BYTES=10485760

AI_SERVICE_URL=http://localhost:8001
AI_SERVICE_TOKEN=dev-secret-change-me
AI_SERVICE_TIMEOUT_SECONDS=30

NOTIFICATION_PROVIDER=mock
APP_PUBLIC_URL=http://localhost:3000

# Optional real SMS
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_FROM_NUMBER=
FAST2SMS_API_KEY=

# TO ADD (hardening)
# REDIS_URL=redis://localhost:6379/0
# ALLOW_MOCK_AUTH=false
```

> `USE_IN_MEMORY_ADAPTER=false` requires `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. The config validator rejects missing keys in staging/production.

### 3.7 Intelligence env (`services/intelligence/.env`)

```dotenv
AI_HOST=0.0.0.0
AI_PORT=8001
AI_SERVICE_TOKEN=dev-secret-change-me

# Leave blank unless you have implemented explicit user consent.
GEMINI_API_KEY=

# TO ADD (hardening)
# ALLOW_EXTERNAL_AI=false
# MAX_OCR_ITEMS=10
# OCR_TIMEOUT_SECONDS=30
```

### 3.8 Web env (`apps/web/.env.local`)

```dotenv
NEXT_PUBLIC_API_BASE_URL=http://localhost:8000/api/v1
NEXT_PUBLIC_USE_MOCK_API=false
NEXT_PUBLIC_SITE_URL=http://localhost:3000

NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-key>

# TO ADD (hardening)
NEXT_PUBLIC_DEMO_MODE=false
NEXT_PUBLIC_CARTO_API_KEY=<carto-key>

# Remove if Google Maps is no longer used
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=
```

### 3.9 Run and verify

```bash
cd services/api && ./.venv/bin/uvicorn app.main:app --reload --port 8000
cd services/intelligence && ./.venv/bin/uvicorn app.main:app --reload --port 8001
cd apps/web && npm run dev
```

Verify the full flow:

1. Sign up / sign in with a real Supabase user.
2. Create an incident.
3. Upload an image; confirm the hash appears.
4. Verify the hash.
5. Request analysis; confirm classification + risk + limitations.
6. Open PatternGraph; confirm nodes/edges or an empty state.
7. Create a trusted contact (consent checked).
8. Start a Sentinel session; simulate a location update.
9. Trigger Silent Assist; open the relay link in an incognito window (no login).
10. Generate a JusticeBridge report and download the PDF.
11. Delete the incident; confirm cascade behavior.

---

## 4. Environment variable matrix

### 4.1 Web (`apps/web/.env.local`)

| Variable | Required | Example | Notes |
|---|---|---|---|
| `NEXT_PUBLIC_API_BASE_URL` | yes (live) | `http://localhost:8000/api/v1` | Must include `/api/v1` |
| `NEXT_PUBLIC_USE_MOCK_API` | yes | `false` | `true` forces mock; unset = mock when base URL empty |
| `NEXT_PUBLIC_SITE_URL` | yes | `http://localhost:3000` | Used for metadata and absolute URLs |
| `NEXT_PUBLIC_SUPABASE_URL` | live auth | `https://xxx.supabase.co` | Public |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | live auth | `eyJ...` | Public anon key only; never service role |
| `NEXT_PUBLIC_DEMO_MODE` | **TO ADD** | `true` local / `false` prod | Gates demo login |
| `NEXT_PUBLIC_CARTO_API_KEY` | maps | `...` | Restrict by HTTP referrer |
| `NEXT_PUBLIC_MAP_TILE_URL` | optional | `https://{s}.basemaps.cartocdn.com/...` | For self-hosted tiles |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | optional | blank | Remove if unused |

### 4.2 Core API (`services/api/.env`)

| Variable | Required | Example | Notes |
|---|---|---|---|
| `APP_ENV` | yes | `development` | `development`, `staging`, `production`, `test` |
| `API_HOST` / `API_PORT` | yes | `0.0.0.0` / `8000` | — |
| `CORS_ORIGINS` | yes | `http://localhost:3000` | Comma-separated; fail closed in prod |
| `USE_IN_MEMORY_ADAPTER` | yes | `false` | `true` for demo/tests; must be `false` in prod |
| `SUPABASE_URL` | live | `https://xxx.supabase.co` | — |
| `SUPABASE_ANON_KEY` | live | `eyJ...` | Not strictly needed by the API but kept for parity |
| `SUPABASE_SERVICE_ROLE_KEY` | live | `eyJ...` | Server only; bypasses RLS |
| `SUPABASE_JWT_SECRET` | legacy auth | `...` | Use only if not using JWKS |
| `SUPABASE_JWKS_URL` | modern auth | `https://xxx.supabase.co/auth/v1/.well-known/jwks.json` | Preferred |
| `SUPABASE_JWT_ISSUER` | yes | `https://xxx.supabase.co/auth/v1` | — |
| `SUPABASE_JWT_AUDIENCE` | yes | `authenticated` | — |
| `SUPABASE_EVIDENCE_BUCKET` | yes | `shepherd-evidence` | Private |
| `SUPABASE_REPORTS_BUCKET` | yes | `shepherd-reports` | Private |
| `MAX_EVIDENCE_UPLOAD_BYTES` | yes | `10485760` | 10 MB |
| `AI_SERVICE_URL` | yes | `http://localhost:8001` | Internal network in prod |
| `AI_SERVICE_TOKEN` | yes | strong random | Must match intelligence |
| `AI_SERVICE_TIMEOUT_SECONDS` | yes | `30` | — |
| `NOTIFICATION_PROVIDER` | yes | `mock` / `twilio` / `fast2sms` | — |
| `TWILIO_ACCOUNT_SID` | if Twilio | `AC...` | — |
| `TWILIO_AUTH_TOKEN` | if Twilio | `...` | — |
| `TWILIO_FROM_NUMBER` | if Twilio | `+1...` | E.164 |
| `FAST2SMS_API_KEY` | if Fast2SMS | `...` | India |
| `APP_PUBLIC_URL` | yes | `https://app.example.com` | Used in relay links; must be public HTTPS in prod |
| `REDIS_URL` | **TO ADD** | `redis://...` | Rate limiting |
| `ALLOW_MOCK_AUTH` | **TO ADD** | `false` | Extra guard for mock tokens |

### 4.3 Intelligence (`services/intelligence/.env`)

| Variable | Required | Example | Notes |
|---|---|---|---|
| `AI_HOST` / `AI_PORT` | yes | `0.0.0.0` / `8001` | — |
| `AI_SERVICE_TOKEN` | yes | strong random | Match Core API |
| `GEMINI_API_KEY` | optional | blank | Do not set without consent implementation |
| `ALLOW_EXTERNAL_AI` | **TO ADD** | `false` | Global kill switch |
| `MAX_OCR_ITEMS` | **TO ADD** | `10` | Per request |
| `OCR_TIMEOUT_SECONDS` | **TO ADD** | `30` | Per item/request |

---

## 5. Third-party setup

### 5.1 Twilio (global SMS)

1. Create an account at <https://www.twilio.com>.
2. Buy a phone number with SMS capability.
3. Copy **Account SID**, **Auth Token**, and the **From number**.
4. In trial mode, verify each recipient number.
5. Set `NOTIFICATION_PROVIDER=twilio`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`.
6. Add a **spend cap** and usage alerts.
7. Configure a status callback webhook (the hardening work adds delivery tracking).
8. For production, complete A2P 10DLC/brand registration where required.
9. Handle STOP/HELP keywords and maintain an opt-out list.

### 5.2 Fast2SMS (India)

1. Create an account at <https://www.fast2sms.com>.
2. Complete **DLT registration** (mandatory for commercial SMS in India) and register your sender ID and templates.
3. Copy the API key.
4. Set `NOTIFICATION_PROVIDER=fast2sms` and `FAST2SMS_API_KEY`.
5. Keep message templates under 160 characters where possible.
6. Add a per-user daily quota and a global spend cap.

### 5.3 Gemini (optional, consent-gated)

1. Create a key in Google AI Studio.
2. Set `GEMINI_API_KEY` **only** after the consent flow is implemented.
3. Keep `ALLOW_EXTERNAL_AI=false` by default.
4. Disclose the provider, data sent, and retention in the UI.
5. Prefer a regional endpoint and a data-processing addendum if available.
6. Never send raw evidence images without separate consent.

### 5.4 CARTO / maps

1. Create a CARTO account and an API key.
2. Restrict the key by **HTTP referrer** (your domains) and API scope.
3. Set `NEXT_PUBLIC_CARTO_API_KEY`.
4. **Rotate the hardcoded key** `[redacted-provider-key]` immediately; it is in git history.
5. For production, consider self-hosted Protomaps/MapLibre tiles to avoid third-party location leaks.

---

## 6. Production deployment

### 6.1 Recommended topology

| Layer | Option | Notes |
|---|---|---|
| Web | Vercel / Cloudflare Pages | Next.js 16, edge proxy |
| Core API | Render / Fly.io / Railway / AWS ECS | Python 3.12, autoscaling |
| Intelligence | Render / Fly.io / AWS ECS | CPU for Tesseract; separate service |
| DB/Auth/Storage | Supabase (Mumbai) | Managed Postgres + RLS + storage |
| Redis | Upstash / ElastiCache | Rate limiting, idempotency |
| Monitoring | Sentry + Better Stack/Datadog | Errors, uptime, logs |
| WAF/CDN | Cloudflare | DDoS, bot protection, TLS |

### 6.2 Production environment rules

- `APP_ENV=production`, `USE_IN_MEMORY_ADAPTER=false`.
- Strong `AI_SERVICE_TOKEN` (32+ random bytes), rotated periodically.
- `CORS_ORIGINS` exactly your web origins; no wildcard.
- `APP_PUBLIC_URL` = public HTTPS URL (relay links must work from any phone).
- `NEXT_PUBLIC_DEMO_MODE=false`.
- `NEXT_PUBLIC_USE_MOCK_API=false`.
- Supabase service role key only in the API secret store.
- No `.env` files on servers; use the platform secret manager.
- Enable Supabase PITR/backups and test a restore.
- Set database connection limits and API timeouts.
- Put the API and intelligence on a private network; only the web and public relay endpoints are internet-facing.
- Add a `/ready` check and wire it to the load balancer.
- Enable HSTS, CSP, and secure cookies.
- Run `pip-audit`, `npm audit`, gitleaks, and a VAPT before pilot.

### 6.3 DNS and TLS

- `app.example.com` → web.
- `api.example.com` → core API (only if the browser calls it directly; otherwise proxy through the web).
- `relay.example.com` → optional dedicated relay host.
- Force HTTPS; HSTS `max-age=31536000; includeSubDomains; preload` after testing.
- Configure SPF/DKIM/DMARC if sending email.

### 6.4 CI/CD

Add GitHub Actions (see the master prompt). Minimum:

```yaml
# .github/workflows/ci.yml
name: ci
on: [pull_request, push]
jobs:
  web:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: npm, cache-dependency-path: apps/web/package-lock.json }
      - run: npm ci
        working-directory: apps/web
      - run: npm run lint && npm run typecheck && npm run test && npm run build
        working-directory: apps/web
  api:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with: { python-version: '3.12' }
      - run: pip install -r requirements.txt && pytest -q
        working-directory: services/api
  intelligence:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with: { python-version: '3.12' }
      - run: sudo apt-get update && sudo apt-get install -y tesseract-ocr
      - run: pip install -r requirements.txt && pytest -q
        working-directory: services/intelligence
```

---

## 7. Government-pilot readiness (India)

### 7.1 Legal checklist

- **DPDP Act 2023**
  - Plain-language consent notice in English + local languages.
  - Purpose limitation: safety documentation, evidence organization, trusted-contact alerts.
  - Data-principal rights: access, correction, erasure, grievance redressal.
  - Breach notification to the Data Protection Board and affected users.
  - Children's data: verifiable parental consent if under 18; avoid behavioural tracking.
  - DPO/contact published; cross-border transfer review.
  - Data Processing Impact Assessment (DPIA) before pilot.
- **IT Act 2000 / Bharatiya Sakshya Adhiniyam**
  - Evidence integrity ≠ admissibility. Provide a §65B-style certificate template, hash manifest, timestamps, and chain-of-custody.
  - Legal review before any "court-ready" claim.
- **CERT-In directions**
  - Report cyber incidents within the mandated timeline.
  - Retain logs for 180 days (or as required).
  - Security audit and vulnerability assessment.
- **RPwD Act / WCAG 2.2 AA**
  - Accessibility conformance and an accessibility statement.
- **Emergency-services boundary**
  - No police/ambulance dispatch unless integrated through an official API/MOU (ERSS 112, 181, local police).
  - Keep the "not an emergency service" notice visible at the point of action.

### 7.2 Security checklist

- [ ] Independent VAPT (web, API, relay, mobile web)
- [ ] CERT-In empanelled audit
- [ ] Threat model and DPIA
- [ ] Secrets manager + rotation
- [ ] WAF, rate limits, bot protection
- [ ] Audit logs with tamper-evidence
- [ ] Encrypted backups + restore drill
- [ ] Incident response runbook
- [ ] SBOM + dependency scanning
- [ ] Data residency (Mumbai region) documented
- [ ] Sub-processor list published (Supabase, Twilio, Google, CARTO, hosting)
- [ ] Retention/deletion policy enforced in code

### 7.3 Pilot design

- **Scope:** one city/district, 100–500 users, 8–12 weeks.
- **Partners:** women's safety department, local police (advisory), one-stop centre, legal-aid clinic, NGO.
- **Metrics:** time-to-help, check-in completion, evidence completeness, false-alarm rate, user trust score, support tickets, retention.
- **Governance:** MOU, data-sharing agreement, ethics/advisory board (survivors, lawyers, privacy experts), monthly review.
- **Exit criteria:** documented learnings, public transparency report, roadmap for scale.

### 7.4 What not to claim

- "Predictive policing" or "predicts crime".
- "Guaranteed safety" or "prevents assault".
- "Court-ready" or "legally admissible" without legal review.
- "AI accuracy" without a calibration study.
- "Police dispatch" without an official integration.

---

## 8. Hackathon-winning plan

### 8.1 The 3-minute demo

| Time | Beat | What the judges see |
|---|---|---|
| 0:00–0:25 | Problem | "A panic button assumes you can reach your phone. SHEPHERD watches the journey." |
| 0:25–1:10 | Sentinel | Start a journey; simulate a deviation; empathetic check-in; escalation to SafeCircle |
| 1:10–1:45 | Silent Assist + Relay | One-tap distress; open the relay link on a phone in incognito; live location + acknowledge |
| 1:45–2:20 | Evidence | Upload a screenshot; SHA-256; verify; generate JusticeBridge PDF |
| 2:20–2:45 | Trust | Consent center, audit log, privacy model, government readiness |
| 2:45–3:00 | Ask | Pilot with one district; roadmap |

### 8.2 What makes it win

- **No-app relay:** responders need no install or account.
- **Evidence integrity:** hash + timestamp + manifest, with honest limits.
- **Explainable risk:** every flag has a reason and a limitation.
- **Privacy-by-design:** consent, local drafts, private buckets, RLS, audit.
- **Real backend:** not a mock-only frontend.
- **Government-ready story:** DPDP, IT Act, CERT-In, data residency, pilot plan.
- **Safety UX:** quick exit, discreet mode, calm language, accessibility.

### 8.3 7-day sprint

| Day | Focus |
|---|---|
| 1 | P0 security fixes (relay RLS, expiry, demo gate, keys) |
| 2 | Sentinel persistence + upload streaming + rate limits |
| 3 | AI consent + demo banner + honest claims + graph stub |
| 4 | CI/Docker/one-command demo + seed script |
| 5 | Quick exit, discreet mode, accessibility, mobile nav |
| 6 | Demo script, seeded data, screenshots, pitch deck |
| 7 | Rehearse 10×, fix flaky steps, record backup video |

### 8.4 Judge-proof README

Include:

- One-line pitch.
- Architecture diagram.
- "What is real vs. planned" table.
- 3-command setup.
- Demo credentials.
- Screenshots/GIFs.
- Security/privacy summary.
- Impact metrics and pilot plan.
- Team and contact.

---

## 9. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Intelligence returns 500 `AI_SERVICE_TOKEN not set` | env missing | Set the same token in both API and intelligence `.env` |
| API returns 401 for every request | JWT issuer/audience mismatch | Set `SUPABASE_JWT_ISSUER` and `SUPABASE_JWT_AUDIENCE=authenticated`; prefer JWKS |
| API starts in-memory unexpectedly | `USE_IN_MEMORY_ADAPTER=true` or missing Supabase keys | Set `false` and provide URL + service role |
| `Unsupported or unapproved token algorithm` | Supabase signing alg not allowed | Use ES256/RS256 with JWKS; avoid legacy HS256 unless configured |
| Tesseract not found | binary missing | `brew install tesseract` / `apt-get install tesseract-ocr` |
| OCR returns `failed` | image > 5 MB, unsupported format, or bad base64 | Resize/convert to JPEG/PNG/WebP |
| CARTO tiles 403 | key/referrer restriction | Add your domain to the key's referrer allowlist |
| Twilio fails in trial | recipient not verified | Verify the number in Twilio console |
| Fast2SMS fails | DLT/template not registered | Complete DLT registration and use an approved template |
| Relay link 404 | token expired/not found | Check `expires_at`; the hardening work enforces 410 for expiry |
| `npm run dev` port in use | another process | `lsof -i :3000` and stop it, or use `-p 3001` |
| `next-env.d.ts` changes | Next.js regenerates it | Commit it or add it to `.gitignore` consistently |
| Seed does nothing | demo auth user UUID missing | Create the user or use the seed script |

---

## 10. One-page checklist

### Local demo
- [ ] Node 22, Python 3.12, Tesseract installed
- [ ] `npm ci` in `apps/web`
- [ ] venvs + `pip install` in both services
- [ ] env files created
- [ ] API `:8000`, intelligence `:8001`, web `:3000`
- [ ] demo login works
- [ ] incident → evidence → analysis → sentinel → relay → report

### Production
- [ ] Supabase Mumbai project + migrations + RLS verified
- [ ] storage buckets private
- [ ] `USE_IN_MEMORY_ADAPTER=false`
- [ ] JWKS/issuer/audience configured
- [ ] CORS allowlist, no wildcard
- [ ] secrets in a manager, no `.env`
- [ ] rate limits + SMS quotas
- [ ] CSP/HSTS/secure cookies
- [ ] backups + restore drill
- [ ] Sentry/uptime/audit logs
- [ ] VAPT + dependency scan

### Government pilot
- [ ] DPIA + consent notice in local languages
- [ ] §65B-style evidence certificate template (legal review)
- [ ] CERT-In audit
- [ ] data residency documented
- [ ] MOU + data-sharing agreement
- [ ] pilot metrics + ethics board
- [ ] no overclaims in UI/docs
- [ ] accessibility statement
- [ ] incident response + breach notification runbook
