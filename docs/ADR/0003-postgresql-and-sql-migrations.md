# ADR-0003: PostgreSQL with plain SQL migrations

- **Status:** Accepted
- **Date:** 2026-12-28
- **Deciders:** Orrery engineering
- **Related:** [Architecture](../architecture.md), [SRS](../SRS.md), [ADR-0012](0012-golang-migrate-embedded-migrations.md)

## Context

Orrery needs reliable relational storage with strong constraints: a transfer
must debit and credit atomically, summaries must reconcile with individual
records, and every financial row must be scoped to a single space with
membership-based access. The data shape will evolve quickly during the MVP
(identity, spaces, memberships and invitations, accounts, categories,
transactions, asset purchases).

We want a database that is boring to operate, has excellent constraint and
transaction support, and does not lock us into a proprietary platform.

## Decision

- Use **PostgreSQL** (local development on PostgreSQL 17 via `compose.yaml`,
  managed PostgreSQL in production).
- Use **plain SQL migration files** in `apps/api/migrations`, named
  `NNNNNN_short_description.up.sql` and `...down.sql`.
- Migrations are forward-only in deployed environments; down migrations exist
  for local rollback and development convenience.
- Schema constraints (foreign keys, `CHECK` constraints, unique indexes) are
  part of the correctness model — not just application validation.
- The migration runner is selected in ADR-0012 (golang-migrate with embedded
  SQL migrations) and wired through `apps/api/cmd/migrate`.

## Consequences

### Positive

- Full control over types, constraints, indexes, and transactional behavior.
- Migrations are reviewable in the same pull request as the Go code that uses
  them.
- Easy local setup with one container; straightforward path to managed hosting.
- PostgreSQL-specific features needed later (partial indexes, full-text or
  trigram search, materialized views) remain available.

### Negative / trade-offs

- We own migration safety: locking behavior, backfills, and rollback planning
  must be reviewed deliberately.
- Plain SQL means manual mapping between rows and Go types.

### Follow-up

- Add a migration check to CI (for example, applying all migrations to a fresh
  database). The runner itself is recorded in ADR-0012.

## Alternatives considered

- **SQLite** — excellent for single-node simplicity, but weaker for concurrent
  writes and managed multi-instance deployment.
- **MySQL/MariaDB** — viable, but PostgreSQL's type system, constraints, and
  JSON/indexing capabilities are a better fit.
- **ORMs with auto-migration** — convenient early, but risky for financial data
  and less transparent about constraints and online migration behavior.
- **NoSQL document store** — weak fit for ledger-style transactions and
  cross-record consistency.
