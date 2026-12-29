# ADR-0012: Use golang-migrate with embedded SQL migrations

- **Status:** Accepted
- **Date:** 2026-12-28
- **Deciders:** Orrery engineering
- **Related:** [ADR-0003](0003-postgresql-and-sql-migrations.md), [DATABASE.md](../DATABASE.md), [Architecture](../architecture.md)

## Context

ADR-0003 chose plain SQL migrations with paired files:

```text
000001_create_identity.up.sql / .down.sql
000002_create_spaces.up.sql / .down.sql
000003_create_ledger.up.sql / .down.sql
```

The initial schema is now written and validated, but there is no runner yet:
there is no version table, no dirty-state detection, and no repeatable way to
apply pending migrations in local, CI, or production environments.

The runner must:

- apply `.up.sql` files in order and support `.down.sql` rollback for local
  development;
- record the applied version and detect a failed/dirty migration;
- serialize concurrent migrate attempts (advisory lock) for multi-instance
  deployments;
- work with PostgreSQL through the existing `pgx` stack;
- ship migrations inside the compiled binary so deploys do not depend on the
  source tree being present.

## Decision

Use **`github.com/golang-migrate/migrate/v4`** with:

- **Source driver:** `source/iofs` reading an `embed.FS` from
  `apps/api/migrations` (`//go:embed *.sql`).
- **Database driver:** `database/pgx/v5` wrapping a `database/sql` handle opened
  with `pgx/v5/stdlib`.
- **Version table:** the runner's default `schema_migrations (version, dirty)`.
- **File convention:** six-digit sequence prefix, snake_case description, paired
  `.up.sql` / `.down.sql` files. A migration file can contain multiple SQL
  statements; golang-migrate executes it and records dirty state on failure.
- **Dedicated CLI:** `apps/api/cmd/migrate` exposes:
  - `migrate up` — apply all pending migrations; an already-current database
    prints "up to date" and exits successfully;
  - `migrate down` — roll back exactly one migration (development/emergency
    use; production rollbacks are forward fixes);
  - `migrate version` — print the current version and clean/dirty state.
- **No auto-migration in the API process.** Deployment runs the migrate binary
  before the new API version starts serving traffic. Locally, `make api`
  depends on `make db-migrate`, which loads `apps/api/.env` and runs
  `go run ./cmd/migrate up`.
- A dirty database is refused by `up`/`down` until repaired; the CLI does not
  silently force versions.
- Migration files are embedded at compile time; `cmd/migrate` and `cmd/api` are
  built from the same module and migration set.

## Consequences

### Positive

- One binary/command applies the schema in any environment; no `psql` or source
  checkout is required in production.
- Version tracking, dirty-state protection, and the PostgreSQL advisory lock
  come from a well-known, actively maintained library.
- Paired up/down files match ADR-0003 and keep local rollback straightforward.
- The API never changes the schema as a side effect of starting; operators
  control when migrations run.
- The existing pgx dependency is reused; `lib/pq` is not introduced.

### Negative / trade-offs

- golang-migrate v4.20.1 raises the module's Go directive to **1.25.11**;
  developer machines and CI must use Go 1.25.11+ (currently Go 1.27.x).
- A failed migration leaves the database marked dirty; repairing it is a manual
  operational step (inspect, fix, then force/restore with a reviewed plan).
- Down migrations can lose data; they are a local-development and emergency
  tool, not the primary production rollback strategy.
- The migration runner opens a separate `database/sql` connection from the API
  pool during the CLI run; that is intentional for the short-lived command.

### Follow-up

- Add a CI job that starts PostgreSQL, runs `migrate up`, checks `migrate
  version`, and rolls back/re-applies on a throwaway database.
- Add a deployment step that runs `migrate up` as a one-shot job before rolling
  the API container.
- Keep every schema change as a new numbered pair; never edit an applied
  migration.

## Alternatives considered

- **goose** — good embed and provider support, but its SQL format uses
  `-- +goose Up/Down` sections in a single file; adopting it would discard the
  paired `.up.sql`/`.down.sql` layout already selected in ADR-0003.
- **tern** — pgx-native and simple, but uses a different single-file annotation
  format and a custom version table; less common than golang-migrate.
- **Atlas** — powerful declarative schema tooling, but a larger dependency and
  workflow than the MVP needs.
- **Custom runner** — small but would own locking, dirty state, parsing, and
  edge cases ourselves; not worth the maintenance risk.
- **Auto-migrate on API startup** — convenient, but makes schema changes an
  uncontrolled side effect of deploying/restarting the API and complicates
  destructive-migration reviews.
