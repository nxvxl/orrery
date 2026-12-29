# Architecture

This document captures the boundaries and conventions for Orrery so the web
and mobile clients can grow from the same contract. Product requirements live
in [PRD.md](PRD.md), testable system requirements in [SRS.md](SRS.md), and
technical decisions in the [ADR index](ADR/README.md).

## System shape

```text
┌──────────────────┐      ┌──────────────────┐
│  apps/web (PWA)  │      │ apps/mobile      │
│  React + Vite    │      │ React Native     │
└────────┬─────────┘      └────────┬─────────┘
         │  HTTPS / JSON           │  (future)
         └───────────┬─────────────┘
                     ▼
            ┌─────────────────┐
            │    apps/api     │
            │  Go HTTP API    │
            └────────┬────────┘
                     ▼
            ┌─────────────────┐
            │   PostgreSQL    │
            └─────────────────┘
```

Both clients are thin presentation layers over the same versioned HTTP API.
Business rules, validation, membership checks, and money math belong in the API
and database, not in a single client.

## Core domain

- **User** — identified by a unique username and password. No email address is
  required in the MVP (ADR-0010).
- **Space** — the top-level financial container (ADR-0009). A
  user can create several and can be a member of spaces created by others.
  Every space has its own base currency, timezone, categories, accounts,
  transactions, assets, and members.
- **Membership and roles** — `owner`, `editor`, and `viewer`. Owners manage the
  space, members, invitations, ownership transfer, and deletion; editors
  change financial data; viewers are read-only. Invitations are sent in-app by
  username and expire after seven days if not accepted.
- **Account** — cash, bank, e-wallet, credit card, or other source of money
  inside a space, with an opening balance and a derived current balance.
- **Transaction** — income, expense, or transfer. Expenses require a source
  account, incomes require a target account, and transfers require distinct
  source and target accounts in the same space.
- **Asset** — one purchase lot (gold, silver, stocks, bonds, property, vehicle,
  or other) recorded at total purchase price. An asset can optionally name a
  funding account that was debited for the purchase. Its value for reporting is
  purchase cost; there are no live prices or valuations in the MVP (ADR-0011).

## Backend (`apps/api`)

- **Standard layout**: `cmd/api` is the composition root and `cmd/migrate` is
  the schema migration CLI; `internal/` holds private packages. As features
  arrive, add packages such as `internal/auth`, `internal/space`,
  `internal/account`, `internal/transaction`, and `internal/asset`.
- **HTTP**: chi for routing and lightweight middleware. Handlers stay thin:
  decode input, call a service, map domain errors to JSON responses.
- **Database**: PostgreSQL through `pgx/v5/pgxpool`. Migrations are plain SQL
  files in `apps/api/migrations`, embedded into the binary and applied with
  `cmd/migrate` (golang-migrate, ADR-0012). The API does not auto-migrate;
  `make api` applies pending migrations before starting, and deployments run
  `migrate up` as a separate step. Multi-row mutations (transfers, funded asset
  purchases, ownership transfer, invitation acceptance) run in a database
  transaction.
- **Configuration**: environment variables only (`internal/config`). No `.env`
  file is read by the binary itself; `make api` sources `apps/api/.env` for
  local development.
- **Observability**: JSON logs via `log/slog`, including request ID, method,
  path, status, latency, and recovered panics. Query strings, bodies, tokens,
  and financial data are never logged.

### API conventions

- All routes are under `/api/v1` (ADR-0005).
- Requests and responses are JSON with `snake_case` fields. Errors use one
  envelope, with optional field-level `details` for validation failures:

  ```json
  {
    "error": {
      "code": "validation_error",
      "message": "amount must be greater than zero",
      "details": [{ "field": "amount", "code": "must_be_positive", "message": "…" }]
    }
  }
  ```

- Top-level resources are `/me`, `/spaces`, and `/invitations`. Financial
  resources are nested under the space:
  `/spaces/{space_id}/accounts`, `/categories`, `/transactions`,
  `/assets`, `/reports/overview`, `/members`, and `/invitations`.
- Authorization is derived from membership on every request: non-members get
  `404` for a space and everything nested under it; members without the
  required role get `403`.
- `GET /api/v1/health` is liveness: the process is running. It never touches
  the database.
- `GET /api/v1/ready` is readiness: it pings the database and returns `503`
  with `{ "status": "not_ready", "checks": { "database": "unavailable" } }`
  when a dependency is down.
- Money is integer minor units plus the space's ISO 4217 base currency
  (ADR-0006); format only at the edge. Asset purchase prices and quantities are
  validated explicitly; quantities are descriptive decimal strings and never
  used in money arithmetic.
