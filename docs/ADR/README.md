# Architecture Decision Records

An Architecture Decision Record (ADR) captures a significant technical decision,
the context that led to it, and the consequences we accept by making it. ADRs
explain **why** the system looks the way it does; implementation details live in
the code and in [architecture.md](../architecture.md).

## Index

| ADR | Title | Status |
| --- | --- | --- |
| [0001](0001-monorepo-layout.md) | Monorepo with `apps/api`, `apps/web`, and reserved `apps/mobile` | Accepted |
| [0002](0002-go-api-with-chi-and-pgx.md) | Go API built on `net/http`, chi, and pgx without an ORM | Accepted |
| [0003](0003-postgresql-and-sql-migrations.md) | PostgreSQL with plain SQL migrations | Accepted |
| [0004](0004-react-pwa-stack.md) | React + Vite PWA with TanStack Query and Tailwind CSS | Accepted |
| [0005](0005-versioned-rest-json-api.md) | Versioned REST/JSON API conventions | Accepted |
| [0006](0006-money-as-integer-minor-units.md) | Represent money as integer minor units | Accepted |
| [0007](0007-app-shell-only-offline-for-mvp.md) | Cache only the app shell offline in the MVP | Accepted |
| [0008](0008-defer-mobile-with-react-native-expo.md) | Defer the mobile client; plan for React Native with Expo | Accepted |
| [0009](0009-space-as-shared-financial-container.md) | Use a space as the shared financial container | Accepted |
| [0010](0010-username-password-authentication.md) | Username and password authentication for the MVP | Accepted |
| [0011](0011-assets-at-purchase-cost.md) | Track asset purchases at cost in the MVP | Accepted |
| [0012](0012-golang-migrate-embedded-migrations.md) | Use golang-migrate with embedded SQL migrations | Accepted |
| [0013](0013-auth-session-transport.md) | Opaque hashed session tokens with web cookie and mobile body flow | Accepted |
| [0014](0014-mobile-client-stack-and-shared-client.md) | Mobile client stack, shared API client, and release tooling | Accepted |

## Upcoming decisions

These decisions are intentionally still open. Each should get an ADR before or
with the milestone that needs it.

- Database access pattern for feature repositories (raw pgx vs. `sqlc`)
- Shared rate limiting and trusted-proxy client IP handling for multi-instance deployments
- Deployment topology (single origin behind a reverse proxy, managed services)
- Offline data and write-sync strategy for web and mobile
- Multi-currency conversion and exchange-rate handling (each space already
  has its own base currency)
- Audit trail (who changed what) for shared spaces

Deferred until after the MVP:

- Password recovery without email (recovery codes vs. optional email)
- Asset market pricing, manual valuations, sales, gain/loss, lot grouping, and
  additional classes such as crypto
- Email or push notifications for invitations

## Lifecycle

- **Proposed** — under discussion, not yet binding.
- **Accepted** — agreed and implemented (or being implemented immediately).
- **Superseded by ADR-NNNN** — replaced by a newer decision; keep the original.
- **Deprecated** — no longer relevant, but kept for history.
- **Rejected** — considered and declined; useful to record when the reasoning matters.

## Workflow

1. Copy [template.md](template.md) to `NNNN-short-kebab-title.md` using the next
   free number.
2. Fill in context, decision, consequences, and alternatives.
3. Open it for review with the change that needs the decision. ADRs are cheap;
   prefer small, focused records over one large document.
4. Once accepted, add it to the index above. Never rewrite an accepted ADR to
   change its decision — supersede it with a new one instead.

## Conventions

- One decision per ADR.
- Use present tense for the decision ("We use…") and be explicit about what we
  are giving up.
- Link related requirements from [PRD.md](../PRD.md) and [SRS.md](../SRS.md)
  where relevant.
- Dates use ISO 8601 (`YYYY-MM-DD`).
