# EasyTicket Partner Hub V1.3

Status: implementation and isolated integration tests; not deployed to production.
Production remains version224. Base implementation saved as version225. Continued changes remain pre-production pending the release gates below.

## Architecture

Same EasyTicket Worker and same DB binding. No separate application, merchant database, credentials, or browser-local merchant storage.
Canonical merchants, destinations, ticket_types, bookings, booking_items, e_tickets and site_content remain authoritative.
Auxiliary partner_hub_* tables contain workflow, history, assignments, role membership, tasks, audit and snapshots.
Existing sales_users / bd_sessions authenticate internal users. Super Admin uses existing trusted identity check. Server rejects foreign record access, unassigned BD access, CSRF mutations and unauthorized review/publication.

## Data migration

Latest supplied HTML EasyTicket_Partner_Hub_V1.2(1).html has111 distinct legacy IDs and111 distinct normalized names and matches the earlier V1.2 dataset exactly. Uploaded merchant recap and brand guideline provenance is recorded in PARTNER_HUB_SOURCE_VALIDATION.json. Read-only production inspection found68 destinations,27 exact legacy-name matches and84 unmatched legacy entries. Candidate records are documented in PARTNER_HUB_RECONCILIATION.json, not applied automatically.
Import is an explicit Manager action. Re-running preserves assignments and all current edits. No canonical merchant or destination is created by import. Historical data retains 2025 status, deal date, promo, marketing checklist and remarks. Operational PIC starts blank; assignment Unassigned.
Exact-name candidates are previews only. A Manager confirms the Destination ID to link, preserving its Merchant ID. Ambiguous/non-exact names need manual reconciliation. One destination cannot link to two records. Existing merchant content is not overwritten by matching/import.
For an unmatched new destination, create/approve the merchant account through the existing Super Admin flow, then use its Merchant ID to create a draft branch. Do not invent accounts or reuse a different business.

## Workflow and publication

Readiness uses actual destination profile, gallery, ticket price/quotas, existing merchant commission, agreement reference, PIC, terms/hours, plus a booking with a checked-in e-ticket. No manual testing checkbox.
Draft -> Pending Review -> Approved -> Published. Revision/withdraw/reject/unpublish supported with audit. Approval fingerprint covers the actual canonical content; changes invalidate publication approval. Duplicate concurrent approval/save is rejected.
Public listing is the existing destinations.status field; Explore and detail page use the same IDs. A publication marker prevents old catalog seeding from republishing an unpublished destination. Editing live destination through the Hub requires unpublishing first.
Preview is authenticated, escaped, private/no-store, noindex and cannot purchase.
Quota configuration persists in site_content and checkout atomically reserves per-ticket daily capacity for15 minutes. Paid/confirmed bookings count toward capacity; completed simulations do not consume permanent capacity. This release does not add a real gateway or a late-payment reconciliation process. A real payment gateway must revalidate expired reservations before accepting late payment. Production gateway integration remains a release blocker for promising final paid capacity enforcement.

## Metrics

Transactions, ticket quantity, GMV, recorded commission, last transaction and productive days use real paid/confirmed bookings only; simulations/testing/cancellations/refunds excluded. Affiliate and BD costs separately recorded. Platform fee and net revenue are null because the current schema has no separate fee/gateway ledger. They must remain visibly unavailable rather than inferred.
Assignment, new, reactivation, live and productive counts are distinct. Team targets and KPI reporting are monthly in WITA. Partnership confirmations count the first saved Partnership Confirmed stage, first go-live counts the first publish event, and productivity counts real paid bookings in that month. Assignment attribution currently follows the current owner and is clearly disclosed. Transaction amount cards are all-period, separately labelled.

## Backups and rollback

