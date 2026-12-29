# ADR-0002: Go API built on `net/http`, chi, and pgx without an ORM

- **Status:** Accepted
- **Date:** 2026-12-28
- **Deciders:** Orrery engineering
- **Related:** [Architecture](../architecture.md), [SRS](../SRS.md)

## Context

The API owns authentication, financial calculations, validation, and data
isolation. Those rules must be explicit, testable, and identical for every
client. We want a small dependency surface that is easy to audit and upgrade,
predictable performance, and a codebase a small team can navigate without
framework-specific magic.

Financial data is relational (users, spaces and memberships, accounts,
transactions, transfers, asset purchases) and benefits from explicit SQL,
transactions, and constraints.

## Decision

- Use **Go** (module targets Go 1.25) for the HTTP API.
- Build on the standard library `net/http`, using **chi v5** for routing,
  route groups, and a small set of standard middleware.
- Use **pgx v5 / pgxpool** directly for PostgreSQL access.
- Do **not** adopt an ORM. Persistence lives behind repository functions with
  explicit SQL; multi-row mutations (for example, applying a transfer) run in a
  database transaction.
- Organize code as `cmd/api` (composition root) plus `internal/` packages per
  domain. Handlers decode input, call services, and map errors to the shared
  JSON envelope.
- Use structured logging (`log/slog`) and configuration from environment
  variables.

## Consequences

### Positive

- Small, well-understood dependency set with a stable upgrade path.
- SQL is visible and can be reviewed for correctness and index usage.
- Database constraints and transactions are first-class in money-moving logic.
- Standard `net/http` handlers and `httptest` make unit tests straightforward.

### Negative / trade-offs

- No ORM means hand-written scanning, query composition, and repository code.
- Schema changes and query types must be kept in sync manually until/unless
  `sqlc` or similar is introduced.
- Handler/service/repository discipline relies on code review rather than
  framework conventions.

### Follow-up

- Decide whether to add `sqlc` for typed query generation when query volume
  grows (separate ADR if adopted).
- Migration runner chosen in [ADR-0012](0012-golang-migrate-embedded-migrations.md).

## Alternatives considered

- **Gin / Echo / Fiber** — batteries-included routers, but chi composes cleanly
  with `net/http` and gives us everything the MVP needs with less lock-in.
- **GORM / Ent** — faster CRUD scaffolding, but hide SQL and add abstraction for
  money-moving transactions and constraints that we want to see explicitly.
- **Node/TypeScript backend** — one language across clients, but Go's
  simplicity, performance, and deployment footprint won for a single API.
- **`database/sql` with `lib/pq`** — `pgx` has better PostgreSQL feature
  support and an actively maintained pool.
