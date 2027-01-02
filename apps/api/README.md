# Orrery API

Go HTTP API for Orrery, built with chi and pgx.

## Run locally

From the repository root:

```bash
cp apps/api/.env.example apps/api/.env
make db-up
make api
```

Or directly (apply migrations first, since only `make api` chains them):

```bash
cd apps/api
set -a && source .env && set +a
go run ./cmd/migrate up
go run ./cmd/api
```

## Environment

| Variable | Default | Notes |
| --- | --- | --- |
| `APP_ENV` | `production` | Only `development` turns off the `Secure` cookie flag (`make api` sets it) |
| `PORT` | `8080` | HTTP listen port |
| `LOG_LEVEL` | `info` | `debug`, `info`, `warn`, or `error` |
| `DATABASE_URL` | — (required) | PostgreSQL connection string |
| `TRUSTED_PROXIES` | empty | Comma-separated proxy IPs or CIDRs whose `X-Forwarded-For` is used for rate limiting; set it behind a reverse proxy |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5173` | Comma-separated origins for CORS and cookie-flow CSRF checks; `*` is allowed for CORS but never treated as a CSRF-trusted origin |

## Endpoints

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/health` | public | Liveness: process is up |
| `GET` | `/api/v1/ready` | public | Readiness: database ping succeeded |
| `POST` | `/api/v1/auth/register` | public | Register username/password; creates default space, categories, and session (`201`) |
| `POST` | `/api/v1/auth/login` | public | Sign in and create a session |
| `POST` | `/api/v1/auth/refresh` | refresh cookie or body token | Rotate refresh and access tokens |
| `POST` | `/api/v1/auth/logout` | refresh cookie/body token or bearer | Revoke the session and clear the cookie (`204`, idempotent) |
| `GET` | `/api/v1/me` | bearer | Current profile |
| `PATCH` | `/api/v1/me` | bearer | Update `display_name` |
| `POST` | `/api/v1/me/password` | bearer | Change password and revoke all sessions (`204`) |
| `GET` | `/api/v1/spaces` | bearer | List spaces the caller is a member of, ordered by name (`{"spaces": [...]}`) |
| `POST` | `/api/v1/spaces` | bearer | Create an onboarding-complete owned space with seeded categories (`201`) |
| `GET` | `/api/v1/spaces/{space_id}` | member | Get one space and the caller's role; non-members get `404` |
| `PATCH` | `/api/v1/spaces/{space_id}` | owner | Update name/base currency/timezone; completes default-space onboarding; `409 base_currency_locked` once accounts or assets exist |
| `DELETE` | `/api/v1/spaces/{space_id}` | owner | Delete the space and all dependent rows (`204`) |
| `GET` | `/api/v1/spaces/{space_id}/members` | member | List members (`{"members": [...]}`), ordered owner → editors → viewers → username |
| `PATCH` | `/api/v1/spaces/{space_id}/members/{user_id}` | owner | Change an editor/viewer role (`{"role":"editor"|"viewer"}`) |
| `DELETE` | `/api/v1/spaces/{space_id}/members/{user_id}` | owner | Remove an editor/viewer (`204`) |
| `DELETE` | `/api/v1/spaces/{space_id}/members/me` | member | Leave the space (`204`); owner gets `409 owner_must_transfer` |
| `GET` | `/api/v1/spaces/{space_id}/invitations` | owner | List pending, unexpired invitations for the space |
| `POST` | `/api/v1/spaces/{space_id}/invitations` | owner | Invite by username (`{"username","role"}`) as `editor`/`viewer` (`201`); 30 attempts/owner/hour |
| `DELETE` | `/api/v1/spaces/{space_id}/invitations/{invitation_id}` | owner | Revoke a pending invitation (`204`) |
| `POST` | `/api/v1/spaces/{space_id}/ownership/transfer` | owner | Transfer ownership to an existing editor (`{"user_id"}`) |
| `GET` | `/api/v1/invitations` | bearer | Caller's pending invitation inbox |
| `POST` | `/api/v1/invitations/{invitation_id}/accept` | invitee | Accept and return the new membership (`200`) |
| `POST` | `/api/v1/invitations/{invitation_id}/decline` | invitee | Decline the invitation (`204`) |
| `GET` | `/api/v1/spaces/{space_id}/accounts` | member | Accounts with derived `current_balance_minor` + `total_balance_minor`; `include_archived` defaults `true` |
| `POST` | `/api/v1/spaces/{space_id}/accounts` | owner/editor | Create account (`name`, `type`, optional `opening_balance_minor` default 0) (`201`); requires completed onboarding |
| `GET` | `/api/v1/spaces/{space_id}/accounts/{account_id}` | member | Get one account with derived balance |
| `PATCH` | `/api/v1/spaces/{space_id}/accounts/{account_id}` | owner/editor | Edit `name`, `type`, and/or `opening_balance_minor` |
| `POST` | `/api/v1/spaces/{space_id}/accounts/{account_id}/archive` | owner/editor | Archive account (idempotent) |
| `POST` | `/api/v1/spaces/{space_id}/accounts/{account_id}/unarchive` | owner/editor | Unarchive account (idempotent) |
| `DELETE` | `/api/v1/spaces/{space_id}/accounts/{account_id}` | owner/editor | Delete only when no transaction/transfer/asset references it (`409 account_has_activity`) |
| `GET` | `/api/v1/spaces/{space_id}/categories` | member | Active categories by default; `include_archived=true` returns all |
| `POST` | `/api/v1/spaces/{space_id}/categories` | owner/editor | Create custom category (`name`, `kind` income/expense) (`201`); case-insensitive unique per kind (`409 category_name_taken`) |
| `PATCH` | `/api/v1/spaces/{space_id}/categories/{category_id}` | owner/editor | Rename category; kind is immutable (`422 kind_immutable`) |
| `POST` | `/api/v1/spaces/{space_id}/categories/{category_id}/archive` | owner/editor | Archive category (idempotent) |
| `POST` | `/api/v1/spaces/{space_id}/categories/{category_id}/unarchive` | owner/editor | Unarchive category (idempotent) |
| `DELETE` | `/api/v1/spaces/{space_id}/categories/{category_id}` | owner/editor | Delete custom category; if in use either `409 category_in_use` with transaction count or `?reassign_to_category_id=<uuid>` to move transactions atomically; defaults return `409 category_is_default` |
| `GET` | `/api/v1/spaces/{space_id}/transactions` | member | Filter by `type`, `account_id`, `category_id`, `from`, `to`, `q` (note substring); `limit` default 50 (max 100) and opaque `cursor`; returns `{"transactions", "next_cursor"}` |
| `POST` | `/api/v1/spaces/{space_id}/transactions` | owner/editor | Create income/expense/transfer (`201`); optional `Idempotency-Key` header (8–128 visible ASCII) replays original response and conflicts on different payload (`409 idempotency_conflict`); requires completed onboarding |
| `GET` | `/api/v1/spaces/{space_id}/transactions/{transaction_id}` | member | Get one transaction |
| `PUT` | `/api/v1/spaces/{space_id}/transactions/{transaction_id}` | owner/editor | Full replacement validated like create; unchanged archived account/category may be retained when the type is unchanged |
| `DELETE` | `/api/v1/spaces/{space_id}/transactions/{transaction_id}` | owner/editor | Delete transaction (`204`) |
| `GET` | `/api/v1/spaces/{space_id}/assets` | member | List assets (`{"assets", "total_value_minor", "allocation"}`); allocation always contains all seven classes |
| `POST` | `/api/v1/spaces/{space_id}/assets` | owner/editor | Record an asset purchase at cost with optional `source_account_id` funding account (`201`); requires completed onboarding |
| `GET` | `/api/v1/spaces/{space_id}/assets/{asset_id}` | member | Get one asset |
| `PUT` | `/api/v1/spaces/{space_id}/assets/{asset_id}` | owner/editor | Full replacement validated like create; unchanged archived funding account may be retained |
| `DELETE` | `/api/v1/spaces/{space_id}/assets/{asset_id}` | owner/editor | Delete asset (`204`); derived source-account balance is credited by the purchase price |
| `GET` | `/api/v1/spaces/{space_id}/overview` | member | Monthly summary + net worth + asset allocation/summaries + recent 5 transactions + flags; optional `month=YYYY-MM` (default current month in space timezone; future months `422`) |

