# Contributing

Use synthetic records and Node 22/Python 3.12. Run `make bootstrap` in a local demo checkout. Keep user data, environment files, credentials, relay links and logs out of commits. Changes to a data boundary should include a regression covering owner, recipient or organization scope and failure behavior.

Run `make lint test build smoke` before submitting. Describe which adapters ran and identify integrations that require an account or infrastructure. Document changes to consent, provider payloads and migrations in the relevant guide. Report sensitive findings privately using the [security policy](SECURITY.md).
