# Your first SHEPHERD walkthrough

Use a fictional case and a test mailbox. The public app runs at [getshepherd.vercel.app](https://getshepherd.vercel.app). To explore the mock partner and trusted-contact flows, use the [local demo instructions](../README.md). SHEPHERD is an informational tool. For immediate danger, use your local emergency services.

## Start with one fictional case

1. From the landing page choose **Open SHEPHERD**. On the sign-in screen choose **Create an account**, complete the signup form and open the confirmation email. Sign in. If you already have a test account, go straight to sign-in.
2. On **Dashboard**, find **Incidents** and choose **New incident**. Enter **Repeated unwanted messages after a community workshop** with category **General harassment**. Use a past date and the fictional location **Cloudberry Community Centre**. For the description, enter “A fictional sender continued to send messages after being asked to stop. This is a test record.”
3. Open **Evidence Vault**, select that incident, upload a small PNG you made for testing, then choose **Verify hash**. **Matches recorded reference** means the downloaded or stored bytes match the recorded digest. If you have the original and a digest from another report, the [public verifier](https://getshepherd.vercel.app/verify) performs that comparison locally in your browser.
4. Open **ThreatLens**, select the same incident, include the description and optionally select the sample image. Choose **Run analysis**. Read the classification, review priority and limitations. Leave both Gemini checkboxes off for local analysis.
5. Open **PatternGraph** (Patterns). A single incident may have zero relationships. Add a second synthetic record with similar text and category, select the first incident again, and inspect any explanations for the suggested links.
6. Open **JusticeBridge**, select your incident and include the evidence index and analysis. Choose **Generate report** → **Download report**. Open the new PDF and compare its analysis against ThreatLens. The QR opens the local file-verification page.

## Try safety controls

7. In **SafeCircle**, **Add contact** creates an invitation. An actual recipient must accept before alerts are enabled. The public deployment uses mock delivery. In the local demo, follow the simulated recipient invitation, choose **Accept alerts**, return to SafeCircle, set a future deadline, consent, and choose **Start safety session**. Use **I’m safe — check in** to finish. The same invitation also lets the recipient opt out.
8. In **Sentinel**, use the local **Interactive Demo Simulator** for normal, detour and distress scenarios. The detour asks you to confirm you are safe. The distress scenario creates an expiring relay and simulates acknowledgement. On a real foreground journey, set a destination and expected arrival, choose who may receive an alert and grant browser location only if desired. You can pause, resume or end the journey. Browser suspension interrupts monitoring.
9. In the local demo, open the incident and expand **Refer to a helpline**. Share only **category**, check consent, send, and copy the reference. Open **Partner portal** and choose **Enter as demo case worker**. Find the reference, acknowledge it, and review the case history. Return to the incident to see status and revoke access. The public deployment has referrals disabled.

## Explore Settings and offline behavior

10. **Profile** saves your display name. **Privacy and data handling** explains evidence and analysis. **Local preferences** apply to this browser. **Device privacy** controls language for the safety actions, Dark theme, discreet branding, and separate regular and duress PINs. Enable one preference at a time, then choose **Save device preferences**. Test your regular PIN on synthetic data first.
11. **Your data** exports account records as JSON. Keep the file private. Use account deletion only with a disposable test account because it requests removal of its data. Use **Sign out** to end the current session, or the all-devices option to revoke sessions globally.
12. **Offline** preserves a local incident draft and can offer an SMS draft for you to send manually. Analysis, hosted storage and remote delivery need connectivity. Compatible browsers may offer app installation once per browser profile and site. Dismissing the offer keeps it dismissed while the browser retains the site setting.

See the [operations runbook](RUNBOOK.md) for hosted prerequisites. Use confirmation and recovery emails only after verifying that Supabase redirects to the public website.


## Map providers and live delivery

The default map uses OpenStreetMap tiles and Photon place search. Both services are best effort. Selecting a result attaches coordinates to the journey. Typing a name is enough to record a journey, and route deviation requires coordinates. Destination queries go to the place provider. Map requests reveal the visible area to the tile provider. For higher usage, configure a supported tile service and set `NEXT_PUBLIC_PHOTON_URL` to an operated Photon endpoint before rebuilding. Google Maps is not required for this setup.

To share a real relay, start a journey, choose whether to include the last recorded position, and trigger Silent Assist only with a consenting test recipient during rehearsal. Copy the generated link and open it in another browser to acknowledge it. The recipient link is valid for four hours. The hosted app uses mock delivery. To enable SMS or email, configure the relevant provider in the API environment and verify both the contact invitation and alert end to end. Real helpline referral requires a contracted receiving organization and signed endpoint. See the [runbook](RUNBOOK.md) and [partner guide](PARTNER_INTEGRATION.md).
