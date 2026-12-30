# Orrery Mobile

Expo + React Native + TypeScript client for Orrery, targeting the same
`/api/v1` contract as the web PWA. See
[ADR-0014](../../docs/ADR/0014-mobile-client-stack-and-shared-client.md) for the
stack decision and [`docs/MOBILE_PLAN.md`](../../docs/MOBILE_PLAN.md) for the
phased plan.

## Run it

From the repository root:

```bash
make setup      # creates env files and installs workspace dependencies
make api        # start the Go API on :8080 (needs `make db-up`)
make mobile     # start the Expo dev server
```

Or directly:

```bash
npm run start --workspace @orrery/mobile
```

The default server address comes from `EXPO_PUBLIC_API_BASE_URL` (a server
origin such as `http://192.168.1.20:8080`; the app appends `/api/v1`
automatically). Without it, development defaults to `http://localhost:8080`
(iOS simulator/web), `http://10.0.2.2:8080` (Android emulator), or the Metro
LAN host on physical devices.

The server is also changeable at runtime on the device: **Sign in / Register →
Server → Change** (before login) or **More → Server connection** (signed in),
with a connection test, a reset-to-default action, and persistence across
launches. Switching servers clears local session tokens and returns to sign-in,
so the same build can connect to any hosted backend.

## What is implemented (Phases 1–5)

- Expo Router with `(auth)` sign-in/register, onboarding, tab shell
  (`overview`, `activity`, `accounts`, `assets`, `more`), and a space-switcher
  modal.
- SecureStore-backed refresh token + in-memory access token via
  `@orrery/api-client` in mobile mode (`X-Client-Type: mobile`).
- Private Ledger theme tokens and bundled Hanken Grotesk / Spectral fonts.
- Live Overview screen: net worth with orrery dial, month summary with month
  navigation, interactive daily cash-flow and expense-category charts
  (square-root bar scaling, tap-to-inspect, empty states), recent activity,
  asset allocation at purchase cost, error/loading states, and pull-to-refresh.
- **Transactions (Phase 2)**: month navigation, cash-flow summary, note search,
  type chips, account/category filters, cursor-paginated list grouped by day,
  transaction detail, and create/edit/delete for income, expense, and transfer
  with server field errors, idempotency keys, and delete confirmations.
- **Accounts (Phase 2)**: account total with active/archived breakdown, account
  list with derived balances, create/edit with opening balance and type picker,
  archive/unarchive, and delete with activity fallback.
- Server connection settings (`ServerProvider` + `server-settings`): env
  default, runtime override stored on-device, connection test, reset, and
  session reset when switching backends.
- **Categories (Phase 3)**: expense/income lists with default/custom/archived
  chips, create, rename, archive/unarchive, edit, and custom-category deletion
  with in-use reassignment to an active same-kind replacement; default
  categories stay protected from deletion.
- **Assets (Phase 3)**: total at purchase cost with the gold "At cost" stamp,
  allocation bar and legend, purchase-lot list, create/edit/delete purchases
  with class picker, purchase price, date, optional quantity/unit, optional
  funding account with debit preview, and delete confirmation stating whether
  an account is credited.
- **Spaces & sharing (Phase 4)**: create additional spaces, rename/change
  timezone, base-currency lock display, delete space with warning, leave space
  for non-owners, member roles (owner/editor/viewer), change role, remove
  member, transfer ownership to an editor, invite by username, pending
  invitations with revoke, and invitation inbox with accept/decline.
- **Role-aware UI**: viewers see a read-only banner and no mutation controls;
  editors do not see owner-only settings, invitations, or member management.
- **Account settings (Phase 4)**: edit display name, view read-only username,
  change password (revokes sessions and returns to sign-in).
- More screen with profile, categories, space settings & sharing, inbox,
  account settings, server connection, and sign-out.
- Phase 5 hardening: offline device banner (`expo-network`), accessible labels
  and headers, 1024px store icons/adaptive/splash assets, EAS development/
  preview/production profiles (`eas.json`), and Maestro smoke flow
  (`.maestro/`). See [`docs/MOBILE_RELEASE.md`](../../docs/MOBILE_RELEASE.md).

## Android APK from CI

The `Android APK` GitHub Action (`.github/workflows/android-apk.yml`) builds a
sideloadable release APK on pushes that touch the mobile app or client package,
and can also be run manually from the Actions tab (**Run workflow**). It runs
`expo prebuild` and `./gradlew assembleRelease`, then uploads the result as the
`orrery-android-<version>` artifact (30-day retention). The APK is signed with
the generated debug keystore, suitable for local testing and internal beta
sideloads, not for Play Store submission. Set an optional repository variable
`EXPO_PUBLIC_API_BASE_URL` to bake in a default backend server origin.

## Planning and mockup

- [Interactive UI mockup](mockup/index.html) — open directly in a browser; see
  [`mockup/README.md`](mockup/README.md).
- [Mobile plan](../../docs/MOBILE_PLAN.md) — scope, architecture, phases, and
  acceptance gates.
- [Release & beta checklist](../../docs/MOBILE_RELEASE.md) — EAS profiles,
  assets, verification, store metadata, and launch gates.