- Auth endpoints: `/auth/register`, `/auth/login`, `/auth/refresh`,
  `/auth/logout` (public), then bearer-protected `/me` (GET/PATCH) and
  `/me/password`. Access and refresh tokens are opaque 256-bit values stored
  only as SHA-256 hashes (ADR-0013). Web clients keep the access token in
  memory and the refresh token in an `HttpOnly` cookie named `orrery_refresh`
  scoped to `/api/v1/auth`; cookie-bearing refresh/logout calls require a
  matching Origin/Referer. Mobile clients send `X-Client-Type: mobile` and
  exchange the refresh token in the JSON body. Every API response is
  `Cache-Control: no-store`.
- Space endpoints (all bearer-protected): `GET/POST /spaces`,
  `GET/PATCH/DELETE /spaces/{space_id}`. Listing and reads require membership
  (`404` for non-members); settings updates and deletion require `owner`
  (`403` otherwise). `internal/space` owns validation for space names,
  supported ISO 4217 currencies, and IANA timezones, seeds default categories
  through a shared helper also used at registration, and locks the space row
  while completing onboarding or checking the base-currency lock.
- Sharing endpoints: members `GET /spaces/{space_id}/members`, `PATCH/DELETE
  /members/{user_id}`, `DELETE /members/me` (leave); invitations `GET/POST
  /spaces/{space_id}/invitations`, `DELETE /spaces/{space_id}/invitations/{id}`,
  inbox `GET /invitations`, and accept/decline under
  `/invitations/{id}/accept|decline`; ownership transfer `POST
  /spaces/{space_id}/ownership/transfer`. Membership mutations lock the space
  row first to serialize role, invitation, leave, and ownership changes.
  Non-members get `404`, members lacking the required role get `403`, and
  invitation state errors use the SRS conflict codes. Expired pending
  invitations are transitioned lazily before space-scoped invitation actions.
- Ledger endpoints (bearer, space-scoped): accounts under
  `/spaces/{space_id}/accounts` (with `/archive` and `/unarchive` actions),
  categories under `/spaces/{space_id}/categories` (with `/archive`,
  `/unarchive`, and optional `reassign_to_category_id` on delete), and
  transactions under `/spaces/{space_id}/transactions` (GET list with filters +
  cursor, POST create with optional `Idempotency-Key`, GET, PUT full replace,
  DELETE). All members read; owner/editor mutate; viewers get `403`. Account
  balances are read from `account_balances`. Creation of accounts and
  transactions requires completed onboarding and takes a share lock on the
  space row, serializing safely with onboarding/currency edits. Transaction
  create/update locks referenced account/category rows to preserve the
  archived-reference rules, and idempotency replays stored responses for 24
  hours.
- Asset endpoints: `GET/POST /spaces/{space_id}/assets`, `GET/PUT/DELETE
  /spaces/{space_id}/assets/{asset_id}`; each asset is one purchase lot valued
  at cost. A funded purchase takes a share lock on its account row (the same
  lock transactions use) and reduces that account's derived balance; asset
  updates/deletes change the derived delta automatically. Overview:
  `GET /spaces/{space_id}/overview?month=YYYY-MM` runs in a read-only
  repeatable-read transaction and returns monthly summary, net worth, asset
  allocation/summaries, five recent transactions, and empty-state flags.

## Frontend (`apps/web`)

- **Feature-first**: `src/features/<feature>` owns UI, hooks, and API calls for
  that feature. `src/components` holds only genuinely reusable layout and UI.
- **Routing**: React Router with `AppShell` as the persistent layout. Each
  feature exports a page component registered in `src/app/router.tsx`.
- **Server state**: TanStack Query. `src/lib/api.ts` is the single fetch
  wrapper; feature hooks call typed functions built on it. Every query is keyed
  by the active space id and invalidated after mutations.
- **Styling**: Tailwind CSS v4 with design tokens declared in
  `src/styles/index.css` under `@theme`. Use token utilities (`bg-surface`,
  `text-ink`, `bg-neutral-900`, `rounded-panel`, `shadow-panel`) instead of
  scattering arbitrary hex values.
- **API base URL**: `VITE_API_BASE_URL` (default `/api/v1`). In development,
  Vite proxies `/api` to the Go API; in production the web app and API can be
  served behind the same origin.
- **Space context**: the shell shows the active space and its currency;
  switching spaces changes all data views. Role-aware UI hides or disables
  actions the current member cannot perform; the server remains authoritative.

### PWA

`vite-plugin-pwa` generates the manifest and a Workbox service worker for the
production build:

- App shell assets are precached and client-side routes fall back to
  `index.html`.
- Registration uses `autoUpdate`, so a new deployment refreshes the cached
  shell.
- Manifest metadata and icons live in `vite.config.ts` and `public/icons/`.
- API responses are deliberately **not** cached yet (ADR-0007). Offline reads
  and writes need an explicit sync, idempotency, and conflict strategy once they
  are prioritized.

## Mobile (`apps/mobile`)

See [`docs/MOBILE_PLAN.md`](MOBILE_PLAN.md) for the implementation plan,
[`apps/mobile/mockup/index.html`](../apps/mobile/mockup/index.html) for the
interactive UI mockup, and [ADR-0014](ADR/0014-mobile-client-stack-and-shared-client.md)
for the stack and shared-client decisions.

