# Merchant accounts and check-in staff

Each existing merchant login remains the Admin Merchant for its business. `merchant_id` is resolved from the authenticated server session, never accepted from browser input as an authority. Existing business/financial APIs use the admin-only getMerchantSession helper. Legacy sessions without staff_id remain admin sessions.

## Account types

- Admin Merchant: existing business dashboard at /merchant/dashboard/. Existing account provisioning through Super Admin remains unchanged; merchant approval/onboarding is handled in its separate workflow.
- Petugas Check-in: new focused page at /merchant/checkin/. Accounts are created by their own Admin Merchant in the Petugas Check-in tab. Each account has its own email, password, active status, and destination assignments. Login form explicitly selects the account type; admin and staff credentials remain separate.
- Staff never receive balance, payouts, full bookings, pricing controls, or customer email from the new check-in API. Legacy general validation APIs remain unavailable to staff sessions; staff use the scoped merchant check-in endpoint.

## Admin Merchant workflow

1. Login using Admin Merchant account type.
2. Open Petugas Check-in, enter full name, staff email, initial password of at least 10 characters, and at least one destination belonging to the merchant.
3. Share the initial credentials privately. No real staff accounts are seeded, and no invitation messages are sent automatically.
4. Staff log in as Petugas Check-in and must change the initial password before check-in operations are enabled.
5. Admin may deactivate/reactivate staff, change destination assignments, and reset the initial password. Each operation revokes existing staff sessions and creates an audit entry.

Password changes rotate the authenticated session and revoke old sessions for that identity. Password hashes use the existing PBKDF2 implementation. Cookies are HttpOnly, Secure, SameSite=Lax. Login attempts are limited to 10 per account type/email/client-IP hash in 15 minutes; the database contains no raw IP address. Account mutation endpoints validate same-origin requests. Staff access is checked against the current staff status, current merchant status, and destination ownership on the server.

Successful staff check-in records staff ID and name in addition to the existing timestamp. Duplicate scans are rejected atomically. Existing date, merchant ownership and paid/simulation rules are preserved. Staff history lists up to 200 recent check-ins on assigned destinations and does not expose financial fields.

## Tests

Build via the Sites build helper, then run `node scripts/test-merchant-access.mjs`. It uses ephemeral Miniflare D1/R2 and synthetic merchant accounts; it never creates production accounts, changes production tickets, or sends email. Tests cover different merchant logins, cross-merchant access denial, staff scope, admin-only endpoints, initial password change, single-use check-in, actor attribution, session revocation, and existing admin sessions.

Remaining work in separate workflows: final merchant approval/activation and email delivery/invitations/password recovery, real account onboarding, and on-device camera UAT. No APK or offline scanning is included.