Ledger rules: viewers can read everything but all mutations return `403`;
non-members get `404`. Account balances are derived by the `account_balances`
view (opening balance + income received + incoming transfers − expenses paid −
outgoing transfers − funded asset purchases). Transaction shape is validated
server-side: income requires a target account + income category; expense
requires a source account + expense category; transfer requires distinct source
and target accounts and no category. Transaction dates must be valid
`YYYY-MM-DD` (≥ 1900-01-01) and not after today in the space timezone. All
mutations lock the space row with a share lock (blocking concurrent space
settings/deletion while allowing concurrent ledger writes); account/category
delete-reassign and transaction creation/update are transactional.

Asset rules: each asset is one purchase lot with `name`, `class`
(`gold`/`silver`/`stocks`/`bonds`/`property`/`vehicle`/`other`),
`purchase_price_minor` (0–9,000,000,000,000,000, total paid), `purchase_date`
(not future in the space timezone), optional `quantity` (positive decimal string,
≤ 8 fractional digits, ≤ 12 integer digits) + required `unit` when quantity is
present, optional `note`, and optional `source_account_id`. A funded purchase
reduces that account's derived balance and is not an income/expense; editing
price/source or deleting the asset changes derived balances atomically without
stored balance columns. Assets are valued at purchase price only (no market
price/valuation endpoint). Account deletion is blocked when only an asset
references it.

