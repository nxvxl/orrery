# Orrery Mobile Client — Implementation Plan

| Field | Value |
| --- | --- |
| Status | Phase 0–5 implemented; beta highlighted, public launch gated by M6 |
| Date | 2026-12-29 |
| Milestone | M7 — Mobile client (post-MVP) |
| Related | [PRD](PRD.md) · [SRS](SRS.md) · [Architecture](architecture.md) · [ADR-0008](ADR/0008-defer-mobile-with-react-native-expo.md) · [ADR-0013](ADR/0013-auth-session-transport.md) · [DESIGN.md](../DESIGN.md) |

## 1. Purpose

This plan turns the reserved `apps/mobile` placeholder into a concrete build
plan for the Orrery React Native client. It covers scope, architecture, shared
code, data and auth flows, the mobile design system, testing, release, and the
order of work.

**Progress (2026-12-29):** Phase 0 is complete — OpenAPI 3.1 at
`apps/api/openapi.yaml` with a router drift test, root npm workspaces,
`@orrery/api-client`, and ADR-0014. Phase 1 is scaffolded in `apps/mobile`:
Expo Router, SecureStore session, sign-in/register, onboarding, space switcher,
tab shell, live Overview, and More/sign-out. Core Phase 2 is implemented:
transactions list/filters/search/pagination, detail, create/edit/delete for
income/expense/transfer, and full accounts create/edit/archive/delete. Assets
and sharing/settings remain for Phase 4. Runtime server configuration is in
place: env default plus on-device override from the auth page or More, with
health test, reset-to-default, and session reset on change. Phase 3 is done:
category management (create/rename/archive/delete with in-use reassignment) and
asset purchases (at-cost totals, allocation, optional funding account with
debit preview, edit/delete confirmations). Phase 4 is done: create/switch
spaces, space settings with timezone/base-currency lock and delete, members and
roles, ownership transfer, leave space, username invitations and inbox,
account settings (display name, password change), and role-aware viewer/editor/
owner UI across all ledger screens. Phase 5 hardening is implemented: offline
banner via expo-network, accessibility labels/headers, 1024px store icons and
adaptive/splash assets, EAS profiles in `eas.json`, a Maestro smoke flow, and
the release/beta checklist in `docs/MOBILE_RELEASE.md`. Public store launch
still waits on M6 privacy controls (account deletion and data export).

Two companion deliverables live with this plan:

- `apps/mobile/mockup/index.html` — an interactive, high-fidelity UI mockup of
  the core mobile screens using the existing "Private Ledger" design system.
- `apps/mobile/mockup/README.md` — how to open the mockup and what to review.

The plan assumes the web MVP and `/api/v1` are the source of truth. The mobile
app is a thin presentation client: business rules, validation, membership
checks, and money arithmetic stay in the API and database.

## 2. Current baseline

Already available and reusable:

- **API**: all MVP endpoints under `/api/v1` — auth, profile, spaces,
  sharing, accounts, categories, transactions, assets, and overview — with
  the single error envelope and field-level `details`.
- **Mobile auth flow**: `X-Client-Type: mobile` returns the refresh token in
  the JSON body for register, login, refresh, and logout; refresh rotation and
  reuse detection are implemented server-side (ADR-0013).
- **Money rules**: integer minor units, space base currency, opaque UUIDs,
  `YYYY-MM-DD` dates, `YYYY-MM` months, and `snake_case` JSON.
- **Design system**: "The Private Ledger" — design tokens in
  `apps/web/src/styles/index.css`, data palette in
  `apps/web/src/mockup/catalog.ts`, brand mark and icons in
  `apps/web/public/`, documented in `DESIGN.md`.
- **Web client reference**: feature flows, API calls, error mapping,
  role-aware controls, and copy in `apps/web/src/features/`.

Gaps that block a clean mobile start:

1. **No checked-in OpenAPI document.** SRS-API-005 requires the complete
   `/api/v1` contract to be documented before `apps/mobile` is scaffolded.
   This is the first Phase 0 task.
