# Database Migrations

Plain SQL migrations live here as one up/down pair per change and are embedded
into `cmd/migrate` via `embed.go`:

```text
000001_create_identity.up.sql / .down.sql   users, sessions, refresh tokens
000002_create_spaces.up.sql / .down.sql     spaces, members, invitations
000003_create_ledger.up.sql / .down.sql     accounts, categories, transactions, assets, idempotency, balances view
000004_add_session_access_tokens.up.sql     hashed access credentials on auth_sessions (ADR-0013)
```

The runner is **golang-migrate** (ADR-0012). From the repository root:

```bash
make db-up
make db-migrate     # apply pending migrations
make db-rollback    # roll back the latest migration (development only)
```

Or run the CLI directly from `apps/api` with `DATABASE_URL` set:

```bash
go run ./cmd/migrate up
go run ./cmd/migrate down
go run ./cmd/migrate version
```

The runner creates a `schema_migrations (version, dirty)` table and takes a
PostgreSQL advisory lock while migrating. Never edit an applied migration; add
a new numbered pair instead. The schema and ERD are documented in
[docs/DATABASE.md](../../../docs/DATABASE.md).