Scaffolded stack: Expo + React Native + TypeScript (strict), Expo Router, and
TanStack Query. The current scaffold includes:

- `app/` routes: `(auth)` sign-in/register, `onboarding`, `(tabs)` Overview,
  Activity (transactions), Accounts, Assets, More; `transaction/new`,
  `transaction/[id]` detail/edit, `account/new`, `account/[id]` edit,
  `category/new`, `category/[id]` edit, `categories`, `asset/new`,
  `asset/[id]` edit, `server-settings`, `space-switcher`, `space/new`,
  `space/edit`, `space-settings`, `space/members`, `space/invitations`,
  `inbox`, and `account-settings` routes.
- `src/session`: session bootstrap via `refreshSession`, SecureStore refresh
  token storage, in-memory access token, space selection, onboarding completion.
- `src/theme/tokens.ts`: Private Ledger colors/radii/fonts ported from
  `DESIGN.md` and `catalog.ts`; Hanken Grotesk and Spectral bundled locally via
  Expo font packages.
- `src/lib/api.ts`: mobile-mode `@orrery/api-client` (`X-Client-Type: mobile`,
  body refresh tokens, SecureStore hooks).
- `src/server`: configurable backend origin. `EXPO_PUBLIC_API_BASE_URL` (or the
  dev host) is the build-time default; `ServerProvider` loads/persists an
  on-device override in SecureStore, applies it with `ApiClient.setBaseUrl`,
  appends `/api/v1`, and clears local tokens/session when the server changes.
  The auth screens and More link to the server connection settings with a
  health check and reset-to-default action.
- `src/features`: transaction editor (create/edit/delete, field mapping,
  idempotency, type-aware accounts), account editor (create/edit/archive/
  delete), category editor (create/rename/archive/delete with reassignment
  flow), and asset editor (purchases at cost, class picker, optional funding
  account with debit preview, edit/delete confirmation). Space screens cover
  create/edit/delete, members/roles/ownership transfer, invitations and inbox;
  account settings covers display name and password change. `src/components`
  holds brand mark, headers, pickers, action sheets, glyphs, floating add
  action, read-only banner, editor guard, paper background, primitives, and
  net-worth dial. Viewer access hides mutation controls and editors are blocked
  from create/edit routes; owner-only controls are hidden from editors/viewers.
  Queries use space-scoped keys and invalidate affected views after mutations.

Rules that remain in force:

- Use the same `/api/v1` contract, username/password authentication, space
  scoping, and error envelope through `@orrery/api-client`.
- Store refresh credentials in OS-protected secure storage (`expo-secure-store`),
  never plain app storage; keep access tokens in memory only.
- Keep platform-specific UI inside `apps/mobile`; share only framework-agnostic
  contracts/client code in `packages/`.
- No persisted financial data or offline writes in M7 (ADR-0007). Queries stay
  in memory and clear on sign-out/session expiry. An offline device banner from
  `expo-network` appears in headers/auth screens; API failures show explicit
  retry states.
- Release configuration: `apps/mobile/eas.json` profiles (development, preview,
  production), 1024px icon/adaptive/splash assets, and the release checklist in
  `docs/MOBILE_RELEASE.md`. Maestro smoke flow lives in `apps/mobile/.maestro/`.

## Shared client (`packages/api-client`)

`@orrery/api-client` is exported as TypeScript source through root npm
workspaces and used by both web and mobile. It owns the endpoint helpers, types,
`ApiError`, auth-aware fetch, single-flight refresh, and `Idempotency-Key`
support. `apps/api/openapi.yaml` is the contract; the Go drift test fails CI
when router operations and the document disagree.

## Data domains

| Domain | Responsibility |
| --- | --- |
| Identity | Users (username/password), sessions, password change; recovery TBD |
| Spaces | Personal and shared containers, settings, onboarding, currency lock |
| Membership | Roles, invitations, member management, ownership transfer, leave |
| Accounts | Cash, bank, e-wallet, credit card, and other balances |
| Categories | Per-space income/expense classification: seeded defaults (rename/archive) and custom categories (create, rename, archive, delete with transaction reassignment) |
| Transactions | Income, expense, and transfers with source/target accounts |
| Assets | Purchase lots at cost (gold, silver, stocks, bonds, property, vehicle, other), optional funding account |
| Reporting | Per-space monthly income/expense summary, net worth, asset allocation |

The physical schema, ERD, constraints, indexes, and derived-balance rules are
documented in [DATABASE.md](DATABASE.md) and implemented in
`apps/api/migrations/000001`–`000003`. `cmd/migrate` applies them with version
tracking, dirty-state protection, and an advisory lock (ADR-0012).

## Local development

| Service | URL / port |
| --- | --- |
| Web (Vite) | <http://localhost:5173> |
| API | <http://localhost:8080> |
| PostgreSQL | `localhost:5432` (`orrery` / `orrery`) |

Ports and credentials are overridable through the `.env` files and
`compose.yaml`.