2. **No shared package.** `packages/` is empty; `apps/web/src/lib/api.ts`
   is a web-oriented client (uses `import.meta.env`, cookies, and browser
   credentials). It must be split into a framework-agnostic client.
3. **No workspace tooling.** `apps/web` has its own `package.json` and
   lockfile; the root has no `package.json` or workspace configuration.
4. **No mobile ADR.** ADR-0008 sets the Expo + React Native direction, but the
   concrete tooling, navigation, storage, and release choices should be
   recorded (proposed ADR-0014).

## 3. Scope

### 3.1 In scope for the first mobile release (M7)

ADR-0008 makes feature parity with web the default unless explicitly narrowed.
The recommendation is **full MVP feature parity**, delivered in phases so the
core ledger ships first:

- **Identity**: register, sign in, sign out, session restore/refresh, change
  password, view profile, edit display name.
- **Onboarding**: finish the default "Personal" space (base currency + timezone)
  and explain seeded categories.
- **Spaces**: list, switch, create, rename, change timezone, change base
  currency while unlocked, delete with explicit confirmation.
- **Sharing**: member list and roles, change role, remove member, leave space,
  transfer ownership, invite by username, pending invitations with revoke,
  invitation inbox with accept/decline.
- **Overview**: month navigation, income/expenses/net savings/savings rate,
  net worth with account/asset breakdown and orrery dial, recent transactions,
  asset allocation at cost, honest empty states, pull-to-refresh.
- **Transactions**: list with cursor pagination, search, type/account/category/
  date filters, day grouping, detail, create/edit/delete for income, expense,
  and transfer, idempotency keys, server field errors mapped to fields.
- **Accounts**: list with total and archived section, create/edit, archive/
  unarchive, delete only when unused (offer archive on `account_has_activity`).
- **Categories**: income/expense lists with default/custom distinction, create,
  rename, archive/unarchive, delete custom category with reassignment flow.
- **Assets**: list, total at purchase cost, allocation by class, create/edit/
  delete purchase lots, optional funding account with balance preview and
  confirmation, "at purchase cost" labelling everywhere.
- **States**: loading, empty, error, offline/unavailable with retry, rate
  limited, forbidden, onboarding required, session expired, removed membership.
- **Platform**: iOS and Android, safe areas, dynamic type, screen reader
  labels, 44pt touch targets, light-only theme (matching the ledger identity),
  reduced motion respected.

### 3.2 Explicitly out of scope for M7

- Offline financial data, persisted query cache, and offline write capture
  (PRD §3.2, ADR-0007). The app bundle always opens; data requires a connection.
- Push notifications, email invitations, biometric app lock, home-screen
  widgets, watch apps, and tablet-specific layouts (revisit post-beta).
- Live asset prices, valuations, gains/losses, sales, budgets, or any other
  PRD non-goal.
- Public-launch privacy controls (data export, account deletion) until their
  backend endpoints exist in M6; add them to mobile when the API lands.
- Dark mode and per-space accent colors (the design system has neither).

## 4. Target architecture

### 4.1 Recommended stack

| Area | Choice | Notes |
| --- | --- | --- |
| Runtime | Expo SDK (latest stable at kickoff) + React Native + TypeScript strict | Use development builds; do not depend on Expo Go for native modules. Pin the SDK in the repo. |
| Navigation | Expo Router (file-based, native stack + tabs) | Deep-link friendly; routes mirror the screen map below. |
| Server state | TanStack Query v5 | Same mental model as web; keys are space-scoped; no persisted cache. |
| Session/UI state | React Context + small hooks | Session machine, active space id, theme; avoid a global state library unless a concrete need appears. |
| Storage | `expo-secure-store` for refresh token; `@react-native-async-storage/async-storage` (or `expo-sqlite/kv-store`) for the last-selected space id only | Never persist financial records, notes, or access tokens. |
| API | `@orrery/api-client` in `packages/` | Framework-agnostic; injects fetch, base URL, token provider, and client type. |
| Fonts | `expo-font` + local Hanken Grotesk and Spectral assets | Reuse the same WOFF/TTF sources as web; no runtime font CDN. |
| Icons | `lucide-react-native` + `react-native-svg` | Same icon families as web; glyph tiles use the shared data palette. |
| Forms | Controlled React Native inputs + shared validation helpers | Server `422` `details` map onto the same field keys. |
| Native UI | `react-native-safe-area-context`, `@react-native-community/datetimepicker`, `expo-haptics`, `expo-localization`, `expo-crypto` | Haptics are subtle and disabled with reduced motion. |
| Styling | StyleSheet + `src/theme/` tokens (recommended) | Direct port of `DESIGN.md` tokens; fewer build risks than a Tailwind runtime. NativeWind is the fallback if it accelerates delivery without fidelity loss. |
| Build/release | EAS Build (development, preview, production profiles) + EAS Submit | Store builds from CI; environment via `EXPO_PUBLIC_API_BASE_URL`. |
| Testing | Jest + React Native Testing Library, Maestro E2E, API contract tests | Unit tests for money/validation/role gates; E2E for phase acceptance flows. |

