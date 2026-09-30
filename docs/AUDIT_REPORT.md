# Hardening audit, 2 December 2026

**Release decision:** the credential-free demo is reproducible. Live enrollment remains gated on partner acceptance, hosted identity/storage validation, operational monitoring and data governance. Baseline web lint failed with 17 errors; 54 web, 60 API and 16 intelligence tests passed. The baseline review counted 8 P0, 23 P1 and 12 P2. These are historical finding counts, not counts of unresolved vulnerabilities. Current checks and their limits are listed below. [Build evidence](BUILD_LOG.md) · [Test coverage](TEST_REPORT.md)

## Eight P0 findings

| Finding and impact | Implementation evidence | Status and limits |
|---|---|---|
| 1. Broad relay policies exposed people and positions | `supabase/migrations/202612020001_relay_scope.sql:2` drops policies, revokes table access and scopes RPC access to the presented token | Native PostgreSQL checked anon and authenticated table privileges. Hosted gateway configuration is outstanding |
| 2. Restart discarded Sentinel records | `services/api/app/sentinel/supabase.py:11` and `tests/test_postgres.py:14` under services/api | New repository instance reads previously persisted state through PostgREST. Default demo stays in memory |
| 3. Expired links accepted reads and acknowledgements | `supabase/migrations/202612020001_relay_scope.sql:12` and `services/api/tests/test_hardening.py:39` | HTTP 410 verified. First acknowledgement is preserved. Browser-only synthetic adapter rejects missing and expired links |
| 4. Demo login bypassed identity checks | `apps/web/lib/auth/demo-cookie.ts:3`, `apps/web/proxy.ts:54`, `services/api/app/auth/verifier.py:25` | Forged-cookie browser check and backend environment matrix passed. The simulator requires synthetic readiness and the backend rejects demo actions with live providers. Hosted login remains a staging check |
| 5. Third-party AI could receive text or images without permission | `services/intelligence/app/api/__init__.py:34`, `services/intelligence/app/ocr/ocr.py:134` | Text and image authorization tested independently. Deployment and request permission required. Operational consent logs lack enforced archival retention |
| 6. Published map credential and configuration route | `apps/web/.env.example`, `apps/web/components/dashboard/safe-route-navigator.tsx`, `.github/workflows/ci.yml` | Route and embedded key removed. Repository and history scan passed with one exact historical test-fixture exception. Rotation of the old provider credential requires its owner |
| 7. Oversized requests could consume unbounded memory | `services/api/app/core/boundary.py:33`, `services/api/tests/test_evidence.py:247` | Pre-parser stream cap and supported signatures tested, including oversized chunked input. Configure a matching limit at the deployment ingress |
| 8. Unbounded sensitive requests and paid sends | `services/api/app/core/limits.py:20`, `services/api/app/notifications/provider.py:65` | Fixed-window limits, retry header and concurrent shared-counter test passed. Estimates cannot constrain carrier-side pricing. Identity provider and direct database gateway need their own limits |

## P1 disposition

