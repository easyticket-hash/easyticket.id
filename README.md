# EasyTicket — Full source handoff

Full-stack website and Partner Hub source for the EasyTicket development team. Prepared 8 December 2026.

**Start here: [Developer handoff guide](docs/DEVELOPER-HANDOFF.md).**

| Directory | Contents |
| --- | --- |
| `apps/website/` | Complete business website source v226: customer, Explore, checkout, OTP, e-ticket, merchant, affiliate, validator, Super Admin, and initial Partner Hub integration. |
| `apps/partner-hub-uat/` | Separate UAT application based on v226, with Kanban, charts, team/performance cards, test authentication and isolated fixtures. |
| `docs/` | Setup, architecture, configuration, migration limitations and exact source provenance. |
| `app-source/`, `index.html` | Earlier partial export and GitHub Pages redirect; retained for history. Use `apps/` for development. |

## Version distinction

The main EasyTicket Site was last verified live at **v224**. **v226 is the latest saved business source**, not a claim that it has been deployed to the main Site. Partner Hub UAT has its own later presentation updates on the v226 base. Importing this repository does not deploy or connect either application to production.

## Included / excluded

Includes frontend, server/API routes, SQL migrations, Drizzle schema, local image/assets, dependency lockfiles, scripts, tests and VPS e-ticket/email handler code. Images shared between the two app snapshots are identical Git blobs.

Does not include live database contents, passwords, API keys, runtime secret values, live sessions, R2 uploads outside source control, external VPS service/unit/proxy configuration, `node_modules`, build output or a payment-provider account. Private historical PIC, deal, campaign and remarks values are blanked in merchant seed JSON. Public destination names and existing catalogue fixtures remain.

No license grant is added by this handoff. Third-party dependencies/assets retain their applicable rights and notices.
