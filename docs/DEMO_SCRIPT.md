# Three-minute walkthrough

Use synthetic records throughout. Start with `make bootstrap && make dev`. Run `make smoke` before presenting. Keep the workspace and partner portal in separate browser tabs.

| Elapsed | Presenter action | What to show |
|---|---|---|
| 0:00–0:25 | Open `http://localhost:3000/login`. Select **1-Click Demo Login**, then **Incidents**. | Open **Sample journey to the library**. Identify the demo banner and the incident owner. |
| 0:25–1:00 | Visit Evidence Vault and JusticeBridge for the seeded incident. | The uploaded PNG has a recorded digest. The report includes a downloadable evidence index. A matching digest means the bytes match. |
| 1:00–1:40 | In the incident detail open **Refer to a helpline**. Keep the category selection, check the consent box and select **Send referral**. | Read the reference code. Show exactly which fields the user authorized. |
| 1:40–2:20 | Visit `/partner`, select **Enter as demo case worker**, search by reference and open the case. Select **Acknowledge** if it is still sent. | A simulated receipt may already appear after 30 seconds. Show the timeline and audit events. |
| 2:20–2:45 | Return to the incident, refresh, reopen the referral and select **Revoke sharing**. | The owner sees the updated status. The partner loses future access to that referral. |
| 2:45–3:00 | Open `/presentation` to the pilot proposal. | A contracted agency owns the follow-up. The demo contacted no public authority. |

For an offline presentation, install dependencies in advance. If the browser is unavailable, use the saved walkthrough in this directory and the step-by-step output of `make smoke`. If a mock token expired, start a new synthetic alert. `make reset` restarts and seeds the default memory profile.

[Recorded synthetic referral](demo/referral.webm) · [Dashboard screenshot](demo/dashboard.png) · [Case worker screenshot](demo/case.png)
