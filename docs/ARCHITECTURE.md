# Deployment and trust boundaries

```mermaid
flowchart TD
  U[Owner browser] --> W[Next.js UI and session guard]
  P[Partner browser] --> W
  W --> C[FastAPI core on 8000]
  C --> I[Private FastAPI intelligence on 8001]
  I --> OCR[Tesseract and local rules]
  I -. deployment and user consent .-> G[Optional Gemini]
  C --> S[Supabase Auth / PostgREST / private Storage]
  C --> R[(Redis limits)]
  C --> D[(Partner PostgreSQL)]
  D --> C
  C --> N[Notification provider]
  C --> H[Signed partner delivery]
  H --> C
```

The browser also calls the core API directly with its bearer token. Core verifies identity and scopes queries to the owner or validated parent. Supabase service credentials and the intelligence service token stay server-side. Browser Supabase configuration disables demo login. The relay is a separate, possession-based endpoint with a four-hour lifetime. Partner authorization comes from signed application metadata and current consent. Partner tables deny direct client access.

In the local profile, memory replaces core storage, SQLite holds referral rows, process counters replace Redis, and recipient notifications and partner acknowledgements are simulated. The browser still reaches both backend services through the normal API. Restarting the default demo clears its records. PostgreSQL migrations and native integration tests exercise persistence separately. [Validation](TEST_REPORT.md)

The referral queue and consent share a transaction boundary. A worker serializes revocation with outbound delivery and records its result. Current PostgreSQL serialization uses a global advisory lock. Validate throughput and downstream deduplication before enabling multiple workers. PDF creation, email, browser geolocation and external AI cross distinct boundaries. [Data map](PRIVACY.md)