### 4.2 Monorepo and shared packages

Recommendation: adopt **npm workspaces at the repository root** so web, mobile,
and shared packages resolve from one lockfile.

```text
orrery/
├── package.json                 # private, workspaces: apps/*, packages/*
├── apps/
│   ├── web/                     # existing Vite PWA, migrated to the workspace
│   └── mobile/                  # Expo Router app
│       ├── app/                 # routes: (auth), (onboarding), (tabs), modals
│       ├── src/                 # features/, components/, theme/, lib/
│       ├── assets/              # icons, splash, fonts
│       └── mockup/              # this UI mockup (design reference)
└── packages/
    ├── api-client/              # @orrery/api-client
    └── domain/                  # @orrery/domain (only when the second consumer exists)
```

`packages/api-client` should contain:

- Request/response types matching the OpenAPI document (generated or
  hand-written with a drift check), including the error envelope and field
  errors.
- `ApiError` and response parsing for `400/401/403/404/409/422/429/5xx`.
- One endpoint function per API operation, with no React, DOM, or React Native
  imports.
- Auth-aware transport: inject `getAccessToken`, `refreshSession`, and
  `onSessionExpired`; support `X-Client-Type: mobile` or web cookies via a
  `clientType` option; single-flight refresh and one retry after a `401`.
- Idempotency key support on transaction creation.
- No global mutable token state owned by the package; the app supplies it.

`packages/domain` is optional at first. Extract only pure, duplicated logic such
as money parsing/formatting, date helpers, account/asset/category catalogs, and
role capability checks once the mobile screen work proves the need. Do not
share React components or Tailwind styles.

Workspace migration risk: `apps/web` currently has its own lockfile. Move it to
the root in one PR (root workspace config, single lockfile, Makefile/CI paths),
verify `make web`, `make test`, and `make build` before adding mobile code.
Rollback is simply reverting that PR.

### 4.3 Mobile app structure

```text
apps/mobile/
├── app/
│   ├── _layout.tsx              # providers: fonts, query client, session, safe area
│   ├── index.tsx                # session/bootstrap redirect
│   ├── (auth)/sign-in.tsx
│   ├── (auth)/register.tsx
│   ├── onboarding.tsx
│   ├── (tabs)/
│   │   ├── _layout.tsx          # carbon header + 5-tab bottom bar
│   │   ├── index.tsx            # Overview
│   │   ├── activity.tsx         # Transactions
│   │   ├── accounts.tsx
│   │   ├── assets.tsx
│   │   └── more.tsx
│   ├── transaction/new.tsx      # modal
│   ├── transaction/[id].tsx     # detail + edit/delete
│   ├── asset/new.tsx            # modal
│   ├── asset/[id].tsx
│   ├── account/[id].tsx
│   ├── categories.tsx
│   ├── space/new.tsx
│   ├── space/settings.tsx
│   ├── space/members.tsx
│   ├── space/invitations.tsx
│   └── account-settings.tsx
├── src/
│   ├── features/                # overview, transactions, accounts, assets, categories, spaces, auth, settings
│   ├── components/              # layout, glyphs, buttons, fields, sheets, states
│   ├── theme/                   # tokens, typography, spacing, shadows
│   ├── lib/                     # query client, format/parse wrappers, device helpers
│   └── session/                 # session context and secure storage adapter
├── assets/fonts, assets/icons
└── app.config.ts / eas.json
```