| Prior finding | Fix or explicit deferral |
|---|---|
| 1–2. Demo labeling and inflated claims | Restored demo labels and restricted simulator requests to the synthetic configuration. Landing page, current presentation, README, feature explanation and map copy describe simulated notifications, illustrative routes and informational reports. Legacy binary deck and historical reviews are superseded |
| 3–5. Empty graph, unbounded OCR and weak service token | Implemented deterministic graph links, moved OCR off the event loop, bounded items and OCR time, hardened service-token verification. Independent review of classifier accuracy remains open |
| 6. Email unreachable | SMTP TLS provider available. A live operator mailbox and approved recipient are required for delivery verification |
| 7–8. Routing and false deviation alarms | Marked examples synthetic and widened the foreground straight-line deviation heuristic. No route-safety guarantee or validated street network |
| 9–10. HTTP headers and CORS | Added CSP Report-Only and HSTS. Staging and production require explicit origins; CORS origin regression passed. Enforcing CSP requires testing the deployment |
| 11. Service-role access | User, parent and organization isolation have regression tests. An invariant covering every service-role query and a least-privilege deployment credential review are deferred until the production schema/roles are fixed |
| 12–13. Packaging, migrations, seed | npm and Python locks, runtime pins, Dockerfiles, workflows, grants migrations and HTTP seed. Kept historic migrations intact for existing installs. Native DB was rebuilt; Docker engine unavailable |
| 14. Observability | Request IDs, readiness and case-event audit implemented. Remote tracing, operator alerts, log retention and response rota require an operator and a provisioned monitoring destination |
| 15. Purge and export | Owner metadata export, evidence deletion and account purge exercised locally. Full hosted Auth/Storage purge and backup propagation require staging validation |
| 16–18. Map disclosure, redirect and location lifecycle | Configurable geocoder, explicit map actions, validated internal return path and foreground disclosure. Native background tracking requires OS permissions, lifecycle and battery tests on real devices |
| 19. Localization and accessibility | Four-language safety controls and automated axe checks. Whole-app translation, RTL/manual assistive technology testing and independent WCAG review remain open |
| 20–22. Identifying copy, mock issuance and profile creation | Removed identifying notification copy, constrained mock identity and added signup profile trigger. Validate the complete hosted signup and recovery mail loop |
| 23. Mixed package tools | Uses npm lock and Node 22. Removed obsolete pnpm workspace file. Remaining lint warnings and unused-export review are maintenance work |

## Product coverage

| Area | Demonstrable now | Deferred or operational dependency |
|---|---|---|
| Identity and incidents | Demo login, CRUD, scoped ownership, drafts; hosted auth code and recovery route | Real mailbox, identity provider and refresh/recovery rehearsal |
| Evidence and reports | Supported images, camera picker, stored digest comparison, PDF manifest and QR to local verifier | Audio capture is a device download. Custodian worksheet requires legal review |
| Analysis and graph | OCR, bounded deterministic analysis, explained links, separate optional external controls | Empirical accuracy/fairness, live provider and longitudinal outcome studies |
| Contacts and journeys | Double opt-in, check-ins, foreground pings, selected recipients, expiring relay and acknowledgement | Immediate multi-contact delivery is implemented. Delayed escalation needs a durable dispatch schedule and an agreed acknowledgement policy; inbound carrier STOP and verified delivery need a configured receiver. Native background tracking needs a device implementation |
| Device and offline controls | Quick Exit, PIN, duress request, discreet title, local SMS composer, device preferences, offline draft, update/install prompts and tour | Browser cannot clear OS history or guarantee background alerts; hardware and installed-PWA field validation |
| Partner | Signed delivery and callback, org and role scope, revocation, status, audited portal | One configured organization; no real agency receipt, raw evidence sharing or evidence grant URLs |

## Ten remaining pilot risks

1. An unrotated historical provider credential may still be usable.
2. Hosted Auth, mailbox recovery, private bucket access and erasure need an integrated test.
3. A privileged service key can bypass database RLS. Review key boundaries and queries independently.
4. HTTPS acceptance by a receiver does not establish staffed follow-up. Contract and test the handoff.
5. Notifications can fail, duplicate or be delayed. Reconcile with the provider and prove retry and opt-out behavior.
6. Browser suspension interrupts live location. Keep foreground requirements visible.
7. A copied relay remains usable until expiry; a recipient can copy information before revocation.
8. Agree retention for primary data, partner copies and backups. Test restore and post-restore revocation.
9. Case delivery holds the database transaction during outbound I/O. Test production-scale concurrency.
10. Shared-device exposure, accessibility and language comprehension require participatory field testing.

## Existing strengths

The original incident/evidence APIs already applied ownership checks and tested misleading MIME headers. SHA-256 verification rereads the stored bytes. Informational PDFs, local rules and in-memory adapters permit a meaningful offline rehearsal after dependencies are installed. These properties were preserved and exercised through HTTP and browser tests. [Results and remaining coverage](TEST_REPORT.md)
