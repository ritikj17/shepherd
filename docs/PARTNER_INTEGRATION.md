# Helpline partner integration

An incident owner can refer selected details to one configured organization. A case worker acknowledges receipt, records review and closes the case. SHEPHERD has no operating agreement or dispatch connection with an official 181 service, one-stop centre or police agency. The receiving organization determines follow-up and any onward referral under its own procedures. [Government description of Women Helpline](https://www.spniwcd.wcd.gov.in/help/faqs)

```mermaid
sequenceDiagram
    participant U as Incident owner
    participant C as Core API
    participant D as Consent and case store
    participant H as Partner receiver
    participant P as Case worker
    U->>C: Selected fields, consent and Idempotency-Key
    C->>D: Save consent, referral, queue item and event
    C-->>U: Reference and status
    C->>H: Signed JSON with stable delivery key
    H->>C: Signed status callback with event ID
    P->>C: Read or update within assigned organization
    C->>D: Verify consent and record access/action
    U->>C: Revoke
    C->>D: Clear shared fields and stop delivery
```

## Contract

All paths below start with `/api/v1`. An authenticated owner calls `POST /integrations/helpline/referrals` with an `Idempotency-Key`. Generate a new key for a new decision and reuse it only for retries of the same body.

```json
{"incident_id":"11111111-1111-4111-8111-111111111111","organization_id":"helpline-demo","consent_confirmed":true,"fields":["category","timestamp"]}
```

The allowlist also supports `summary`, `region` and `contact_preference`. For any of those fields, supply the selected value and `"confirmation":"SHARE"`. Case creation returns HTTP 201, UUID, display reference, status, delivery state, consent and user-visible events. List using `GET /integrations/helpline/referrals` with optional `incident_id`. Withdraw using `POST /integrations/helpline/referrals/{id}/revoke`. Raw files, coordinates and full incident text are outside the referral contract. A previously received copy is subject to the partner agreement.

The worker posts UTF-8 JSON containing `id`, `reference_code`, `organization_id` and `shared_fields`. It sends `Authorization: Bearer …`, `Idempotency-Key` equal to the referral UUID, `X-Timestamp` in whole Unix seconds and `X-Signature`. Deduplicate by key before side effects, including after a timeout following successful receipt. Return 2xx on accepted delivery. Up to five attempts use exponential delays starting at two seconds. A failed final attempt is recorded. Receipt of the HTTP payload and worker acknowledgement are separate events.

For callbacks POST `/integrations/helpline/webhooks/status`. Example body:

```json
{"event_id":"22222222-2222-4222-8222-222222222222","referral_id":"33333333-3333-4333-8333-333333333333","status":"acknowledged"}
```

Compute the lowercase signature on the exact transmitted bytes, using a different secret in each direction:

```python
import hashlib, hmac, json, time
body = json.dumps(event, separators=(",", ":")).encode("utf-8")
timestamp = str(int(time.time()))
signature = hmac.new(secret.encode(), timestamp.encode() + b"." + body, hashlib.sha256).hexdigest()
headers = {"Content-Type": "application/json", "X-Timestamp": timestamp, "X-Signature": signature}
```

Callbacks allow a five-minute clock difference. Keep the event ID stable when retrying. HTTP 401 signals bad credentials, time or signature. HTTP 403 means insufficient role, 404 means unavailable or outside scope, 409 means a replay, conflicting idempotency key or invalid transition, 422 means invalid input, and 429 includes a retry interval. Inspect the error before interpreting 409 as an earlier success. Allowed progress is sent to acknowledged or declined, acknowledged to in review or closed, and in review to closed. Revocation supersedes future partner access.

Portal reads `GET /partner/cases` (search, status, limit, offset), `/{id}`, and `/{id}/audit`. Case workers and admins may POST `/{id}/acknowledge`, `/{id}/notes` with a note, and `/{id}/close`. Viewers have read access. Provision signed Supabase `app_metadata.partner_org_id` and `app_metadata.partner_role` server-side. Successful list results, detail views, audit reads and updates generate events. Audit reads include the recorded actor identifier. Deactivating an organization blocks portal access and queued delivery. Audit rows are application records accessible to database administrators.

## Switch a contracted sandbox receiver on

Use the regular persistent deployment described in the runbook. Set the following core API environment values through its secret manager. Angle brackets denote partner-supplied values.

```dotenv
HELPLINE_ENABLED=true
PARTNER_PORTAL_ENABLED=true
HELPLINE_ORG_ID=<partner-id>
HELPLINE_ORGANIZATION_NAME=<partner-approved-name>
HELPLINE_PROVIDER=webhook
HELPLINE_WEBHOOK_URL=<partner-https-url>
HELPLINE_API_KEY=<outbound-bearer-credential>
HELPLINE_HMAC_SECRET=<outbound-secret-at-least-32-characters>
PARTNER_WEBHOOK_SECRET=<different-inbound-secret-at-least-32-characters>
PARTNER_DATABASE_URL=<postgresql-dsn>
REDIS_URL=<shared-redis-url>
```

For the generic government receiver set `HELPLINE_PROVIDER=government`, `GOV_CASE_API_URL` and `GOV_CASE_API_KEY` in place of the webhook URL and bearer key. Both HMAC secrets still apply. Set `NEXT_PUBLIC_PARTNER_PORTAL_ENABLED=true` on the web build. The mock provider is deliberately selected for local rehearsals. The government adapter uses the same generic JSON contract. An agency with another protocol needs a reviewed translation layer.

Before live enrollment, verify the receiver's HTTPS identity, round-trip signed acknowledgements, downstream deduplication, clock synchronization, role provisioning and revocation, secret rotation, queue failure handling, backup recovery and the partner's deletion workflow. Agree on purpose, allowed fields, named roles, geography, hours, handoff and escalation, response expectations, retention, onward disclosure, breach contacts, audit rights and termination in an MOU. Record approvals and a successful synthetic exercise with both operators. [Runbook](RUNBOOK.md) · [Pilot gates](GOVERNMENT_READINESS.md)
