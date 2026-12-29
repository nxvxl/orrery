# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Individuals first, shared groups second.

Primary users are individuals who want to manage their own money and are willing to record activity manually in exchange for clarity and privacy:

- **The steady earner** — salaried, one or two bank accounts, wants fast expense entry, a monthly income/expense summary, savings rate, and a private default space.
- **The multi-account juggler** — freelance or side income across bank, e-wallet, and cash; wants real balances in one list, transfers between accounts, and separate spaces with their own currencies.
- **The asset builder** — buys gold, silver, stocks, or bonds; wants quick asset purchases recorded at cost, an optional paying account, totals, and allocation.

Secondary users are **household or group organizers** — partners, families, or small groups tracking shared money, typically a treasurer managing a separate shared space without sharing a login.

Adoption context: privacy-conscious, mobile-first users comfortable installing a PWA or using a web app, who prefer a manual-first tool over handing bank credentials to an aggregator.

## Product Purpose

Orrery is a personal and shared finance app for tracking income, expenses, accounts, and asset purchases inside one or more **spaces** — a self-contained set of books that can be private or shared with invited members.

Users sign in with a username and password, record where money sits (cash, bank accounts, e-wallets, credit cards, other), record income and expenses against source/target accounts, move money between accounts with transfers, and record asset purchases such as gold, silver, stocks, and bonds at the price paid. A per-space overview brings monthly cash flow, account balances, asset allocation, and net worth together.

Success means a new user can register, set up their personal space, and record a first income or expense within three minutes without a dead end; members can trust one reconciled view of monthly income, expenses, net savings, account balances, asset purchases, and current net worth per space. The primary product metric is **Weekly Active Trackers**: authenticated users who save at least one transaction or asset purchase in any space in a 7-day window. Private-beta targets include ≥ 60% activation, ≤ 3 minute median time to first transaction, ≥ 30% week-4 habit, ≥ 25% sharing adoption, ≥ 40% asset adoption, zero confirmed cross-user/cross-space access or production money-calculation defects, and passing PWA installability and core accessibility checks (targets are hypotheses to validate).

## Positioning

Orrery organizes money into a **space**: a self-contained set of books — personal or shared — with its own base currency, timezone, accounts, categories, transactions, assets, and members. Sharing happens by inviting existing users by username with `owner`, `editor`, or `viewer` roles, so a household or group tracks shared money without sharing one login or mixing it with personal money.

It is deliberately manual-first: no bank, card, or brokerage connections, and no live market prices. Asset purchases are recorded at purchase price with an optional funding account that is debited atomically, and totals are always labelled as purchase cost. Privacy is a feature: financial data is never used for advertising, never written to logs or analytics, and visible only to members of its space.

## Operating Context

- Users record transactions and asset purchases manually on phone and desktop; the web app is an installable PWA that works standalone with a precached app shell.
- Each space has one base currency and one reporting timezone; a user can keep separate spaces for different contexts or currencies and switches between them in the shell.
- Typical workflows: first-run onboarding (default "Personal" space, base currency, timezone, default categories), adding accounts, daily expense/income entry, transfers, recording asset purchases (with or without a funding account), monthly space check-ins across months, managing categories, inviting and managing members, and reviewing overview figures.
- Offline behavior is app-shell only in the MVP: the shell opens offline and shows an explicit unavailable state with retry; financial data and mutations require a connection, and stale balances are never shown as current.
- Evaluation and development context: product truth lives in `docs/PRD.md` and `docs/SRS.md`, technical decisions in `docs/ADR/` (0001–0011), and system boundaries in `docs/architecture.md`. The API is the source of truth for business rules; the future React Native client must be served by the same `/api/v1` contract.
- MVP UI copy is English only; formatting uses locale-aware `Intl` APIs and IANA timezones.

## Capabilities and Constraints

Confirmed MVP capabilities:

- **Identity:** username/password registration and sign-in, optional display name, username read-only in MVP, password change revoking all sessions, no email address required. Self-service forgotten-password recovery is deferred and is not an MVP or public-launch requirement; until then a forgotten password means losing access.
- **Spaces and sharing:** one default "Personal" space per user plus any number of additional spaces; owner can rename, change timezone, change base currency only while no account or asset exists, and delete with explicit warning naming affected data and members; invite existing registered users by username as `editor` or `viewer`; in-app accept/decline; 7-day invitation expiry, revoke while pending, no access until accepted; exactly one owner; ownership transfer; members can leave; owner must transfer ownership before leaving.
- **Accounts:** cash, bank, e-wallet, credit card, or other, with opening balance and derived current balance; credit cards can carry negative balances; accounts with activity can be archived but not deleted, and archived accounts still count toward totals and net worth.
- **Categories:** practical default income/expense categories per space; custom categories can be created, renamed, archived/unarchived, and deleted; kind is fixed at creation; deleting an in-use custom category requires reassigning transactions to another active category of the same kind or archiving; default seeded categories cannot be deleted.
- **Transactions:** income, expense, and transfer; expenses use a source account, incomes use a target account, transfers use distinct source/target accounts in the same space; transfers are excluded from income, expenses, and savings rate; edit/delete adjusts all balances and summaries; browse newest first, filter by type/account/category/date range, search notes; validation errors tied to fields; duplicate-submission protection.
- **Assets:** purchase entries with name, class (`gold`, `silver`, `stocks`, `bonds`, `property`, `vehicle`, `other`), total purchase price, purchase date, optional quantity/unit and note; optional source account debited atomically; not counted as an expense; edit/delete adjusts linked account balances; valued at purchase price only, with no live prices, valuation history, gain/loss, or sales.
- **Overview:** per-space selected calendar month showing total income, total expenses, net savings, and savings rate (shown as unavailable when income is zero; negative savings represented accurately), previous-month navigation, current net worth as account balances plus asset purchase prices with a visible breakdown, recent transactions, asset allocation by class, and asset purchase dates; figures reconcile with underlying records and update for every member after committed changes.
- **Platform:** installable PWA (manifest, icons including maskable, standalone display, service worker), responsive from 320 CSS pixels to wide desktop with phone bottom navigation and desktop sidebar, safe-area handling, explicit offline/unavailable states with retry, and a versioned `/api/v1` REST/JSON API exposed for the future React Native client.
- **Privacy and lifecycle:** before public launch, users can export their personal data and data of spaces they belong to, and delete their account with clear handling of owned and shared spaces.

Durable constraints and non-goals for the MVP:

- One base currency and one timezone per space; no multi-currency within a space, exchange rates, or conversion.
- Money uses integer minor units; multi-row mutations (transfers, funded asset purchases, ownership transfer, invitation acceptance, category reassignment, edits/deletes affecting balances) are atomic; amounts never use floating point.
- Strict space isolation: non-members get `404`; role checks are server-authoritative; viewers are read-only; editors cannot manage space or members.
- Out of scope for MVP: bank/card/e-wallet/brokerage connections and imports, live prices or manual valuations, budgets/savings goals, recurring or scheduled transactions, bill reminders, receipt OCR, custom roles beyond owner/editor/viewer, comments/activity feeds/public share links, moving records between spaces, shared user accounts, tax/invoicing/business accounting, financial advice or AI recommendations, offline financial data or write capture, and a native mobile app (the PWA bridges this gap).

Explicitly undecided facts (from PRD §12):

- When and by which route password recovery is added post-MVP (recovery codes vs. optional email).
- Whether post-MVP invitations need email or push delivery beyond the in-app inbox.
- Whether crypto or other asset classes are added later, and whether assets ever support manual valuations or sales.
- Member/space abuse-control thresholds before beta.
- Launch markets and first supported currencies.
- Applicable compliance obligations (e.g., GDPR, CCPA, local rules) for launch markets.

## Brand Commitments

