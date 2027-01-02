# Orrery

Orrery is a personal and shared finance app for tracking income, expenses,
accounts, and asset purchases inside one or more **spaces** — a personal or
shared set of books named for the mechanical model of the solar system. It is
backed by a Go API, an installable React PWA, and a React Native (Expo) mobile
client in the same monorepo.

> **Status:** MVP backend, live React PWA, and Expo mobile client are implemented
> end to end: username/password auth, spaces and sharing, accounts, categories,
> transactions/transfers, assets at cost, and overview with cash-flow charts.
> The mobile client covers auth, onboarding, session, tab shell, overview charts,
> the full ledger (accounts, categories, transactions, assets), spaces/sharing,
> and account settings, with Phase 5 hardening in place. Internal beta is next;
> public store launch is gated by M6 privacy controls (account deletion and
> export). Product direction is captured in the [PRD](docs/PRD.md) and
> [SRS](docs/SRS.md).

## Repository layout

```text
orrery/
├── apps/
│   ├── api/               # Go HTTP API (chi + pgx/PostgreSQL)
│   │   ├── cmd/api/       # Application entrypoint
│   │   ├── cmd/migrate/   # Embedded SQL migration CLI (golang-migrate)
│   │   ├── internal/      # config, database, httpapi
│   │   ├── migrations/    # SQL migrations (identity, spaces, ledger)
│   │   └── openapi.yaml   # OpenAPI 3.1 contract for /api/v1
│   ├── web/               # React + Vite + TypeScript PWA
│   │   ├── public/        # Icons and static assets
│   │   └── src/
│   │       ├── app/       # Router, providers, navigation, metadata
│   │       ├── components/# Layout and reusable UI
│   │       ├── features/  # one folder per feature (auth, overview, transactions, …)
│   │       ├── lib/       # API client and small utilities
│   │       └── styles/    # Tailwind v4 theme and base styles
│   └── mobile/            # Expo + React Native + TypeScript client
│       ├── app/           # Expo Router routes (auth, onboarding, tabs)
│       ├── src/           # features, shared UI, theme tokens, session
│       └── mockup/        # Interactive UI mockup (design reference)
├── packages/
│   └── api-client/        # @orrery/api-client shared by web and mobile
├── docs/                  # Product and engineering documentation
│   ├── MOBILE_PLAN.md     # Mobile implementation plan and phases
│   ├── PRD.md             # Product requirements
│   ├── SRS.md             # Software requirements specification
│   ├── DATABASE.md        # Schema, ERD, constraints, and indexes
│   ├── ADR/               # Architecture decision records
│   └── architecture.md    # System boundaries and conventions
├── compose.yaml           # Local PostgreSQL
├── Dockerfile             # Bundled API + embedded web PWA image
├── fly.toml               # Fly.io deployment config
├── Makefile               # Common developer commands
└── .github/workflows/     # CI
```

## Tech stack

| Area | Choice |
| --- | --- |
| Backend | Go 1.25+, chi, pgx, PostgreSQL 17 |
| Frontend | React 19, Vite, TypeScript, React Router, TanStack Query, Tailwind CSS v4 |
| PWA | vite-plugin-pwa (Workbox), web app manifest, generated icons |
| Mobile | React Native (Expo Router), TypeScript, TanStack Query, SecureStore |
| Shared client | `@orrery/api-client` (npm workspaces, TypeScript source) |
| API contract | OpenAPI 3.1 (`apps/api/openapi.yaml`) with CI drift test |

## Quick start

Prerequisites: Go 1.26+, Node.js 22.12+, npm, and Podman or Docker (for the
local PostgreSQL container). `make db-up` prefers `podman` when available; pass
`ENGINE=docker` to force Docker.

```bash
# 1. Create local env files from the examples and install workspace dependencies
make setup

# 2. Start PostgreSQL
make db-up

# 3. Run the API (terminal 1)
make api

# 4. Run the web app (terminal 2)
make web

# Optional: run the Expo mobile dev server (terminal 3)
make mobile
```

- Web app: <http://localhost:5173>
- API health: <http://localhost:8080/api/v1/health>
- API readiness: <http://localhost:8080/api/v1/ready>
- Mobile: Expo dev server (scan the QR code or press `a`/`i`); set
  `EXPO_PUBLIC_API_BASE_URL` in `apps/mobile/.env` to your server origin for
  the build-time default, or change the server in-app from the auth page