Overview returns `summary` (`month`, `income_minor`, `expenses_minor`,
`net_savings_minor`, `savings_rate` rounded to one decimal or `null` when income
is zero), `net_worth` (`total_minor`, `accounts_total_minor`,
`assets_total_minor`), `asset_allocation`, `assets` summaries,
`recent_transactions` (5 newest, including transfers), and `has_accounts` /
`has_transactions` / `has_assets` flags from one repeatable-read snapshot.

Sharing rules: invitations expire after seven days and grant no access before
acceptance; expired pending rows are moved to `expired` lazily during
space-scoped invitation actions and excluded from the inbox immediately.
Non-invitees acting on an invitation get `404`; handled invitations return
`409 invitation_not_pending`; expired invitations return `409
invitation_expired`; unknown usernames return `404 user_not_found`; self
invites return `422`. Ownership transfer demotes the current owner to `editor`
then promotes the target editor to `owner` in one transaction (viewers and
owners as targets get `409 target_must_be_editor`). Invitation attempt limiting
is per API process like the auth limiter.

Space responses include `id`, `name`, `base_currency`, `timezone`,
`onboarding_complete`, the caller's `role`, and timestamps. An incomplete
default space has `null` currency and timezone; setting both in one PATCH
completes onboarding. `PATCH` requires at least one of `name`, `base_currency`,
or `timezone`. Base currency is validated against supported ISO 4217 codes and
timezone against IANA names (`Local` and fixed offsets are rejected).

Errors use `{ "error": { "code": "...", "message": "...", "details": [...] } }`
where `details` is present for `validation_error` responses.

### Auth transport (ADR-0013)

- **Web (default):** access tokens are returned in JSON and kept in memory; the
  refresh token is set only as an `HttpOnly`, `SameSite=Lax` cookie named
  `orrery_refresh` scoped to `/api/v1/auth` (`Secure` when `APP_ENV` is not
  `development`). Cookie-bearing refresh/logout calls must send an
  `Origin`/`Referer` matching the configured origins or the API host.
- **Mobile/future non-browser:** send `X-Client-Type: mobile` on
  register/login/refresh/logout. The refresh token is returned in JSON
  (`refresh_token`) and accepted in the request body; no cookie is set.
- Access tokens are opaque 256-bit values valid for 15 minutes; refresh
  sessions last at most 30 days and rotate on every refresh. Reusing an old
  refresh token revokes the session family. Tokens are stored only as SHA-256
  hashes.
- Auth and password rules: Argon2id (19 MiB, t=2, p=1), 12–128 character
  passwords, per-process rate limits (`429` with `Retry-After`), and generic
  `invalid_credentials` sign-in failures.

## Layout

```text
cmd/api/              entrypoint, server lifecycle, graceful shutdown
cmd/migrate/          embedded SQL migration CLI (up, down, version)
internal/auth/        username/password validation, Argon2id, sessions, profile persistence
internal/config/      environment parsing and validation
internal/database/    pgx connection pool and migration runner
internal/httpapi/     router, middleware, auth/space/health handlers, rate limiter, tests
internal/space/       spaces, memberships, invitations, accounts, categories, transactions, assets, overview, defaults
internal/validate/    shared field-level validation error shape
migrations/           embedded SQL migrations (identity, spaces, ledger, session access credentials, balances view)
```

## Database

`make db-up` starts PostgreSQL via Podman or Docker. The schema is documented
in [docs/DATABASE.md](../../docs/DATABASE.md) and defined by the SQL files in
`migrations/`, which are embedded into the migrate CLI (golang-migrate,
ADR-0012).

```bash
make db-migrate    # go run ./cmd/migrate up
make db-rollback   # go run ./cmd/migrate down (one migration)
make api           # applies pending migrations, then starts the API
```

The API process does not migrate on startup; run `migrate up` before deploying
a new API version.

## Test and build

```bash
go test ./...
go vet ./...
go build -o bin/api ./cmd/api
go build -o bin/migrate ./cmd/migrate
```

## Docker

The root `Dockerfile` builds the production image with the React PWA embedded
and served by the API on the same origin (see [docs/DEPLOY.md](../../docs/DEPLOY.md)).
This directory's `Dockerfile` is an API-only image for development or separate
frontend deployments.

```bash
docker build -t orrery-api --build-arg VERSION=0.1.0 .
docker run --rm -p 8080:8080 \
  -e DATABASE_URL='postgres://orrery:orrery@host.docker.internal:5432/orrery?sslmode=disable' \
  orrery-api
```

The container image also ships the migration tool. Run it before each
deployment, with the same database settings as the API:

```bash
docker run --rm --entrypoint /migrate -e DATABASE_URL <image> up
```