- **Name:** Orrery — a mechanical model of the solar system. The name and the flat orrery mark (central sun, two tilted orbit tracks, two orbiting bodies) reinforce the instrument-grade "Private Ledger" identity: every account, space, and asset kept in its own known orbit.
- **Voice and tone:** calm, direct, non-judgmental. Use "income" and "expenses" rather than "good/bad spending"; avoid guilt-based nudges, shame language, noisy upsells, and dashboards that shout.
- **Honesty commitments:** cost-basis assets are always labelled "at cost" or "purchase price", never as market value or with gain/loss; empty states are honest and never fake sample numbers as real data; destructive actions name the record and require confirmation; failures explain what happened in plain language and preserve input.
- **No dark patterns:** no pre-checked marketing consent, no forced notification permission prompts, no fake urgency, no hidden fees, no nagging install prompts.
- **Existing brand assets:** Orrery mark as `BrandMarkArt` in `apps/web/src/mockup/components/glyphs.tsx` and `BrandMark` in `apps/web/src/components/ui/brand-mark.tsx` (carbon tile, white central sun, two tilted orbit tracks, two orbiting bodies); matching app icons and favicons at `apps/web/public/` (`favicon.svg`, `apple-touch-icon.png`, `icons/icon-192.png`, `icons/icon-512.png`, `icons/icon-maskable-512.png`, `icons/icon.svg`). The instrument-grade "Private Ledger" visual system is documented in `DESIGN.md` and implemented by the frontend mockup; tokens live in `apps/web/src/styles/index.css`.

## Evidence on Hand

- `docs/PRD.md` (v0.3, product direction confirmed): goals, personas, MVP scope, journeys, functional requirements, UX/content requirements, release plan, risks, assumptions, open questions.
- `docs/SRS.md` (v0.3): testable requirements (`SRS-AUTH`, `SRS-PRO`, `SRS-SP`, `SRS-MEM`, `SRS-ACC`, `SRS-CAT`, `SRS-TXN`, `SRS-AST`, `SRS-RPT`, `SRS-PWA`, `SRS-UI`, `SRS-API`, `SRS-PRIV`, NFRs) with acceptance checks.
- `docs/architecture.md` and `docs/ADR/0001`–`0011`: system boundaries, domain model, API conventions, stack decisions.
- `README.md` and `Makefile`: implemented M0 foundation — Go API health/readiness, React PWA shell with navigation and placeholder pages, PostgreSQL Compose setup, CI.
- Real content, data, demos, testimonials, case studies, press, or production metrics: **none exist yet**. Do not fabricate customer quotes, adoption numbers, pricing, benchmarks, or testimonials. Beta success metrics are targets, not results.

## Product Principles

1. **Calm by default.** No shame language, noisy upsells, or dashboards that shout. Financial clarity should feel grounding.
2. **Capture first, organize later.** Adding a transaction or asset purchase needs only the essentials; extra detail is optional, and depth sits one level below the space overview.
3. **Shared without sharing logins.** Every person uses their own account; sharing happens through space invitations with clear roles.
4. **Numbers must be trustworthy.** Balances and reports always reconcile with underlying records; cost-basis assets are labelled as cost, never market value; empty states are honest, not fake zeros.
5. **Privacy is a feature.** Financial data is never used for advertising, never written to logs or analytics, and is visible only to members of its space. The PWA is easy to install and behaves like an app, without nagging prompts or dark patterns.

## Accessibility & Inclusion

- Target **WCAG 2.2 Level AA** for core web flows: keyboard operation, visible focus, semantic landmarks and headings, programmatic labels for inputs, error identification tied to fields, status messages, minimum contrast (4.5:1 normal text, 3:1 large text), target size, and reflow at 320 CSS pixels (400% zoom at 1280 px).
- Honor `prefers-reduced-motion`; never convey status by color alone; remain usable at 200% text zoom.
- Primary touch controls meet WCAG 2.2 target-size minimums with a preferred minimum of 44×44 CSS pixels; respect safe-area insets in standalone PWA mode.
- Before private beta, pass automated accessibility checks plus a manual keyboard/screen-reader pass for register/sign-in, transaction entry, transfer, asset purchase, space switching, and member management.
- MVP is English-only with user-visible strings kept out of deep component logic for later localization; money and dates use locale-aware `Intl` formatting and IANA timezones.