### 4.4 Navigation and information architecture

- **Tabs (five, matching the web mobile shell)**: Overview, Activity
  (Transactions), Accounts, Assets, More.
- **Header**: carbon field with brand mark, space chip (opens space switcher),
  white signal quick-add `+` (opens the transaction modal), and avatar (opens
  More). Viewers do not see the quick-add control; a read-only banner explains
  why.
- **Space switcher**: bottom sheet over the current screen listing every space
  with initials tile, currency, role, and member count, plus create-space and
  space-settings actions. Switching resets navigation to that space's Overview
  and updates every space-scoped query key.
- **Modals / stack screens**: transaction editor, filters, asset purchase
  editor, account editor, category editor/reassign, invite member, ownership
  transfer, delete confirmations. iOS uses native modal presentation; Android
  uses full-screen modal routes so the carbon header stays consistent.
- **Quick capture**: the header `+` and Overview's primary action open the same
  transaction modal with Expense selected by default. The amount field is
  focused first, currency chip shows the space currency, and the account label
  follows type ("Paid from", "Received into", "From"/"To").
- **Back behavior**: Android hardware back closes modals and sheets before
  navigating back; unsaved forms confirm before discarding when dirty.

### 4.5 Session and API flows

```text
App launch
  -> read refresh token from SecureStore
  -> POST /auth/refresh  { refresh_token }   (X-Client-Type: mobile)
  -> store rotated refresh token in SecureStore
  -> keep access token in memory only
  -> GET /me + GET /spaces
  -> if default space onboarding incomplete -> /onboarding
  -> else -> last-selected space (if still a member) or first space
```

- **Refresh serialization**: one refresh in flight shared by all failed
  requests. A `401` triggers refresh + one retry; a failed refresh clears the
  session and routes to sign-in with the intended destination remembered.
- **Rotation**: every refresh returns a new `refresh_token`; persist it before
  releasing the in-flight lock. Reuse detection on the server means losing a
  rotated token can revoke the family, so writes to SecureStore must succeed
  before the next refresh attempt.
- **Sign out**: call `POST /auth/logout` with the body refresh token (best
  effort), delete SecureStore keys, clear the QueryClient, cancel in-flight
  queries, and return to sign-in.
- **Password change**: `POST /me/password` revokes all sessions server-side;
  client clears local session and routes to sign-in.
- **Query keys** (all space-scoped keys include `spaceId`):
  `['me']`, `['spaces']`, `['inbox']`,
  `['space', spaceId, 'overview', month]`,
  `['space', spaceId, 'accounts', { includeArchived }]`,
  `['space', spaceId, 'categories', { includeArchived }]`,
  `['space', spaceId, 'transactions', filters]`,
  `['space', spaceId, 'transaction', id]`,
  `['space', spaceId, 'assets']`,
  `['space', spaceId, 'members']`,
  `['space', spaceId, 'invitations']`.
- **Invalidation map** (examples):
  - transaction create/update/delete -> transactions (all filter variants), the
    transaction detail, overview (all months), accounts (balances), accounts
    total, spaces? no.
  - account create/update/archive/delete -> accounts, overview.
  - asset create/update/delete -> assets, overview, accounts (if funded).
  - category create/rename/archive/delete -> categories, transactions (if
    reassigned), overview.
  - member/invitation/space changes -> spaces, members, invitations, inbox;
    deleting or leaving a space -> remove that space's queries and select
    another space.
- **Mutation policy**: no optimistic updates for money-moving writes. Disable
  submit while pending, generate one `Idempotency-Key` per create attempt, keep
  the user's input on failure, and show a named success toast/snackbar before
  refreshing affected views. Use `useInfiniteQuery` with the opaque cursor for
  transactions (default 50, cap 100). Pull-to-refresh on list and overview
  screens; refetch on app foreground.
