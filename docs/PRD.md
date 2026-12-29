# Orrery — Product Requirements Document (PRD)

| Field | Value |
| --- | --- |
| Status | Draft v0.3 — product direction confirmed |
| Last updated | 2026-12-28 |
| Product owner | TBD |
| Related documents | [SRS](SRS.md) · [ADRs](ADR/README.md) · [Architecture](architecture.md) |

> **Changes in v0.3:** the shared container is named **space**; the
> `owner` / `editor` / `viewer` role model and ownership transfer are confirmed;
> password recovery is deferred to a later release; the asset purchase model
> (cost basis, optional funding account, class list) is confirmed; custom
> categories can be created, edited, and deleted.
>
> **Changes in v0.2:** username/password authentication, multiple spaces
> (personal or shared with invited members), income/expense transactions using
> source/target accounts, and assets recorded as purchases at cost instead of
> manually re-valued holdings.

## 1. Summary

Orrery is a personal finance app for **tracking income and expenses** and
**tracking assets you buy**, organised into one or more **spaces**. A
space is a self-contained set of books: a user can keep a private space
for themselves, or create one and invite other people to track shared finances
together. Every space has its own accounts, categories, transactions, and
assets.

Users sign in with a **username and password**. Inside a space they record
where money sits (bank accounts, cash, e-wallets, cards), record income and
expenses against source/target accounts, move money between accounts with
transfers, and record asset purchases such as gold, silver, stocks, and bonds
at the price paid. The overview brings monthly cash flow and net worth together.

The product ships first as an installable React PWA backed by a Go API. A React
Native mobile client is planned after the core API and flows are validated.

This document defines the **what and why**. Testable system behavior lives in
the [SRS](SRS.md); technical decisions live in the [ADRs](ADR/README.md).

## 2. Problem

People managing money — alone or with others — face recurring problems:

1. **Cash flow is fragmented.** Income and spending are spread across bank
   accounts, e-wallets, cash, and cards. Seeing a single monthly picture means
   stitching together apps and spreadsheets.
2. **Shared money is awkward to track.** Couples, families, and small groups
   either share a login to a finance app (no accountability, no privacy) or
   keep separate spreadsheets that drift out of sync.
3. **Assets are missing from daily finance tools.** Gold, stocks, bonds, or
   other purchases are recorded in spreadsheets or forgotten, so "what I own"
   and "what I am worth" are guesses.
4. **Manual tracking has to be fast to stick.** Complex setup, bank
   connectivity requirements, or dozens of fields create friction and get
   abandoned.

Orrery addresses this with personal and shared spaces, fast manual entry,
clear account balances, transfer support, a simple purchase-price asset
register, and one trustworthy net-worth view — without asking for bank
credentials or live market feeds in the MVP.

## 3. Goals and success metrics

### 3.1 Product goals

| ID | Goal |
| --- | --- |
| G1 | Let a new user register with a username and password, set up their personal space, and record their first income or expense within three minutes. |
| G2 | Let a user keep multiple separate spaces and collaborate in a shared space through username invitations and simple roles. |
| G3 | Give users one trustworthy view of monthly income, expenses, net savings, account balances, asset purchases, and current net worth per space. |
| G4 | Make asset purchases easy to record at cost and visible in net worth without pretending to know live market prices. |
| G5 | Deliver an installable, responsive, accessible PWA that feels at home on a phone and a desktop. |
| G6 | Build an API-first foundation that supports a future React Native client without rework. |
| G7 | Earn trust through accurate money handling, strict user and space isolation, and privacy-conscious defaults. |

### 3.2 Non-goals for the MVP

- Bank, card, e-wallet, or brokerage connections and automatic imports.
- Live asset prices, market feeds, manual valuation history, unrealized
  gain/loss, asset sales, or lot/holding grouping.
- Multiple currencies inside one space, exchange rates, or currency
  conversion. Each space has one base currency; different spaces may use
  different currencies.
- Email addresses as a required account field, email verification, email
  invitations, or email notifications.
- Self-service forgotten-password recovery in the MVP. This is planned as a
  later enhancement; until then, a forgotten password means losing access to
  the account.
- Budgets, envelopes, savings goals, or spending recommendations.
- Recurring or scheduled transactions, bill reminders, and receipt OCR.
- Custom roles beyond owner/editor/viewer, comments, activity feeds, or public
  share links.