The Vite dev server proxies `/api` to `http://localhost:8080`, so the web app
does not need CORS in development. The API still allows the configured origin
`http://localhost:5173` for direct calls.

## Common commands

Run `make help` to list everything. The most used targets are:

| Command | What it does |
| --- | --- |
| `make setup` | Create missing env files and install workspace dependencies |
| `make db-up` / `make db-down` | Start or stop local PostgreSQL with Podman or Docker |
| `make db-migrate` / `make db-rollback` | Apply pending migrations or roll back the latest one (development) |
| `make api` | Apply pending migrations, then run the Go API with `apps/api/.env` loaded |
| `make seed` | Create a `demo` user with six months of sample data (development only) |
| `make web` | Run the Vite dev server |
| `make mobile` | Run the Expo mobile dev server |
| `make test` | Run Go, shared client, and web tests |
| `make test-db` | Run database integration tests in a throwaway Postgres container |
| `make lint` | Run `go vet`, shared client/mobile typecheck, and ESLint |
| `make build` | Build `apps/web/dist` and the API binary with the web app embedded |

`make seed` prints a generated password once. Set `SEED_USERNAME` or
`SEED_PASSWORD` to choose your own; an existing user is never changed.

To try the production PWA build locally:

```bash
make build
cd apps/web && npm run preview   # http://localhost:4173
```

`make build` also embeds the web build into `apps/api/bin/api`, so the API can
serve the PWA from the same origin (`http://localhost:8080`). The service worker
is only registered in production builds; use preview, the built API, or a
deployment to test installability and offline shell caching.

Deployment is documented in [docs/DEPLOY.md](docs/DEPLOY.md) (Fly.io Free +
Neon).

## What exists today

- **Go API**: structured logging, request IDs, panic recovery, configurable
  CORS, graceful shutdown, PostgreSQL connection pool, embedded migrations,
  `GET /api/v1/health` (liveness) and `GET /api/v1/ready` (database readiness).
- **Authentication (M1)**: username/password registration (creates the default
  Personal space and seeded categories), sign-in, rotating refresh sessions with
  reuse detection, sign-out, Argon2id password hashing, password change, profile
  get/update, per-process auth rate limiting, and web cookie / mobile body
  token flows (ADR-0013).
- **Spaces**: member-scoped listing and retrieval, additional space creation
  with seeded categories, owner-only settings updates, default-space onboarding
  (currency + timezone), base-currency lock once accounts/assets exist, and
  owner-only cascade deletion.
- **Sharing**: member listing, owner-only username invitations with 7-day expiry
  and in-app inbox, accept/decline/revoke, role changes, member removal, leave
  space, and atomic ownership transfer (editor-only target).
- **Core ledger**: accounts (derived balances, archive/delete rules), category
  management (seeded defaults, custom create/rename/archive/delete with atomic
  transaction reassignment), and income/expense/transfer transactions
  (source/target account rules, date/currency validation, idempotent creation,
  filtering, note search, keyset pagination, archived-reference retention).
- **Assets and overview**: asset purchases at cost with optional funding account
  (debits/credits reflected in derived balances), totals and seven-class
  allocation, plus a per-space overview with monthly income/expenses/net
  savings/savings rate, daily cash-flow series, expense-by-category totals, net
  worth, asset summaries, recent transactions, and empty-state flags.
- **React PWA**: live routes wired to the real API inside the desktop sidebar /
  mobile bottom-nav shell from the mockup design — `/login`, `/register`,
  `/onboarding`, `/` (overview with net worth, monthly summary, daily
  cash-flow and expense-category charts with square-root scaling, recent
  transactions, asset allocation, and sidebar space switcher), `/accounts`
  (add/edit/archive/unarchive/delete), `/categories`, `/transactions` (filters,
  edit, delete), `/assets` (purchase lots, funding accounts, allocation),
  `/spaces` (create/delete spaces, members, roles, invitations, inbox,
  ownership transfer, leave), and `/account` (display name, password change).
  Includes manifest, icons, tests, ESLint, and strict TypeScript.
- **Database**: initial PostgreSQL schema and ERD in
  [docs/DATABASE.md](docs/DATABASE.md), with identity, spaces, membership,
  invitations, accounts, categories, transactions, asset purchases, idempotency,
  and a derived account-balances view in `apps/api/migrations/`.
- **API contract and shared client**: OpenAPI 3.1 at
  `apps/api/openapi.yaml`, a chi-router drift test in
  `apps/api/internal/httpapi/openapi_test.go`, and `@orrery/api-client` in
  `packages/api-client` (web cookie and mobile body refresh flows, single-flight
  refresh, idempotency keys, error envelope parsing).
