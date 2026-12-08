# Merchant approval

Admin: `/admin/` → Pendaftaran Merchant. Merchant follow-up: `/merchant/application/`.

The existing Admin identity allowlist protects review APIs and document downloads. No new reviewer roles or audience changes are introduced. Document endpoints resolve the R2 key from the selected application, require Admin authorization, force attachment download, and disable caching. Existing destination media routes do not expose verification documents.

Email verification and approval remain independent. Approval requires verified email and atomically creates one active merchant account, the review result, and audit record. Existing merchant email conflicts require manual review rather than silently linking accounts. Initial account password is random and undisclosed; the applicant sets their own password through their application access token. An applicant can recover access through a single-use verified-email challenge; this rotates the old application token. Recovery selects the most recent registration for that email. Registration access is stored on the applicant's current browser; do not share it.

Revision requests and rejection require notes. Only applications awaiting review can be reviewed. Only applications requiring correction can be resubmitted. Merchant corrections cover business, PIC, WhatsApp, province/city, description, referral and documents. Email changes require contacting EasyTicket to avoid retaining verification for a changed email. Files are PDF/JPEG/PNG, validated by MIME and signature; up to three files at 5 MB each. Old documents may be kept or replaced; previous R2 objects are retained for administrative recovery. Marketing/BD is never a required public field and incoming values are ignored.

Reviews store action, note, actor, server timestamp and email submission status. Resend failures do not roll back approval. Admin may retry a failed notification with the same idempotency key. Accepted by Resend is displayed distinctly from delivered.

## Integration remaining

Production environment inspected on 26 October 2026 contains Admin identity configuration only. Configure `RESEND_API_KEY` and `MERCHANT_FROM_EMAIL` (or existing `ETICKET_FROM_EMAIL`) using a verified Resend sending domain. No test messages were sent to real recipients. Configure verified delivery/bounce webhooks separately if delivery tracking is required; current status only records API acceptance. OTP-based cross-device recovery needs the same email configuration. No sender/key was invented or placed in browser code.

## Verification

`node scripts/test-merchant-approval.mjs`: isolated Miniflare D1/R2 fixtures, no production merchant data. Covers authorization, protected document download, fields, mandatory review notes, correction with valid/invalid document, resubmission guard, verified-email activation guard, single activation, audit identity/time, missing email integration, merchant password setup/login, single-use access recovery, old-token invalidation.

`node scripts/test-merchant-registration.mjs`: existing registration and OTP regression, including removal of Marketing/BD input persistence.

Production build passed. TypeScript check has pre-existing errors in `app/api/destinations/route.ts` and `app/api/validation/route.ts`; no remaining errors in the changed approval modules. Responsive styles preserve the existing Admin appearance and collapse list/detail and detail fields into one column on narrow screens. Visual desktop/mobile QA is unverified: managed preview reports running, but the supplied browser preview URL returns connection refused. No browser routing workaround was used.
