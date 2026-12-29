# ADR-0014: Mobile client stack, shared API client, and release tooling

- **Status:** Accepted
- **Date:** 2026-12-29
- **Deciders:** Orrery engineering
- **Related:** [ADR-0008](0008-defer-mobile-with-react-native-expo.md), [ADR-0013](0013-auth-session-transport.md), [ADR-0007](0007-app-shell-only-offline-for-mvp.md), [SRS](../SRS.md), [PRD](../PRD.md), [MOBILE_PLAN](../MOBILE_PLAN.md)

## Context

ADR-0008 reserved `apps/mobile` for a React Native client with Expo and
required the OpenAPI contract to be published before scaffolding. The web MVP
and `/api/v1` auth flows are now implemented, including the mobile body-token
flow in ADR-0013. The mobile client is the second consumer of the API, so the
web-only `apps/web/src/lib/api.ts` and its browser-oriented assumptions
(`import.meta.env`, refresh cookie, DOM fetch shape) need to be replaced by a
shared client. The repository also has no root workspace; `apps/web` owns its
own lockfile.

## Decision

### App stack and navigation

- Build `apps/mobile` with **Expo + React Native + TypeScript (strict)** using
  **Expo Router** for file-based navigation.
- Navigation shell: five bottom tabs (Overview, Activity, Accounts, Assets,
  More) plus modal/stack routes for transaction entry, filters, account and
  asset editors, category management, space switching/settings, sharing, and
  account settings.
- Server state uses **TanStack Query** with space-scoped query keys. No
  persisted query cache; financial data stays in memory (ADR-0007).
- Session and UI preferences use React Context and small hooks; no global state
  library is added until a concrete need appears.
- Styling uses **React Native `StyleSheet` + a local token module** ported from
  `DESIGN.md` and `apps/web/src/mockup/catalog.ts`. NativeWind is not required
  for the first release; revisit only if it can preserve the design tokens and
  reduce delivery time.

### Authentication and storage

- Access tokens remain **in memory only**.
- The refresh token is stored in **OS-protected secure storage** via
  `expo-secure-store` (Keychain / Keystore). Never store tokens or financial
  data in plain AsyncStorage.
- Mobile auth calls send `X-Client-Type: mobile`, receive `refresh_token` in
  the session JSON body, and send it back in the body for refresh/logout
  (ADR-0013). Refresh rotation is serialized single-flight by the shared client;
  the rotated token is persisted before releasing the lock.
- Non-sensitive UI preference (last-selected space id) may use AsyncStorage or
  `expo-sqlite/kv-store`; switching spaces resets navigation to that space's
  Overview.
- The app is online-only for data for the first release. Offline shell/bundle
  still opens; failed requests show an explicit unavailable state with retry
  and never present stale balances as current.

### Shared workspace and API client

- Use **root npm workspaces** (`apps/web`, `apps/mobile`, `packages/*`) with one
  root `package-lock.json`. Migrate `apps/web` in the same change and keep its
  lint/test/build behavior unchanged.
- Extract the framework-agnostic client to **`packages/api-client`**
  (`@orrery/api-client`): types matching `apps/api/openapi.yaml`, `ApiError`
  and envelope parsing, endpoint functions, idempotency key support, and
  auth-aware transport with injectable `clientType`, storage hooks, fetch,
  base URL, and session-expiry callback.
- Packages export TypeScript source; no package build step is required for web
  or mobile bundlers. `packages/domain` is deferred until a second concrete
  consumer of pure domain helpers exists.
- The Go API remains the source of business rules. `apps/api/openapi.yaml` is
  the checked-in contract, and
  `apps/api/internal/httpapi/openapi_test.go` fails CI when documented
  operations drift from the chi router (SRS-API-005).

### Build, test, and release

- Use **EAS Build** (development, preview, production profiles) and EAS Submit
  for iOS and Android. Environment configuration uses
  `EXPO_PUBLIC_API_BASE_URL`; no secrets are embedded in the app bundle.
- Testing: Jest + React Native Testing Library for units/components, Maestro
  for core E2E journeys, shared-client unit tests in `packages/api-client`, and
  the Go contract drift test. CI runs shared-client typecheck/tests, web
  lint/tests/build, and Go vet/tests/build.
- App icons and splash reuse the Orrery mark and Private Ledger palette. Store
  metadata and privacy declarations must reflect account identifiers and
  user-entered financial records; no third-party analytics or advertising SDKs
  ship in the first release.

## Consequences

### Positive

- Web and mobile share one API contract and one auth/refresh implementation;
  drift is caught by tests instead of duplicated fixes.
- Mobile refresh tokens never touch plain app storage, and access tokens remain
  memory-only.
- One lockfile and workspace scripts make shared-client changes atomic across
  clients.

### Negative / trade-offs

- Migrating web to root workspaces changes local commands and CI paths once.
- Exporting TypeScript source from a workspace means consumers must rely on
  their bundler/typechecker for package compilation; this works for Vite,
  Vitest, and Expo Metro but rules out plain Node execution without a loader.
- EAS adds a cloud build dependency; local native builds remain possible via
  `expo prebuild` as an escape hatch.
- StyleSheet requires explicit token usage instead of utility classes; the
  token module and component inventory must be reviewed for fidelity.

## Alternatives considered

- **Keep the API client duplicated in each app** — rejected; auth refresh
  rotation and error handling are subtle and must stay identical.
- **Publish a compiled JS package with a build step** — safer for plain Node,
  but adds build ordering complexity for web/mobile with no runtime benefit;
  revisit if a non-bundled consumer appears.
- **Use `workspace:*` protocol** — not supported by npm workspaces in this
  repository setup; `"*"` resolves to the local workspace package.
- **Persist TanStack Query data for mobile offline reads** — rejected for M7 by
  ADR-0007/PRD non-goals; would require an explicit sync and conflict strategy.
- **NativeWind or a heavy UI kit** — rejected for now; the Private Ledger
  system is compact and specific, and direct StyleSheet components keep
  fidelity and bundle size predictable.
