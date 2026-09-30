# Security model

A person with a shared device, a leaked relay link, an overprivileged worker or a compromised provider could expose incident information. A bearer of a valid relay can read its limited payload and acknowledge it. Acknowledgement cannot prove the real-world identity or arrival of a responder. Browser PIN and quick exit reduce casual exposure on an open device. Browser history, screenshots, malware and operating-system previews remain outside their control.

| Boundary | Control | Operational requirement |
|---|---|---|
| Identity | Verified Supabase token, signed application metadata, explicit local-only mock mode | Restrict role provisioning and review membership changes |
| Storage | Private buckets, ownership filters, token-scoped RPC, expiry and atomic acknowledgement | Isolate service-role credentials, validate bucket access and rehearse restoration |
| Input and cost | Body limit before multipart parsing, supported types, byte signatures, local/Redis limits and estimated SMS budget | Configure ingress limits and provider-side spending limits. Reconcile actual carrier charges |
| Partner | Selected data, consent, HMAC, replay protection, role restrictions, audited reads and actions | Bind secrets to one organization, rotate them, monitor failed deliveries and review audit access |
| Web | Server-signed demo cookie, validated return path, CSP reporting policy, HSTS | Serve HTTPS and test CSP enforcement against the deployed configuration |
| Operations | Request correlation, readiness probes, dependency and secret scans | Scrub sensitive paths, avoid logging relay tokens and bind alerts to staffed responders |

The historical CARTO credential requires owner-side rotation. A clean scanner cannot establish revocation. The local system has no independent penetration, insider-abuse, accessibility or disaster-recovery certification. [Findings](AUDIT_REPORT.md) · [Private reporting](../SECURITY.md)
