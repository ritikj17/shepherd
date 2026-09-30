# Processing incident data

The default demo uses local Tesseract and deterministic text and risk rules. PatternGraph compares a limited set of the owner's incidents and explains its links. Scores describe rule output. They do not establish intent, identity, guilt, future danger or a calibrated probability.

Text and image processing by Gemini have separate deployment settings and request consent. Leave `ALLOW_EXTERNAL_AI=false`, `ALLOW_EXTERNAL_IMAGE_AI=false` and `GEMINI_API_KEY` empty for local-only processing. Review the consent control before each analysis. Selecting an incident for local analysis is insufficient authorization for remote processing. The intelligence service emits an authorization log when external processing is permitted. A durable user-facing AI consent history and independent review of provider retention are outstanding.

Image quality, missing language packs, transcription errors and limited keyword coverage can change the result. OCR work is bounded by item and timeout limits. A qualified human should check source material before making a decision. No accuracy, fairness or response-time validation with a representative pilot population has been completed. [Validation](TEST_REPORT.md)
