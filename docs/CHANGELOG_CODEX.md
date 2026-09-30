# Hardening checkpoint

Branch `codex/autonomous-hardening`. The first checkpoint was reconstructed on 2 December 2026 from commit `b1a8561`, the working tree and the observed command outputs. No earlier phase-completion ledger existed.

| Workstream | Verified checkpoint |
|---|---|
| Baseline | 54 web, 60 API and 16 intelligence tests passed before edits. Web lint reported 17 errors. |
| Core hardening | Relay expiry, scope, idempotent acknowledgement, external AI consent, mock-auth gating, bounded uploads and quota enforcement implemented. Backend foundation committed in b1a8561. |
| Persistence | A disposable PostgreSQL 16 and PostgREST run applied the full migration chain, reran the hardening migrations and passed both the Sentinel restart and partner lifecycle tests. Supabase hosted Auth and Storage are separate integrations. |
| Mock referral | A real HTTP smoke run and the browser referral test exercised user consent, a partner acknowledgement and user-visible status. Browser revocation passed. |
| Local demo | Three loopback services, seeded incident, uploaded PNG, hash verification, local analysis, Sentinel ping, relay, PDF and referral all passed in the initial run. |
| Web | Production webpack build succeeded. Login, incident form, relay and partner axe checks passed on the second browser run. Dashboard had two status-badge contrast failures. |

Remaining acceptance work includes the dashboard contrast recheck, clean-clone gate, final security and test reports, deployment documentation and explicit pilot limitations. Individual checkpoints above should be preserved as later changes are verified.

## Verified continuation

Corrected the dashboard risk and status badge contrast. All seven Playwright checks passed, with no serious or critical axe violations on the five tested pages. The native PostgreSQL/PostgREST suite passed both tests after applying recipient consent and rerunning the hardening migrations. The demo now requires an owner confirmation and a separate recipient decision before notification. Added account data export, purge, device safety preferences, a partner portal and a scope-limited mock reset.

## Product verification and operator handoff

Closed the clean-clone gate for the first saved demo checkpoint. Added a local evidence comparison page, a QR in the PDF manifest, device-local audio download, camera upload and hash comparison, a browser-tested case lifecycle, a three-step tour, password recovery callback and a rehearsal recording. Added privacy, threat model, audit, test, integration, government readiness, deployment and rollback guides. Local checks now include a real Redis-compatible quota test, independent image consent, signed outbound retry, keyboard/device controls and native database migration replay. External provider approval, hosted CI, hosted identity/storage and pilot operational acceptance remain open. [Build evidence](BUILD_LOG.md) · [Test report](TEST_REPORT.md)

## Final verified checkpoint — 2 December 2026

Code through `fab4db7` passed clean-clone bootstrap, lint/typecheck, production build, all locally available test targets and the full HTTP smoke. Counts were 56 web, 73 core, 23 intelligence, 13 browser and 3 native integration tests. Two conditional checks were skipped in the default API run. Added protected-route credential coverage, a demo-only simulator guard, a working deviation drill, inactive-organization isolation and partner worker recovery after transient database failure. The browser run now covers image and incident CRUD, safety check-in and opt-out, analysis consent, graph/PDF, PIN, relay expiry and partner withdrawal. Handoff documents distinguish synthetic rehearsal from live pilot acceptance. Docker Compose, hosted CI, hosted Auth/Storage, live providers, production retention and phased contact escalation remain outstanding. [Release results](TEST_REPORT.md)
