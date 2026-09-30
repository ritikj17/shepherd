# Operating SHEPHERD

## Local demonstration

Run `make bootstrap && make dev` in a synthetic checkout. Bootstrap writes private demo configuration and selects local adapters. Keep production configuration in a separate deployment. Web listens at localhost:3000, core at :8000 and intelligence at :8001. `make smoke` verifies the workflow. `make stop` stops processes recorded by this checkout. Logs and process metadata are in the ignored `.shepherd/` directory. `make seed` uses the app API. `make reset` restarts the default memory demo. A file-backed partner store survives a restart.

Use `make lint`, `make test` and `make build` for local gates. Native database checks require PostgreSQL utilities and PostgREST. A clean Ubuntu browser runner may require `npx playwright install --with-deps chromium` in apps/web. The portable demo configuration is also described by `docker-compose.yml`. Docker deployment was unavailable on the verification host.

## Persistent staging

1. Provision a dedicated Supabase project, private buckets, PostgreSQL and Redis. Restrict ingress to the web and core API. Keep the intelligence service private. Back up the database and object stores before applying migrations in filename order. Test restore on a separate project.
2. Set core `APP_ENV=staging`, `ALLOW_MOCK_AUTH=false`, `USE_IN_MEMORY_ADAPTER=false`, explicit `CORS_ORIGINS`, `APP_PUBLIC_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWKS_URL` or the appropriate verification configuration, `SUPABASE_JWT_ISSUER`, `SUPABASE_JWT_AUDIENCE=authenticated`, and `REDIS_URL`. Set `AI_SERVICE_URL` and the same high-entropy `AI_SERVICE_TOKEN` on both services. Configure `APP_ENV` on intelligence. Begin with external AI and paid messaging disabled.
3. Build the web app with its public core URL, Supabase URL and anon key. Set `NEXT_PUBLIC_DEMO_MODE=false` and `NEXT_PUBLIC_USE_MOCK_API=false`. Set the account redirect allowlist to the exact staging confirmation and recovery callback URLs. Verify sign-up, recovery, sign-out and account purge with synthetic identities.
4. Configure partner credentials and durable storage, issue staff roles, synchronize clocks and exercise synthetic cases before permitting external traffic. At ingress enforce upload size and rate limits, including direct PostgREST RPC routes. Configure HTTPS, log redaction and alerting without evidence bytes, relay URLs, addresses or tokens. [Provider setup](PARTNER_INTEGRATION.md)
5. Monitor health, readiness, delivery failures, quota errors, worker latency, disk and database capacity. Readiness is a limited application signal. Use a synthetic workflow to verify actual downstream availability. Monitor a successful worker heartbeat or synthetic receipt. On a database error the delivery worker retries after five seconds and readiness returns HTTP 503 with partner_delivery set to unavailable. Restore database access and reconcile queued cases after readiness recovers. The missed-check-in sweep uses an authenticated endpoint and requires scheduling for unattended operation. Maintain an operator capable of phoning the receiving organization under the agreed fallback.

## Failure and recovery

For a delivery outage pause intake, identify queued and failed referrals by reference, and reconcile receipt with the partner before any replay. Reuse the original idempotency key and check current consent. Keep withdrawn cases out of retries. Revoke compromised roles and tokens, rotate both transport secrets with the receiving party and record the incident through the agreed channel.

For rollback, stop new writes, preserve logs and the affected release identifier, and return to a previously tested application build compatible with the schema. Avoid blind reverse migrations on a live database. In an isolated target restore database, Auth state, private objects and partner history to consistent recovery points. Reapply deletions and revocations that occurred after the snapshot before opening access. Compare evidence hashes, validate owner and partner isolation, and test a signed round trip with synthetic data. Backup recovery times remain unmeasured.