No production data has been modified. Source base remains recoverable from Git and existing deployed version224.
Before import and sensitive Hub mutations, authenticated server creates a DB snapshot of merchants/destinations/tickets/site_content/Hub workflow tables in protected partner_hub_backups. Snapshots contain credential hashes and must never be exposed to the client or committed/exported publicly. This is an application snapshot, not an off-site database backup.
Before production release obtain a complete provider-level D1 backup (including bookings/payments/OTP/session/affiliate tables) and a tested restore. The available read-only table viewer is not a full backup/export facility, and no claim of full production backup is made.
Code rollback: redeploy the existing known production version. Data rollback must be selective and reviewed against new transactions; never overwrite post-backup bookings. New auxiliary tables can remain without changing existing app behavior.

## Automated staging checks

Run build then scripts/test-partner-hub.mjs. Covers111-row import idempotency, no canonical overwrite, ID consistency, role isolation/IDOR, Manager privilege guard, readiness, revision notes, concurrent save/approval, Explore publish, persistent unpublish, private preview, true sales metrics, snapshots/audit, concurrent checkout capacity.
Regression scripts: test-merchant-access, test-merchant-approval, test-bd-access, test-affiliate, test-affiliate-application, test-merchant-registration, test-checkout-confirm, test-eticket-email. They use isolated databases and mocked email, not real customer sends or gateway charges.
Global TypeScript check has pre-existing errors outside this module. New module diagnostics must be resolved before release; build success alone is insufficient evidence of a globally clean typecheck.

## Human UAT required before production

- Manager: validate111 entries, inspect duplicate candidates, confirm branch/parent relationships and geographic inaccuracies in legacy source.
- Manager: add test BD, assign individually/bulk, reassign and deactivate; verify access changes immediately.
- BD: own records only, persist follow-up/task/marketing, refresh retains selected section.
- BD: connect an existing staging destination; fill cover/gallery, commission evidence, ticket types/quota, agreement/hours/terms; complete test purchase and scan.
- Super Admin: receive Listing Requests badge/bell, see same data without re-entry, request revision; BD sees note.
- Super Admin: approve then publish; verify exact public Explore/detail URL and customer checkout. Unpublish and reload Explore repeatedly; destination stays hidden.
- Edit canonical ticket/media after approval; publishing must require a new review.
- Validate desktop/mobile form layout, dialog focus/close, pagination10 and empty/error states.
- Check customer Explore/Promo, real OTP delivery, real e-ticket delivery, merchant/staff scanner hardware and affiliate journeys on staging.
- Real payment gateway acceptance, delayed callback/reservation expiration and fee ledger require separate verified integration.

Release gate: no production deploy until full backup+restore, human UAT and unresolved payment/metric limitations are accepted or implemented. Do not label integration live or migration complete before production migration/reconciliation is verified.

## Continued development validation

- Manager uses canonical destination/parent-merchant selectors instead of typing arbitrary IDs. Catalog data is Manager-only and excludes password hashes.
- BD can create an assigned prospect for themselves; it does not create a canonical merchant account.
- Manager can select an existing sales account and update role, area, monthly target, activation and assignment without duplicating that account.
- Normalized-name uniqueness is enforced in the database. Migration rejects conflicts with a previously created prospect rather than reporting a silently partial111-row import.
- Individual and bulk assignments use the same entry owner field. Legacy BD portal excludes Hub destinations and buyer records reassigned to another BD. Disabled Hub team membership also invalidates legacy BD authentication.
- Follow-up, task and marketing metadata can update on a live destination without unpublishing it. Listing content remains protected during review/approval/live states.
- Ticket creation and updates use existing ticket_types and quotas. They are allowed only on assigned draft destinations not under review. No new ticket database.
- Versioned writes and unique mutation tokens preserve ISO timestamps, reject simultaneous conflicting saves/link/provision/publication, and avoid orphan destinations.
- Added monthly KPI reports, periodic summary refresh, logout and dialog Escape/focus handling. Signed-in browser UAT is still required; the previously checked browser preview covered the public access/login shell only.
- Initial56 staging assertions were expanded to84, including role deactivation, legacy-scope isolation, self-assigned BD prospects, canonical ticket editing, concurrent draft provisioning and KPI counters.