- **Mobile client**: Expo Router app in `apps/mobile` with Hanken Grotesk and
  Spectral, Private Ledger tokens, SecureStore-backed mobile auth, sign-in,
  register, onboarding, space switcher, custom tab shell, live Overview
  (net worth, month summary, daily cash-flow and expense-category charts,
  recent activity, asset allocation), full
  transactions (list, filters, search, pagination, detail, create/edit/delete
  for income/expense/transfer), accounts (list, create/edit, archive/delete),
  categories (create/rename/archive/delete with reassignment), assets
  (purchase lots at cost, allocation, optional funding account, edit/delete),
  spaces & sharing (create space, settings, base-currency lock, delete, leave,
  members and roles, ownership transfer, username invitations, inbox),
  account settings (display name, password change), role-aware viewer/editor/
  owner UI, configurable server connection on-device, and More/sign-out.
- **Monorepo tooling**: root npm workspaces with a single lockfile, Makefile
  with Podman/Docker PostgreSQL and mobile targets, Compose file for PostgreSQL,
  editor config, ignore rules, and GitHub Actions CI.

## Next steps

The foundation is intentionally feature-light. The next milestones are:

1. **Database foundation (done)** — schema and SQL migrations for users,
   sessions, spaces, memberships, invitations, accounts, categories,
   transactions, and asset purchases are in `apps/api/migrations` and
   [docs/DATABASE.md](docs/DATABASE.md), applied through `cmd/migrate`
   (golang-migrate, ADR-0012).
2. **Authentication and identity (done)** — username/password register/sign-in,
   sessions, refresh rotation, sign-out, password change, and profile.
3. **Spaces and onboarding (done)** — list/create/read/update/delete spaces,
   default-space onboarding, base-currency lock, timezone/currency validation,
   and seeded default categories.
4. **Sharing (done)** — in-app username invitations, inbox accept/decline,
   revoke, member list/role changes/removal, leave space, and ownership
   transfer.
5. **Core ledger (done)** — accounts with derived balances, category
   management (defaults plus create/rename/archive/delete custom categories
   with transaction reassignment), and income/expense/transfer transactions
   with source/target accounts, idempotency, filters, and cursor pagination.
6. **Assets and overview (done)** — asset purchases at cost with optional
   funding account, totals/allocation, net worth, and monthly overview.
7. **Web features (done)** — real API client covering all backend endpoints,
   `AuthProvider`, and live pages for auth, onboarding, overview, accounts,
   categories, transactions/transfers, assets, spaces & sharing (members,
   invitations, inbox, ownership transfer), and account settings. `/live/*`
   aliases remain for the same pages; the synthetic mockup is no longer routed.
8. **Mobile client (in progress)** — plan in
   [docs/MOBILE_PLAN.md](docs/MOBILE_PLAN.md) and interactive UI mockup in
   [apps/mobile/mockup/index.html](apps/mobile/mockup/index.html). Phases 0–5
   are implemented: OpenAPI contract, shared client, workspaces, ADR-0014,
   Expo Router/auth/session/onboarding/tab shell, live Overview with charts,
   transactions, accounts, categories, assets at purchase cost, spaces and
   sharing, account settings, role-aware UI, and hardening (offline banner,
   accessibility labels, EAS profiles, store assets, Maestro smoke flow,
   release checklist). Internal beta is next, while public store launch
   remains gated by M6 privacy controls (account deletion and export).

## Documentation

- [PRD](docs/PRD.md) — product goals, users, space scope, requirements, and release plan.
- [SRS](docs/SRS.md) — testable system requirements, data rules, and quality targets.
- [Database](docs/DATABASE.md) — schema, ERD, constraints, indexes, and migration files.
- [ADR index](docs/ADR/README.md) — architecture decisions and the template for new ones.
- [Mobile plan](docs/MOBILE_PLAN.md) — mobile phases, architecture, and decisions.
- [Mobile release checklist](docs/MOBILE_RELEASE.md) — EAS builds, store metadata, beta gates.
- [Deployment guide](docs/DEPLOY.md) — Fly.io Free + Neon single-container deploy of the API and embedded PWA.
- [OpenAPI contract](apps/api/openapi.yaml) — the `/api/v1` contract.
- [Architecture](docs/architecture.md) — system boundaries, conventions, and local setup.
