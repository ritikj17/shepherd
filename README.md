# SHEPHERD

A person can document an incident, verify uploaded images, and choose which details to share with a helpline case worker. The local demo follows a referral from consent to acknowledgement and withdrawal. It uses synthetic records and requires no provider credentials.

## Run the demo

From the repository root with Node 22, npm, Python 3.12 and Tesseract installed, run:

```sh
make bootstrap
make dev
make smoke
```

Open [the workspace](http://localhost:3000/login) and select **1-Click Demo Login**. The local API persona is `mock-user-demo`. In the [partner portal](http://localhost:3000/partner), **Enter as demo case worker** opens the synthetic partner view. Initial dependency installation requires network access. The seeded flow runs locally. Use only synthetic data on a demo installation. `make stop` stops the three owned processes.

```mermaid
flowchart LR
  Browser --> API[Core API]
  API --> Analysis[Local OCR and rules]
  API --> Records[(Memory or Supabase)]
  API --> Cases[(Consent and referral store)]
  Cases --> Worker[Delivery worker]
  Worker --> Partner[Mock or contracted HTTPS receiver]
  Portal[Case worker portal] --> API
```

## What you can demonstrate

| Area | Available in this checkout | Boundary |
|---|---|---|
| Incident record | Notes, image uploads, SHA-256 comparison, PDF with evidence index | Provenance and legal admissibility require independent assessment |
| ThreatLens and PatternGraph | Local OCR, rule-based indicators, explained links in the user's own incidents | Human review required. No validated measure of future harm |
| SafeCircle and Sentinel | Recipient consent, foreground journey updates, expiring relay, acknowledgement | Delivery is simulated in the demo. Browser suspension can interrupt tracking |
| Helpline | User-selected fields, reference, portal, case actions, revocation and access events | One configured organization. A real receiver requires a contract and staging validation |
| Device privacy | PIN lock, discreet mode, browser draft controls and SMS composer | A shared device may retain history, downloads and OS-level previews |

SHEPHERD is not an emergency service. Contact local emergency services directly for immediate danger. The proposed impact is a smaller disclosure and an observable handoff. Response times, safety outcomes and agency adoption have not been measured.

[Beginner walkthrough](docs/BEGINNER_WALKTHROUGH.md) · [Three-minute demo](docs/DEMO_SCRIPT.md) · [Live site](https://getshepherd.vercel.app) · [Environment and keys](docs/ENVIRONMENT.md) · [Documentation](docs/README.md)

![The synthetic case worker view after acknowledgement](docs/demo/case.png)

[Recorded referral walkthrough](docs/demo/referral.webm) · [Dashboard screenshot](docs/demo/dashboard.png)
