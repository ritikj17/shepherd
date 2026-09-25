# SHEPHERD web application

The Next.js frontend connects an incident owner, a trusted contact and a helpline case worker to the core API. Open the repository root and run `make bootstrap && make dev` for the complete demo. Open `http://localhost:3000/login` and select **1-Click Demo Login**. [Setup and demo](../../README.md)

## Profiles

The local demo explicitly enables `NEXT_PUBLIC_DEMO_MODE`, leaves Supabase public settings empty and uses `NEXT_PUBLIC_USE_MOCK_API=false` so requests reach the core and intelligence services. A signed, HttpOnly cookie gates the demo workspace. The separate browser-only mock adapter has narrower feature coverage. For a persistent deployment set the core API base URL, configure Supabase URL and anon key, disable both demo and mock flags, and rebuild the web app. Keep all service credentials in their owning backend.

## Entry points

The landing page describes the service. The dashboard links to incidents, Evidence Vault, ThreatLens, PatternGraph, SafeCircle, Sentinel, JusticeBridge and Settings. The presentation is at `/presentation`. The scoped partner portal is at `/partner`. A recipient opens a specific `/relay/{token}` link or a contact invitation. The public `/verify` page compares a file with a report digest locally.

## Development checks

Use npm with Node 22. `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` run the frontend checks. From the repository root, `make e2e` starts the local stack and runs Playwright and axe. The worker caches the public offline shell and assets. Browser geolocation depends on permission and an active tab. [Verified coverage](../../docs/TEST_REPORT.md) · [Privacy](../../docs/PRIVACY.md)
