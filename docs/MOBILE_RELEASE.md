# Orrery Mobile — Release & Beta Checklist

| Field | Value |
| --- | --- |
| Status | Phase 5 hardening — beta ready, public store launch gated by M6 |
| App name | Orrery |
| Slug / scheme | `orrery` / `orrery://` |
| iOS bundle ID | `com.orrery.mobile` |
| Android package | `com.orrery.mobile` |
| Related | [MOBILE_PLAN](MOBILE_PLAN.md) · [ADR-0014](ADR/0014-mobile-client-stack-and-shared-client.md) · [DESIGN.md](../DESIGN.md) |

## Backend model

The app is not hard-coded to one backend:

- `EXPO_PUBLIC_API_BASE_URL` is the optional **build-time default server origin**
  (no `/api/v1` needed; the app always appends `/api/v1`).
- Users can override the server on-device from the auth page globe button or
  **More → Server connection**; the URL is persisted in SecureStore, can be
  health-tested, and can be reset to the build default.
- Switching servers clears the local refresh token, access token, and query
  cache and returns to sign-in.
- Production builds should point at an HTTPS endpoint (or leave the default
  unset and have users enter their hosted HTTPS URL). Plain HTTP is intended for
  local development; Android/iOS release policies block cleartext HTTP unless a
  build explicitly permits it.

## EAS setup

EAS is configured in `apps/mobile/eas.json` with `development`, `preview`, and
`production` profiles. Before the first cloud build:

```bash
cd apps/mobile
npx eas-cli login
npx eas-cli init            # links the Expo project and writes the projectId
npx eas-cli build --profile development --platform android
npx eas-cli build --profile development --platform ios
```

- `development`: dev-client build for local Metro testing and Maestro.
- `preview`: internal-distribution build for testers (TestFlight / Play internal
  testing after submit).
- `production`: store build; `autoIncrement` bumps the platform build number
  from the local app config. Commit the bumped `app.json` after each store build.
- There are no secrets in the app bundle. `EXPO_PUBLIC_*` values are public
  build-time defaults only.
- Submit with `npx eas-cli submit --platform android|ios --profile production`
  after configuring store credentials in EAS.

## Assets

- `assets/images/icon.png` — 1024×1024 full-bleed carbon tile with the white
  Orrery mark.
- `assets/images/adaptive-icon.png` — 1024×1024 transparent foreground for
  Android adaptive icons (background `#0a0a0a`).
- `assets/images/splash-icon.png` — 1024×1024 rounded carbon tile on the
  `#ebebe9` paper splash background.
- `assets/images/favicon.png` — web/favicon fallback.
- Fonts: Hanken Grotesk 400/500/600/700 and Spectral 400/500/600 bundled from
  the Expo Google Fonts packages (only the used weights).

## Verification before a beta build

Run from the repository root:

```bash
make test                 # Go (incl. OpenAPI drift), shared client, web
make lint                 # go vet, shared/mobile typecheck, web ESLint
make build                # API binaries + web PWA
npm run mobile:export:check
cd apps/mobile && npx expo-doctor
```

Manual smoke test on a device or simulator:

1. Cold launch shows Sign in; the bottom-right globe opens Server connection.
2. Test connection, save a server, and sign in or register.
3. New registration lands on onboarding; finish setup; Overview populates.
4. Add/edit/delete an expense, income, and transfer; verify Activity, overview,
   and account balances update.
5. Accounts: add/edit, archive/unarchive, delete unused vs activity fallback.
6. Categories: create, rename, archive, delete custom with reassignment;
   default category has no delete.
7. Assets: purchase at cost with and without a funding account; edit price/account
   and delete; verify net worth and account balance changes.
8. Spaces: create, switch, edit name/timezone, currency lock; members/role
   changes, invite/accept/decline/revoke, transfer ownership, leave, delete.
9. Viewer access: read-only banner, no FAB, no edit/delete, guarded editor
   routes; editor cannot see owner-only controls.
10. Account settings: display name save; password change signs out and old
    sessions fail.
11. Turn on airplane mode: offline banner appears; failed reads show retry and
    never show stale balances as current.
12. Dynamic type / screen reader pass on sign-in, quick add, and sharing.

## Store metadata and privacy

- **Short description**: A calm, private ledger for income, expenses, accounts,
  and asset purchases — personal or shared in spaces.
- **Full description**: Orrery keeps your books in spaces, each with its own
  base currency, accounts, categories, transactions, and asset purchases.
  Record income and expenses against accounts, transfer between accounts, and
  track assets at purchase price — gold, silver, stocks, bonds, property,
  vehicles, and more. Share a space with invited members using owner, editor,
  and viewer roles, without sharing a login. No bank connections, no live
  market prices, and no advertising trackers.
- **Privacy declarations**: collect username, optional display name, and
  user-entered financial records solely to provide the account and sync between
  the user's devices and their space members; data in transit is HTTPS and
  stored on the user's chosen Orrery backend; no analytics/ads SDKs; no sale of
  data; no bank credentials collected. Provide a privacy policy URL before
  public submission.
- **Data safety (Play) / App Privacy (iOS)**: account identifiers (username,
  display name) and financial info entered by the user; not used for tracking;
  encrypted in transit; users can request deletion by the backend operator
  until in-app account deletion ships.
- **Screenshots needed**: Overview, Activity + transaction detail, Add
  transaction, Accounts, Assets, Categories, Space settings/members, Server
  connection. Capture from the real app, not only the HTML mockup.

## Known limitations / launch gates

- **Public store launch is gated by M6**: self-service account deletion and
  data export endpoints/UI (PRD/PRS privacy controls, SRS-PRIV-001–003) are not
  implemented yet. Internal TestFlight / Play internal testing is appropriate
  for the beta.
- No offline financial data or offline writes (online-only by design;
  ADR-0007). The app shell opens offline with banner and retry states.
- No push notifications or email invitations; invitations are in-app inbox
  only.
- No self-service password recovery (no email stored).
- No biometric app lock, widgets, tablet-specific layout, or dark mode.
- Asset values are always purchase price; no live pricing, sales, or gain/loss.
- Account deletion / data export must be added to More → Account settings when
  the M6 API endpoints land.

## Rollback and updates

- EAS keeps every build; promote/roll back by distributing the previous build
  through TestFlight / Play Console.
- EAS Update is not configured yet. When added, use it only for JS-only fixes
  compatible with the installed native runtime; native module or permission
  changes require a new store build.
- The configurable server URL means a bad backend can be worked around by
  users switching servers without an app update; never rely on that to ship
  breaking API changes (SRS-API-006 additive-only v1 contract).
