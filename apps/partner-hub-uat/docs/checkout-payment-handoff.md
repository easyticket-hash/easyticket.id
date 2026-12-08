# Checkout manual QRIS — testing

Customer confirmation now moves only pending_simulation -> awaiting_payment_verification.
It never sets paidAt, creates eTickets or calls Resend. Duplicate confirmation is idempotent.
Old simulation_completed records remain archives, without customer ticket/email actions.
New orders remain testing; no live payment QR is displayed.

## Backend integration needed before production
- Separate test/live orders explicitly in schema and admin filters. Existing status strings and paymentMethod carry testing context only.
- Implement admin-only payment review using trusted authenticated identity, payment evidence/settlement reconciliation, rejection reason, reviewer and immutable timestamp audit trail. Never expose approval on a customer endpoint. Pending orders are visible in existing Admin transaction list.
- Approval must atomically record verified payment and enqueue idempotent ticket issuance (unique booking + ticket ordinal). Reject/retry and failed job recovery need durable states.
- Persist issuance status (queued/processing/issued/failed) and separate email status (queued/accepted/delivered/failed), message ID and retries. Resend acceptance does not mean delivery; verify webhook signatures. Do not derive email state from URL parameters.
- Existing lib/eticket-email.ts is a simulation email helper, not a production ticket sender. Configure verified sender, server-only RESEND_API_KEY and ETICKET_FROM_EMAIL; update template and use durable outbox + idempotency before real sending.
- Customer status page currently reads booking/tickets from DB, exposes ticket links only for paid. Email delivery tracking remains explicitly unavailable. No admin approval/issuance worker has been added in this customer-focused revision.
- Order code is an existing bearer link. Production needs cryptographically strong access tokens / verified customer sessions, no-store/private responses, rate limits and secure cross-device order recovery. Homepage resume currently uses this browser's localStorage only.
- Configure official QRIS merchant asset, recipient, payment deadline and reconciliation process before enabling live instructions. Add evidence upload only with private storage and validation.

## Verification
Run node scripts/test-checkout-confirm.mjs and the Sites build. Browser UAT should cover phone/desktop: booking -> summary -> acknowledge -> waiting -> reload -> homepage -> resume, and verify zero tickets/email before admin approval. Do not use real money.