- Moving accounts, transactions, or assets between spaces.
- Shared/household ownership of a user account; sharing happens through
  space membership.
- Tax calculation, invoicing, or business accounting.
- Financial advice or AI-generated recommendations.
- Offline access to financial data or offline write capture.
- A native mobile app (the PWA bridges this gap until the React Native client
  starts).

These are candidates for post-MVP discovery, not permanent exclusions.

### 3.3 Success metrics (private beta targets)

Targets are hypotheses to validate during the private beta; baselines do not
exist yet.

| Metric | Definition | Beta target |
| --- | --- | --- |
| Activation | New users who finish default-space setup (currency + timezone) and save at least one transaction within 24 hours of registration | ≥ 60% |
| Time to first transaction | Median elapsed time from first authenticated app load to first saved transaction | ≤ 3 minutes |
| Habit (W4) | Activated users who save a transaction or asset purchase in any space in week 4 after registration | ≥ 30% |
| Sharing adoption | Activated users who create or join a space with at least two members within 14 days | ≥ 25% |
| Asset adoption | Activated users who add at least one asset purchase within 14 days | ≥ 40% |
| Trust guardrail | Confirmed cross-user or cross-space data access, or money-calculation defects in production | 0 |
| Reliability guardrail | Money-moving requests ending in an unexpected server error | < 1% |
| Experience guardrail | PWA installability checks pass; core Lighthouse accessibility checks pass | Pass |

The primary product metric is **Weekly Active Trackers**: authenticated users
who save at least one transaction or asset purchase in any space in a 7-day
window.

### 3.4 Product principles

- **Calm by default.** No shame language, noisy upsells, or dashboards that
  shout. Financial clarity should feel grounding.
- **Capture first, organize later.** Adding a transaction or asset purchase
  needs only the essentials; extra detail is optional.
- **Shared without sharing logins.** Every person uses their own account.
  Sharing happens through space invitations with clear roles.
- **Numbers must be trustworthy.** Balances and reports always reconcile with
  underlying records. Cost-basis assets are labelled as cost, never as market
  value. Empty states are honest, not fake zeros.
- **Privacy is a feature.** Financial data is never used for advertising, never
  written to logs or analytics, and is visible only to members of its space.
- **Installable, not intrusive.** The PWA is easy to add to a home screen and
  behaves like an app, without nagging prompts or dark patterns.
- **Progressive depth.** Space overview first; accounts, transactions,
  assets, and members one level down. Advanced investing and budgets come later.

## 4. Target users

Orrery is for individuals who want to manage their own money and are willing to
record activity manually in exchange for clarity and privacy, and for small
groups who want to track shared money without sharing a password.

| Persona | Situation | Primary needs | What success feels like |
| --- | --- | --- | --- |
| **The steady earner** | Salaried, one or two bank accounts, wants to spend less than they earn | Fast expense entry, monthly income/expense summary, savings rate, a private default space | "I know where this month went and what I kept." |
| **The multi-account juggler** | Freelance or side income across bank, e-wallet, and cash; may keep separate spaces for personal and side work | One list of accounts with real balances, transfers between accounts, multiple spaces with own currencies | "I can see all my money in one place without adding it up myself." |
| **The asset builder** | Buys gold, silver, stocks, or bonds; previously tracked purchases in a spreadsheet or notes app | Quick asset-purchase entry at cost, optional link to the paying account, total assets and allocation | "I know what I bought, what I paid, and how it fits into my net worth." |
| **The household or group organizer** | Manages shared expenses with a partner, family, or small group; may be the treasurer | A separate shared space, invite by username, editor and viewer roles, ability to leave or transfer ownership | "We track shared money together without sharing one login or mixing it with my personal money." |

**Adoption context:** privacy-conscious, mobile-first users comfortable
installing a PWA or using a web app, who prefer a manual-first tool over handing
bank credentials to an aggregator.

## 5. MVP scope

### 5.1 In scope

- Username/password registration, sign-in/out, password change, and session
  management.
- Optional display name per user; no email address required.
- Multiple spaces per user, with a default personal space created at
  registration. Each space has its own name, base currency, timezone, and
  financial data.
