# Data and user control

| Data | Where it goes | Access and removal |
|---|---|---|
| Incident text and uploaded images | Core API, private evidence storage in persistent mode | Owner-scoped access, evidence deletion, account purge |
| Image digests, analysis, PDF and timeline | Application database and report storage | Owner can export metadata, download a PDF and delete the account. Previously downloaded files remain with their holders |
| Position and trusted contact address | Safety database and selected notification provider | Foreground location permission and contact opt-in. Relay holders may see the shared position until expiry. Expiry restricts access and does not purge stored history |
| Referral fields | Case database and configured recipient | Only the user's selected fields, current consent and authorized organization. Withdrawal clears the shared snapshot and removes partner access |
| Consent and case access events | Partner database | Scope, time, actor and status retained with the case. A previously delivered copy is subject to the recipient's retention agreement |
| Device PIN verifier, preferences and drafts | Browser storage | Device-specific. Drafts can be cleared from the draft form. Device history, downloads and backups need separate controls |
| Optional external processing | Gemini, tile provider, configured geocoder, SMS or email transport depending on feature | Deployment configuration and applicable user choices govern disclosure. Tile requests reveal viewport and network metadata. Opening an external map discloses coordinates to that service |

Settings provides owner metadata export and confirmed account deletion. Removal from hosted Auth, Storage, application databases, backups and partner-held copies must be validated together with the operator before enrolling real users. The demo resets on core process restart. Production has no universal automatic retention schedule. Agree separate durations for evidence, positions, access events, backups and partner copies, identify who implements each purge, and rehearse retrieval and deletion requests.

The proposed operator must publish its identity, grievance contact, processors, hosting regions, purpose notices and retention policy in the relevant languages. Avoid entering personal information into demo fixtures, issue trackers, screenshots or operational logs. [Partner agreement](PARTNER_INTEGRATION.md)
