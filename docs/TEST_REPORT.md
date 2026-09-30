# Verification report

## Local acceptance on 2 December 2026

| Check | Observed result |
|---|---|
| Web unit (`npm test`) | 56 passed across 8 suites |
| Core API (`pytest -q`) | 73 passed, 2 conditional database checks skipped in the default run |
| Intelligence (`pytest -q`) | 23 passed; one upstream Starlette test-client deprecation warning |
| Native integration (`scripts/test_database.sh`) | 3 passed. Applied all migrations from zero, replayed hardening migrations, verified anon table grants and restart persistence through PostgreSQL 16/PostgREST. Partner lifecycle and outbound retry tests passed. Supabase Auth and Storage platform schemas were represented by local fixtures |
| Browser and accessibility (`make e2e`) | 13 passed. Includes synthetic referral, case-worker acknowledgement, owner-visible status and withdrawal; forged-cookie rejection and triple Escape; anonymous local file digest match/mismatch; incident create/edit/delete and image upload/verify/delete; device PIN, discreet mode and account export; local analysis with consent off/on, graph retrieval and PDF download; recipient acceptance, check-in and opt-out; Sentinel deviation verification, simulated distress acknowledgement and expired-link UI |
| axe | No serious/critical violations on tested login, dashboard, new incident, sample relay and partner portal states. A dashboard contrast defect found during earlier runs was fixed |
| Web build, types and lint | Production webpack build and TypeScript passed. ESLint reported 47 warnings and zero errors |
| Full HTTP smoke (`make smoke`) | All 12 status lines passed across three services, including PNG hash, local analysis, both contact consents, foreground location, alert, relay read and acknowledgement, PDF bytes, partner flow and HTTP 410 |
| Schema validation | Validated live OpenAPI documents for 53 core and 7 intelligence operations with openapi-spec-validator |
| Dependency and secret checks | npm audit and both locked pip-audit runs reported zero known vulnerabilities. Gitleaks scanned the committed tree and history with one exact historical synthetic fixture fingerprint excluded |
| Static Python analysis | Bandit reported 2 medium bind-address findings and 17 low findings in API and intelligence. Review includes demo assertions, synthetic token fixtures, XML escaping import and exception handling. Demo runner binds loopback; containers require isolated networking |
| Local response samples | Twelve sequential requests each, warm connection, synthetic memory backend. Median/p95 in ms: relay 0.5/0.8, text-only analysis 4.1/4.9, 64×64 PNG upload 0.7/0.9. Run `services/api/.venv/bin/python scripts/measure_demo.py`. These samples do not establish service capacity or an SLA |
| Demo rehearsal | Three automated browser walkthroughs completed with new synthetic cases. First saved to [video](demo/referral.webm). These were automated runs, not timed human presentations |

## Coverage boundaries

The unit and HTTP suites exercise authentication, cross-user incident/evidence isolation, MIME/signature/size rejection, relay scope/expiry/idempotence, CORS, concurrent Redis-compatible quotas, graph/analysis, report generation, contact consent, partner roles, cross-org isolation, withdrawal, signed callbacks, duplicate events, outbound signed retry, inactive-organization isolation, recovery of the delivery worker after a database outage and mock auto-ack. The two conditional defaults are the real Supabase anon-key gateway and a disposable PostgreSQL test. The latter ran separately with its prerequisites.

Live Twilio/Fast2SMS/SMTP delivery, remote Gemini, actual partner receipt, hosted Auth/Storage, issuer key rotation, production restore, carrier opt-out and sustained load need provisioned environments and operators. No Docker engine was available for Compose or a complete Supabase stack. Hosted GitHub Actions has not run the local commits. The ASGI route inventory checks missing and invalid bearer credentials on every protected core and intelligence operation. Valid flows are exercised by the functional suites. Every combination of roles, values and resource state has not been enumerated. Manual screen-reader, mobile OS, installed PWA, browser geolocation and full multitier escalation rehearsals are outstanding. The checked routes, actions and samples above define the scope of the local results.
