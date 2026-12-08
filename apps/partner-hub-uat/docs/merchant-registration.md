# Merchant registration revision

Scope: /merchant/ registration section, /merchant/register/, and their registration APIs only.

- Multipart registration persists the existing application and a related merchant_registration_details record in a D1 batch. Submission keys prevent duplicate records when retrying.
- Documents are optional until legal/operations confirms required types. The form lists examples: NIB/business permit, business NPWP, destination profile/brochure, and PIC appointment/authorization if represented. At most 3 PDF/JPEG/PNG files, 5 MB each, validated on client and server (including signatures). Files use private merchant-verification/ R2 keys. No public document-serving route was added.
- Referral and BD names are merchant-provided optional information, not trusted assignment or CRM access. Province/city combinations are validated against the bundled dataset.
- Geographic snapshot: https://wilayah.id/api/provinces.json and /api/regencies/{code}.json, source updated 2025-07-04; retrieved 2026-10-26. 38 provinces, 514 regencies/cities. Bundled to avoid runtime dependency on a third-party API.
- Email is now verified inline before submission via /api/merchants/email. A hashed, email-bound, single-use verification token is checked server-side; changing the email invalidates the verification. A unique verification challenge reference prevents reuse in concurrent submissions. Email verification uses RESEND_API_KEY plus MERCHANT_FROM_EMAIL (fallback: existing ETICKET_FROM_EMAIL). Configure a verified sender in Sites. No secrets are stored in source. Missing/failed email service shows a clear error and blocks a new application until email verification succeeds.
- OTP: 6 digits, hashed with random nonce, 10-minute expiry, 5 attempts per code, 60-second resend interval, at most 5 sends per email per 24 hours (atomic claim). Confirmed verification tokens expire after 24 hours. A successful form submission enters Menunggu review Admin; it does not create or activate a merchant account. The previous post-submission endpoint remains available for legacy pending applications.
- In-progress form/email verification state and files remain in page memory only. Reloading the page requires verification and document selection again; no uploaded documents or email tokens are persisted in browser storage.

## Integration follow-up (outside this scope)

1. Legal/operations: decide required document categories and retention policy.
2. Configure the email key and verified sender, then perform a real delivery/OTP UAT.
3. CMS Admin: authenticated document access, metadata display, enforce verified email before review/approval, approval and activation workflows. Existing CMS was not changed.
4. CRM BD: reconcile entered BD/referral values to authoritative IDs if needed.

## Verification

Build with the Sites build helper, then run `node scripts/test-merchant-registration.mjs`. The test runs the built Worker in isolated Miniflare D1/R2 with no email credentials, applies migrations, checks OTP confirmation, rejected unverified/changed emails, single-use verification tokens, upload/persistence, bad region/file rejection, and duplicate retries. No production records or actual email sends are used.

Full TypeScript check currently reports pre-existing errors in app/api/destinations/route.ts and app/api/validation/route.ts; no changes were made to those out-of-scope modules. Build passes. Browser preview was unreachable (connection refused), so visual mobile QA remains unverified.