- **Error mapping**: `ApiError.details[]` maps `field -> message` for forms;
  codes with dedicated UX include `unauthenticated`, `invalid_credentials`,
  `rate_limited` (show `Retry-After`), `onboarding_required`,
  `base_currency_locked`, `account_has_activity`, `category_in_use`,
  `category_is_default`, `already_member`, `invitation_exists`,
  `invitation_expired`, `invitation_not_pending`, `cannot_modify_owner`,
  `owner_must_transfer`, `target_must_be_editor`, and
  `idempotency_conflict`. A removed-member `404` on the active space returns
  the user to the space list with an explanation.

### 4.6 Offline and network behavior

The MVP is online-only for data (ADR-0007):

- Do **not** add a TanStack Query persister or cache financial responses on
  disk. The in-memory cache is cleared on sign out.
- Detect connectivity with `expo-network`/NetInfo and show a persistent ink
  banner ("You're offline — live data is unavailable") when disconnected.
- On request failure, show a dedicated unavailable state with a **Try again**
  action; never render stale balances as current.
- Disable or guard submits while offline; preserve form input so retry does
  not lose work.
- No background sync or write queue in this milestone.

### 4.7 Design system in React Native

- **Tokens**: port `DESIGN.md`, `apps/web/src/styles/index.css`, and
  `apps/web/src/mockup/catalog.ts` into `src/theme/tokens.ts` (paper, ink, line,
  carbon, signal, income/expense/transfer, account-type, asset-class, and
  category-topic tones) and `src/theme/typography.ts`.
- **Rules that must survive the port**: chrome stays achromatic; hue only on
  data (amounts, glyph tiles, charts, legends); one signal per viewport; short
  corners (8/6/4/2); no pill buttons; Spectral for money figures and amount
  inputs; cost-basis labels and the gold "at cost" stamp; fixed ink initials
  tile for spaces; ruled-paper ground and carbon statement panels with a faint
  24px ruling.
- **Components**: `Screen`, `AppHeader`, `TabBar`, `Panel`, `DarkPanel`,
  `Figure`, `StatusChip`, `GlyphTile` (account/asset/category), `Avatar`,
  `SpaceMark`, `Button`, `IconButton`, `Field`, `AmountField`, `Segmented`,
  `Sheet`, `ConfirmDialog`, `EmptyState`, `ErrorState`, `OfflineBanner`,
  `Toast`, and the `NetWorthDial`.
- **Fonts**: bundle Hanken Grotesk (400–700) and Spectral (400–600) locally;
  load before hiding the splash screen to avoid figure reflow.
- **Accessibility**: 44pt minimum touch targets, dynamic type with sensible
  caps on display figures, accessibility roles/labels/hints, modal focus
  handling, error text announced, status not conveyed by color alone, contrast
  from tokens, reduced-motion checks around haptics/transitions.
- **Motion**: keep it minimal — sheet/modal transitions, pressed key-edge
  states, subtle dial progress. No ambient animation beyond reduced-motion-safe
  ornament.

### 4.8 Security and privacy

- Refresh token only in OS-protected secure storage (Keychain / Keystore);
  access token in memory only; no tokens or financial data in logs, crash
  reports, or analytics.
- HTTPS-only API base URL in preview/production; fail closed on misconfigured
  non-local HTTP builds. No certificate pinning in MVP (evaluate post-beta).
- Clear QueryClient and in-memory session on sign out, password change, and
  session expiry. Avoid showing financial details in app-switcher snapshots
  where practical (native privacy cover on background, implement if low-cost).
- No third-party analytics or advertising SDKs in M7. Store privacy labels must
  reflect account identifiers and user-entered financial records.
- Keep error text plain-language and free of raw server payloads; never render
  JSON error bodies.

## 5. Delivery plan

Estimates are indicative for one experienced React Native engineer with design
support; use them for sequencing, not commitments.