- Space sharing by username invitation with `owner`, `editor`, and `viewer`
  roles, in-app accept/decline, member removal, leaving, and ownership
  transfer.
- Accounts of type cash, bank, e-wallet, credit card, and other, with opening
  balances and derived current balances inside each space.
- Default income/expense categories per space, plus custom categories that can
  be created, renamed, archived, and deleted (with reassignment of existing
  transactions when a category is in use).
- Income, expense, and transfer transactions using source and/or target
  accounts, with edit/delete, filters, and note search.
- Asset purchases (gold, silver, stocks, bonds, property, vehicle, other)
  recorded at purchase price, with an optional funding account that is debited
  atomically.
- Overview per space with monthly income, expenses, net savings, savings
  rate, account and asset totals, net worth, recent transactions, asset
  allocation, and asset purchase dates.
- Installable PWA with precached app shell and explicit offline/unavailable
  states.
- Data export and account deletion before public launch.

### 5.2 Out of scope for the MVP

Listed in [§3.2](#32-non-goals-for-the-mvp). Anything added later should be
evaluated against the product goals and recorded as a change to this PRD and the
SRS.

## 6. Key user journeys

### J1 — From sign-up to first transaction

1. A new user registers with a username and password (optionally a display
   name) and is signed in.
2. A default space named "Personal" exists. Onboarding asks for its base
   currency and timezone, defaulted from the browser, and seeds practical
   income/expense categories.
3. The overview shows an honest empty state with a clear path to "Add an
   account".
4. The user creates an account (for example, "Main bank", opening balance) and
   is guided to record a transaction.
5. They record an expense by entering amount, category, date (default today),
   optional note, and the **source account** it is paid from — or an income by
   choosing the **target account** it goes into.
6. On save, the account balance, monthly summary, and recent transactions
   update.

**Success:** the first transaction is saved in under three minutes without a
dead end.

### J2 — Keeping separate spaces

1. A user creates a new space, for example "Side project" in another
   currency, choosing its base currency and timezone.
2. They switch between "Personal" and "Side project" from a space switcher.
3. Accounts, transactions, categories, assets, and overview figures are
   completely separate per space.

### J3 — Sharing a space

1. The owner of a space invites an existing user by username and chooses a
   role: **editor** (can add and change records) or **viewer** (read-only).
2. The invited user sees the pending invitation in the app and accepts or
   declines. Until accepted, they cannot see any space data.
3. After accepting, the space appears in their space list. Editors can
   record and edit accounts, transactions, and assets; viewers can explore the
   same data but cannot change it.
4. The owner can later change an editor to viewer, remove a member, transfer
   ownership to an editor, or revoke a pending invitation. A non-owner member
   can leave the space.

### J4 — Monthly check-in

1. A member opens a space's overview and sees current net worth (accounts
   plus assets at purchase cost) and the current month's income, expenses, net
   savings, and savings rate.
2. They move to the previous month and compare.
3. They scan recent transactions, open one to correct it, or add a missed
   expense.
4. All affected balances and summaries update consistently for every member.

### J5 — Moving money between accounts

1. Inside a space, the user records a transfer from "Main bank" to
   "E-wallet" (top-up) or from "Main bank" to "Credit card" (card payment).
2. Both account balances change by the transfer amount.
3. The transfer does not appear as income or expense and does not distort the
   savings rate.
4. Editing or deleting the transfer reverses and re-applies both sides
   together.

### J6 — Buying and tracking an asset