| Phase | Outcome | Key work | Acceptance gate | Size |
| --- | --- | --- | --- | --- |
| **0. Contract & foundation** | Mobile can build against a stable shared client | Author OpenAPI 3.1 for `/api/v1`; add drift check; root npm workspaces; extract `packages/api-client`; migrate web to the package without behavior change; write ADR-0014 (mobile stack, storage, release); finalize mockup review | OpenAPI covers every route in `router.go`; CI checks contract; web lint/test/build pass from workspace; shared client unit tests cover refresh, retry, error envelope, mobile body flow | 2–3 days |
| **1. Shell & session** | Signed-in user lands on the right space | Scaffold Expo app + dev build; fonts/tokens; providers; Expo Router groups; theme primitives; sign-in/register; onboarding; SecureStore session restore + refresh; sign out; password change; More/account basics; CI job (lint, typecheck, unit, `expo export`) | Cold launch restores session; expired access token refreshes once and rotates in SecureStore; onboarding completes Personal space; sign-out clears cache | ~1 week |
| **2. Daily ledger** | The core loop works on a phone | Overview data + month switcher + dial + recent + allocation + pull-to-refresh; transactions infinite list, day groups, search, filter sheet; transaction detail; quick-add modal for expense/income/transfer with validation, idempotency, field errors; delete confirm; accounts list + balances; error/empty/offline states | Register -> onboard -> add account -> add expense/income/transfer -> balances and overview update; duplicate taps do not duplicate records; 320–430pt layouts have no clipped figures | ~1.5–2 weeks |
| **3. Full ledger parity** | All financial data can be managed | Account create/edit/archive/unarchive/delete + activity fallback; category management incl. delete with reassignment; assets list/allocation, purchase editor, funded account handling, edit/delete confirmations; cost-basis copy audit; empty states | Account with activity offers archive; custom category in use requires same-kind replacement or archive; funded asset create/edit/delete debits/credits correctly and is never counted as expense | ~1.5 weeks |
| **4. Spaces, sharing & settings** | Shared books work end to end | Space switcher sheet; create space; settings (rename/timezone/currency lock/delete); members with roles; invite by username; pending invitations + revoke; inbox accept/decline; transfer ownership; leave space; viewer read-only UI; editor hides owner-only controls | Owner invites editor -> accept -> editor records -> viewer read-only; role changes take effect on next refetch; removed member is returned to space list with explanation; owner cannot leave without transfer | ~1 week |
| **5. Hardening & beta** | Installable beta build on both stores | Accessibility pass (screen reader, dynamic type, focus, contrast); performance (FlatList tuning, image/font loading, startup); Maestro E2E for core journeys; contract smoke tests; EAS build profiles + store metadata, icons/splash, privacy declarations; TestFlight / Play internal testing; bug bash | All phase acceptance flows pass E2E; no P0/P1 accessibility or crash issues; EAS production build installs and completes core journeys against staging; rollback path documented | ~1 week |

Total: roughly **6–7 weeks** for full MVP parity, or ~4 weeks for a core-only
release (Phases 0–2 plus minimal settings) if sharing and category management
are deferred. The recommended path is full parity in the phased order above.

### 5.1 Testing strategy

- **Unit (Jest)**: shared api-client (auth refresh, single-flight, error
  parsing, idempotency header, query serialization), money parse/format with
  IDR/USD/EUR exponents, date/month helpers, role capability gates, form
  validation, error-code to message mapping.
- **Component (RNTL)**: form error mapping, disabled submit while pending,
  viewer read-only controls, empty/error/offline states, cost-basis labels,
  delete confirmation naming the record, category reassignment flow.
- **E2E (Maestro)**: register -> onboard -> account -> expense -> income ->
  transfer -> asset purchase -> overview; filter/search/edit/delete; create
  space -> invite -> accept -> role change; offline/retry with mocked or
  disabled network.
- **Contract**: run shared client against a disposable API/PostgreSQL in CI or
  nightly; OpenAPI drift check catches undocumented route/field changes.
- **Manual**: VoiceOver/TalkBack pass, large text, small device, Android back
  behavior, keyboard avoidance, session rotation/expiry, rate-limit messaging.

### 5.2 CI and release

- Add a mobile CI job: install from workspace lockfile, `tsc --noEmit`, ESLint,
  Jest, `expo-doctor`, and a bundle sanity check (`expo export`).
- EAS profiles: `development` (dev client), `preview` (internal distribution
  against staging), `production` (store builds). Environment values are
  `EXPO_PUBLIC_API_BASE_URL`; no secrets live in the app bundle.
- App icons and splash use the existing Orrery mark and paper/carbon palette.
- Release checklist: store listings, privacy policy URL, data safety form,
  screenshots from the real app (not only the mockup), version/build numbers,
  beta tester groups, and rollback plan via EAS build history. Use EAS Update
  only for JS-only fixes compatible with the current native build; avoid OTA
  for native module changes.

## 6. Risks and mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| OpenAPI drifts from Go handlers | High — wrong types at runtime | Generate/check the spec in CI from the router or add contract tests before scaffolding; mobile uses shared types |
| Token rotation loss on crash/refresh race | High — session family revoked | Single-flight refresh; persist rotated refresh token before retrying; test with mocked SecureStore failures |
| Design fidelity drifts from web | Medium — two visual systems | Token port + shared data catalog + screenshot review against mockup; component inventory; no ad-hoc hex values |
| Money input/format bugs on mobile keyboards | High — trust damage | Exact minor-unit parsing helpers shared/tested; currency chip; reject excess precision; numeric keypad (`decimal-pad`); server remains authoritative |
| Offline behavior confuses users | Medium — stale figures shown as current | No persisted Query cache; explicit unavailable state with retry; disable writes offline; clear offline banner |
| Scope creep from "parity" | High — delays core loop | Phase gates above; explicitly defer push/biometrics/widgets/dark mode/offline writes; review any additions against PRD |
| Keyboard, safe-area, and Android back edge cases | Medium — broken forms/navigation | Test on small Android device + iPhone; KeyboardAvoidingView per screen; modal routes; dirty-form back confirmation |
| Workspace migration breaks web tooling | Medium — blocks existing app | One isolated PR; run web test/lint/build; rollback by reverting workspace commit |
| Store review/privacy declarations | Medium — release delay | Prepare metadata early in Phase 4; no analytics/ads; document account + financial data handling |

## 7. Decisions to confirm

| Decision | Recommendation | Alternative |
| --- | --- | --- |
| Mobile v1 scope | Full MVP parity in phases (recommended) | Core loop first (auth, overview, transactions, accounts, assets), sharing later |
| Workspace tooling | Root npm workspaces with one lockfile | Keep mobile in its own folder with a `file:` dependency on `packages/api-client` |
| Styling | StyleSheet + shared token module | NativeWind v4 with Tailwind tokens |
| Navigation | Expo Router with tabs + modal stack | React Navigation manual navigator config |
| Session storage | SecureStore for refresh, AsyncStorage for last-space id | SecureStore for both |
| Build/release | EAS Build + Submit from CI | Local native builds with `expo prebuild` |
| Quick-add pattern | Header `+` (white signal, 44pt) + Overview primary action | Center floating action button or center tab button |

## 8. Immediate next actions

1. Review and sign off on `apps/mobile/mockup/index.html` (navigation, header
   quick-add, screen set, copy, density).
2. Author the OpenAPI 3.1 document for `/api/v1` and wire a drift check into CI
   (SRS-API-005). This is the blocking prerequisite.
3. Record ADR-0014 for the mobile stack, storage, workspace, and release
   decisions; update ADR index.
4. Set up root npm workspaces and migrate `apps/web`; confirm existing
   `make test`, `make lint`, and `make build`.
5. Extract `packages/api-client` from `apps/web/src/lib/api.ts`, parameterizing
   env, fetch, token access, client type, and session-expiry handling.
6. Scaffold `apps/mobile` with Expo Router, strict TypeScript, fonts, tokens,
   providers, and the CI job.
7. Implement Phase 1 (auth + onboarding + session restore) against the shared
   client and verify the mobile refresh-token flow end to end.