1. Inside a space, the user records an asset purchase: name ("Antam gold
   10 g"), class (gold), total purchase price, purchase date, optional quantity
   and unit, optional note.
2. If they paid from a tracked account, they select that **source account**.
   The account balance decreases by the purchase price and the asset is added;
   the purchase is not counted as an expense.
3. The asset appears in total assets and allocation, valued at purchase cost,
   and net worth is unchanged by the purchase itself (cash converted to an
   asset). If no source account is chosen, the asset simply adds to net worth.
4. Later, they can edit the purchase details or delete the record; the linked
   account balance adjusts accordingly.

### J7 — Install and return on a phone

1. A user installs Orrery from their mobile browser to the home screen.
2. The app opens standalone, remembers the session according to the security
   policy, and lands on the last-used or first space overview.
3. If the connection is unavailable, the app shell still opens and clearly
   states that live data cannot be loaded, with a retry action — never showing
   stale balances as current.

## 7. Functional requirements

Priority uses MoSCoW: **MUST** is required for the MVP release; **SHOULD** is
strongly desired and may slip only with explicit product sign-off. Detailed
acceptance criteria and system-level behavior are in the [SRS](SRS.md).

### 7.1 Identity and access

| ID | Priority | Requirement |
| --- | --- | --- |
| PRD-AUTH-01 | MUST | A person can register with a unique username and password (optionally providing a display name), is signed in after registration, and can sign out. No email address is required. |
| PRD-AUTH-02 | MUST | A signed-in user can change their password by providing their current password. |
| PRD-AUTH-03 | MUST | Authenticated sessions expire, refresh safely, and can be revoked; signing out ends the current session and changing the password revokes all sessions. |
| PRD-AUTH-04 | MUST | A user's data is visible only to members of the space it belongs to. No user can read or modify another user's data or a space they are not a member of. |

### 7.2 Spaces and membership

| ID | Priority | Requirement |
| --- | --- | --- |
| PRD-SP-01 | MUST | Every user has one default space ("Personal") created at registration and can create any number of additional spaces. Each space has its own name, base currency, timezone, accounts, categories, transactions, assets, and members; data never leaks between spaces. |
| PRD-SP-02 | MUST | A user can list and switch between all spaces they are a member of. Owners can rename a space, change its timezone, change its base currency only until the first account or asset exists, and delete the space after explicit confirmation that warns about impact on all members and data. |
| PRD-SP-03 | MUST | An owner can invite an existing registered user by username to a space as either `editor` or `viewer`. Invitations appear in the invitee's in-app inbox, expire after seven days, can be revoked while pending, and grant no access until accepted. Invitees can accept or decline. |
| PRD-SP-04 | MUST | Each space has exactly one `owner`; the creator starts as owner. Owners manage space settings, members, invitations, ownership transfer, and deletion, and can edit financial data. Editors can read and edit financial data but cannot manage the space or members. Viewers have read-only access to space data and reports. |

### 7.3 Accounts

| ID | Priority | Requirement |
| --- | --- | --- |
| PRD-ACC-01 | MUST | An owner or editor can create and edit accounts inside a space with a name, type (cash, bank, e-wallet, credit card, or other), and opening balance. |
| PRD-ACC-02 | MUST | Each account shows a current balance derived from its opening balance and all income, expenses, transfers, and asset purchases affecting it. The account list shows the total of all account balances in the space. |
| PRD-ACC-03 | MUST | An account with no recorded activity (transactions, transfers, or linked asset purchases) can be deleted after confirmation. An account with activity can be archived but not deleted; archived accounts remain visible and continue to count toward totals and net worth. |
| PRD-ACC-04 | MUST | Credit card accounts can carry a negative balance representing money owed, and that balance is included in net worth. |

### 7.4 Categories

| ID | Priority | Requirement |
| --- | --- | --- |
| PRD-CAT-01 | MUST | Every new space starts with a practical set of default income and expense categories so the first transaction never requires category setup. |
| PRD-CAT-02 | MUST | An owner or editor can create, rename, and archive/unarchive income and expense categories within the space. "Edit" for a category means changing its name; its income/expense kind is fixed at creation. |
| PRD-CAT-03 | MUST | Archived categories are hidden from new-entry pickers but remain intact on historical transactions and in reports. |
| PRD-CAT-04 | MUST | An owner or editor can delete a custom category (one the user created). An unused custom category is deleted after confirmation. If transactions use it, the user must choose another active category of the same kind to move them to, or archive the category instead; after reassignment and deletion, all affected transactions, balances, and summaries update. Default seeded categories can be renamed or archived but not deleted. |

### 7.5 Transactions and transfers

| ID | Priority | Requirement |
| --- | --- | --- |
| PRD-TXN-01 | MUST | An owner or editor can record an expense by setting its amount, category, date (defaulting to today), optional note, and **source account** (where the money leaves), or an income by setting amount, category, date, optional note, and **target account** (where the money arrives). Category choices match the type. |
| PRD-TXN-02 | MUST | An owner or editor can edit or delete an income or expense; affected account balances and monthly summaries update consistently for every space member. |
| PRD-TXN-03 | MUST | An owner or editor can record a transfer between two accounts in the same space by selecting a source account, a target account, amount, date, and optional note. Transfers update both balances, are excluded from income, expenses, and savings rate, and cannot use the same account on both sides. |
| PRD-TXN-04 | MUST | A member can browse space transactions newest first, filter by type, account, category, and date range, and search transaction notes. |
| PRD-TXN-05 | MUST | Saving a transaction is protected against accidental duplicates from double submission or client retries, and validation errors are shown next to the relevant field. Recipients without editor access cannot create or change transactions. |

### 7.6 Assets

| ID | Priority | Requirement |
| --- | --- | --- |
| PRD-AST-01 | MUST | An owner or editor can record an asset purchase with a name, asset class (gold, silver, stocks, bonds, property, vehicle, or other), total purchase price, purchase date, optional quantity and unit, and optional note. |
| PRD-AST-02 | MUST | When recording an asset purchase, the user can optionally choose a source account in the space to represent paying for it. If chosen, that account's balance decreases by the purchase price atomically; the purchase is not counted as an expense or transfer. If no source account is chosen, no account balance changes. |
| PRD-AST-03 | MUST | An owner or editor can edit or delete an asset purchase. Changing the purchase price or source account adjusts affected account balances consistently; deleting the asset restores any linked source account balance after explicit confirmation. |
| PRD-AST-04 | MUST | In the MVP, an asset's value for totals and net worth is its purchase price. No live prices, manual valuation history, market gain/loss, or asset sale proceeds are shown. Asset purchases are recorded as separate entries for each purchase. |
| PRD-AST-05 | MUST | A member can see total assets at purchase cost, allocation by asset class, and each asset's purchase date and purchase price. Deleting or editing an asset updates totals, allocation, and net worth for every member. |

### 7.7 Overview and reporting

| ID | Priority | Requirement |
| --- | --- | --- |
| PRD-RPT-01 | MUST | A space overview shows, for a selected calendar month, total income, total expenses, net savings, and savings rate, with the ability to move to earlier months and back to the current month. |
| PRD-RPT-02 | MUST | The overview shows current net worth as the sum of all account balances and all asset purchase prices, with a visible breakdown between accounts and assets. |
| PRD-RPT-03 | MUST | The overview shows recent transactions, asset allocation by class, and each asset's purchase price and purchase date, and provides clear, useful empty states when there is no data yet. |
| PRD-RPT-04 | MUST | Summary figures reconcile exactly with underlying records. When income is zero, savings rate is shown as unavailable rather than a misleading number; negative savings are represented accurately; assets are labelled as valued at purchase cost. |
| PRD-RPT-05 | MUST | Balances, net worth, and summaries reflect committed changes the next time they are loaded, for every member of the space, including after edits and deletions. |

### 7.8 Experience and platform

| ID | Priority | Requirement |
| --- | --- | --- |
| PRD-PWA-01 | MUST | The web app is an installable PWA that meets browser installability criteria (manifest, icons including a maskable icon, standalone display, HTTPS in production, service worker). |
| PRD-PWA-02 | MUST | Core flows are usable on phone and desktop viewports: bottom navigation on small screens, sidebar navigation on large screens, a clear space switcher, usable touch targets, and no horizontal scrolling at 320 CSS pixels. |
| PRD-PWA-03 | MUST | The app shell loads when offline and shows an explicit offline/unavailable state with retry. Financial data and mutations are not available offline in the MVP, and stale data is never presented as current. |
| PRD-PLAT-01 | MUST | All business behavior is exposed through the versioned API so the future React Native client can deliver authentication, space switching, overview, accounts, transactions, and assets without web-only endpoints. |

### 7.9 Profile and settings

| ID | Priority | Requirement |
| --- | --- | --- |
| PRD-SET-01 | MUST | A user can view their username (read-only in the MVP) and edit their display name. Space-specific settings (name, base currency, timezone, members, invitations) are managed inside each space according to the user's role. |

### 7.10 Privacy

| ID | Priority | Requirement |
| --- | --- | --- |
| PRD-PRIV-01 | MUST (public launch) | Before public launch, a user can export their personal data and the financial data of spaces they belong to, and can delete their account with clear handling of spaces they own and shared spaces they participate in. |

## 8. UX and content requirements

- **Fast entry:** recording an income or expense requires type, amount,
  category, date (pre-filled with today), and one account (source for expense,
  target for income). Note is optional. The account label follows the type:
  "Paid from" for expenses, "Received into" for income, and "From"/"To" for
  transfers.
- **Space context is always clear:** the current space name and currency
  are visible in the shell; switching spaces updates all data views and
  resets navigation to that space's overview.
- **Role-aware UI:** viewers see read-only controls disabled or hidden with a
  short explanation; editors do not see owner-only member and settings actions.
  Errors explain that access may have changed if a role or membership changed
  elsewhere.
- **Simple category management:** a Categories screen lists income and expense
  categories, allows creating, renaming, archiving, and deleting custom
  categories, and makes default categories distinguishable from custom ones.
  Deleting a custom category that is used by transactions asks the user to
  choose a replacement category (same kind) and states how many transactions
  will move; alternatives are cancel or archive.
- **Honest empties:** every empty view explains what will appear there and
  offers the next action. Never fake sample numbers as real data.
- **Cost-basis honesty:** asset totals and net worth labels make clear that
  assets are valued at purchase price ("at cost", "purchase price"), not at a
  live market value.
- **Destructive actions:** deleting transactions, assets, unused accounts, and
  spaces requires confirmation that names the record being removed. Deleting
  a space warns that data will be removed for all members. Removing a member
  or revoking an invitation is confirmed and takes effect immediately.
- **Money and dates:** amounts are formatted with the space's base currency
  (correct decimal places and grouping); dates are shown in the user's locale
  and space timezone. Entry never asks for more decimal places than the
  currency supports.
- **Feedback:** saving shows success feedback and updates all affected views;
  failures explain what happened in plain language and preserve the user's
  input. Offline, permission, validation, and server errors are visually and
  textually distinct.
- **Responsive layout:** phone-first bottom navigation, desktop sidebar,
  comfortable line lengths, safe-area handling for installed iOS/Android PWAs.
- **Accessibility:** target WCAG 2.2 AA (see SRS). Visible focus, keyboard
  operation, semantic landmarks, labeled inputs, error text tied to fields,
  status not conveyed by color alone, reduced-motion support.
- **Tone:** calm, direct, non-judgmental. Use "income" and "expenses" rather
  than "good/bad spending"; avoid guilt-based nudges.
- **No dark patterns:** no pre-checked marketing consent, no forced
  notification permission prompts, no fake urgency, and no hidden fees.

## 9. Non-functional expectations

The [SRS](SRS.md) defines the testable targets. In product terms:

| Area | Expectation |
| --- | --- |
| Performance | Fast first load on a mid-range phone and responsive saves; overview usable within seconds on a typical mobile connection. |
| Reliability | Money-moving operations (including transfers and funded asset purchases) are atomic; backups exist; a failed request never leaves half-applied changes. |
| Security and privacy | Data is encrypted in transit, passwords are safely hashed, sessions are protected, financial data and credentials stay out of logs/analytics, and spaces are isolated by membership and role. |
| Accessibility | WCAG 2.2 AA for core flows on web/PWA. |
| Compatibility | Current major browsers on desktop and mobile, including installable PWA behavior on Chromium and iOS Safari. |
| Maintainability | Automated tests and linting gate changes; API contract is documented before mobile work begins. |

## 10. Release plan

| Milestone | Outcome | Scope |
| --- | --- | --- |
| M0 | Foundation (done) | Monorepo, API skeleton with health/readiness, PWA shell, CI, docs |
| M1 | Identity and spaces | Core schema and migrations, username/password auth, sessions, password change, profile, default space onboarding, create/switch/rename/delete spaces, default categories |
| M2 | Sharing | Invite by username, invitation inbox, accept/decline/revoke, roles and permission enforcement, member removal, leave, ownership transfer |
| M3 | Day-to-day money | Accounts, category management (defaults + create/edit/delete custom categories with reassignment), income/expense with source/target accounts, transfers, filters, balance derivation |
| M4 | What you own | Asset purchases at cost with optional funding account, edit/delete with balance adjustments, totals, allocation |
| M5 | One clear picture | Per-space overview reporting, empty/error/offline states, accessibility and performance pass, private beta |
| M6 | Public launch readiness | Data export and account deletion, backup/restore test, security review, OpenAPI contract, production hardening |
| M7 | Mobile client (post-MVP) | React Native with Expo: auth, spaces, overview, transactions, accounts, assets |

Milestones may overlap in design but should ship in this order so each release
can be tested against real data from the previous one.

## 11. Risks and mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Money calculation or balance bugs destroy trust | High | Integer minor units (ADR-0006), database constraints, transactional mutations, reconciliation tests, deterministic report fixtures |
| Shared-space authorization leak | Critical | Membership check on every request, role checks, 404 for non-members, 403 for insufficient role, negative tests across spaces and roles, security review before launch |
| Accidental space deletion or owner lockout | High | Typed/named confirmation warning about all members, ownership transfer flow, owner cannot leave without transferring; backup/restore |
| No self-service password recovery; a forgotten password means losing the account | Medium | Accepted for now (personal use, recovery planned later). Warn clearly at sign-up, add recovery codes or optional email post-MVP, and support data export before deletion |
| Scope expands beyond a small team's MVP capacity | High | Explicit in/out scope, MoSCoW priorities, milestone gates; sharing kept to three simple roles and in-app invites |
| Asset at-cost figures are mistaken for market value | Medium | Consistent "purchase price / at cost" labels, no gain/loss displays, explain in onboarding/help; revisit valuations post-MVP |
| Asset purchases misstate account balances | Medium | Optional funding-account flow is atomic; tests cover edit/delete; clear "Paid from" field and account balance hints |
| Manual entry feels like a chore | High | Minimum required fields, sensible defaults, quick space switching, measure time to first transaction |
| Invite-by-username reveals whether a username exists | Low | Accept for MVP (usernames are login identifiers); rate-limit invitation creation and audit suspicious attempts |
| Users expect live prices or offline data because it is an investing/finance PWA | Medium | Explicit cost-basis and online-only messaging, clear empty/offline states (ADR-0007, ADR-0011) |
| Single currency per space limits some users | Medium | Allow multiple spaces each with its own currency; write multi-currency ADR only if research justifies it |
| Mobile work diverges from the API | Medium | API-first rule, publish OpenAPI before scaffolding mobile, share only contracts/domain helpers |

## 12. Assumptions and open questions

### Assumptions

- The MVP targets individuals and small trusted groups managing personal or
  shared finances, not businesses or public communities.
- Users are willing to enter transactions and asset purchases manually; bank
  connectivity and live market prices are not required to prove value.
- The shared financial container is called a **space**; the roles are `owner`,
  `editor`, and `viewer`; ownership transfer and the "owner must transfer
  before leaving" rule are confirmed.
- Each space has one base currency and timezone; a user can create separate
  spaces for different currencies or contexts.
- Forgotten-password recovery is postponed. The MVP ships without self-service
  password reset (no email is stored); the team accepts the risk for personal
  use and plans to add recovery later.
- Asset purchases use the confirmed rules: optional funding account, classes
  `gold`, `silver`, `stocks`, `bonds`, `property`, `vehicle`, `other`, and
  cost-basis-only reporting. Sales and gain/loss are post-MVP.
- Seeded default categories are protected from deletion; custom categories can
  be created, edited, and deleted (with reassignment when in use).
- Sharing is invitation-only through registered usernames; no open directory or
  public links.
- The PWA is the only client until the API contract and core flows are stable.

### Open questions

| Question | Needed by | Owner |
| --- | --- | --- |
| After the MVP, when should password recovery be added, and by which route: recovery codes or optional email? | Post-MVP | Product + engineering |
| After the MVP, do invitations need email or push delivery, or is the in-app inbox sufficient? | Post-MVP | Product |
| Should crypto or other asset classes be added later, and should assets ever support manual valuations or sales? | Post-MVP | Product |
| How many members or spaces should a user be able to create before abuse controls are needed? | Before beta | Engineering |
| Which launch markets and currencies should be supported first? | Before M1 | Product |
| What compliance obligations (GDPR, CCPA, local rules) apply in launch markets? | Before public launch | Product + legal |

## 13. References

- [Software Requirements Specification](SRS.md)
- [Architecture Decision Records](ADR/README.md)
- [Architecture overview](architecture.md)
- [Repository README](../README.md)
