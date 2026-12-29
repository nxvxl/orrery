# Orrery — Software Requirements Specification (SRS)

| Field | Value |
| --- | --- |
| Status | Draft v0.3 — product direction confirmed |
| Last updated | 2026-12-28 |
| Related documents | [PRD](PRD.md) · [Database schema](DATABASE.md) · [ADRs](ADR/README.md) · [Architecture](architecture.md) |

> **Changes in v0.3:** the shared container is named **space**; roles and
> ownership rules are confirmed; password recovery is deferred (not an MVP or
> launch requirement); the asset purchase model is confirmed; custom categories
> can be created, edited, and deleted (with transaction reassignment when in
> use).
>
> **Changes in v0.2:** username/password authentication without email, spaces
> with membership, roles, and invitations, source/target accounts on
> transactions, and asset purchases valued at cost with an optional funding
> account.

## 1. Introduction

### 1.1 Purpose

This document specifies the behavior, interfaces, data rules, and quality
attributes of the Orrery MVP. It translates the [PRD](PRD.md) into testable
requirements for engineering, design, and QA, and serves as the reference for
the future React Native client.

### 1.2 Scope

The software covered is:

- `apps/web`: the installable React PWA.
- `apps/api`: the Go HTTP API and its PostgreSQL database.
- Supporting infrastructure for local development, CI, and production.

The MVP covers username-based identity, user profiles, multiple personal and
shared spaces, space membership and invitations, accounts, categories,
income/expense/transfer transactions with source and target accounts, asset
purchases valued at cost with optional funding accounts, a per-space
overview, PWA app-shell offline behavior, and the privacy controls required
before public launch. Items listed in
[PRD §3.2](PRD.md#32-non-goals-for-the-mvp) are out of scope. Self-service
forgotten-password recovery is deferred to a later release and is **not** an
MVP or public-launch requirement.

Requirement identifiers use `SRS-<AREA>-NNN`. Unless marked otherwise, every
requirement is **MUST** for the MVP at private-beta quality; items marked
**(public launch)** may land in milestone M6 but must be complete before public
availability.

### 1.3 Definitions

| Term | Meaning |
| --- | --- |
| Space | The top-level container for a set of books. Every financial record belongs to exactly one space. Working name (see PRD §12). |
| Membership | The link between a user and a space, carrying a role. Being a member grants access; no other relationship does. |
| Owner / Editor / Viewer | Space roles. Exactly one owner; editors can change financial data; viewers are read-only. |
| Invitation | A pending offer from an owner to an existing user, by username, to join a space with a specific role. |
| Base currency | The single ISO 4217 currency configured for a space. All money in that space uses it. |
| Minor unit | The smallest unit of a currency (for example, cents for USD or whole yen for JPY). Money is stored as integer minor units. |
| Account | A place where money sits or is owed: cash, bank account, e-wallet, credit card, or other. |
| Category | A space-scoped income or expense classification. |
| Transaction | A recorded income, expense, or transfer. In the API and UI, all three are transactions with a `type`. |
| Transfer | A transaction moving money between two accounts in the same space. Not income or expense. |
| Asset | A recorded purchase of something owned (gold, silver, stocks, bonds, property, vehicle, or other), valued at its purchase price in the MVP. |
| Purchase price | The total amount paid for an asset in space currency, stored as integer minor units. |
| Funding account | The optional space account selected as the source of payment for an asset purchase. |
| Net worth | Sum of all account balances in a space (including negative balances) plus the sum of all asset purchase prices in that space. |
| Calendar month | A month evaluated in the space's IANA timezone, independent of UTC offsets. |
| PWA | Progressive Web App. |
| App shell | The cached HTML, JavaScript, CSS, icons, and manifest required to boot the web client without network access. |
| Idempotency-Key | A client-supplied header value ensuring a repeated create request does not create duplicate records. |
| MVP | The private-beta release through public-launch readiness described in the PRD. |

### 1.4 References

- [Product Requirements Document](PRD.md)
- [Architecture Decision Records](ADR/README.md)
- [Architecture overview](architecture.md)
- IEEE 830-1998, *Recommended Practice for Software Requirements Specifications* (structure reference)

## 2. Overall description

### 2.1 Product perspective

Orrery is a new, API-first product. The Go API owns authentication,
membership authorization, validation, money arithmetic, and persistence. The
React PWA and the future React Native app are presentation clients that depend
on the same versioned REST/JSON API. PostgreSQL is the system of record.

Key architectural constraints are recorded in the ADRs: monorepo layout
(ADR-0001), Go/chi/pgx without an ORM (ADR-0002), PostgreSQL with SQL
migrations (ADR-0003), React PWA stack (ADR-0004), REST/JSON conventions
(ADR-0005), integer minor units (ADR-0006), app-shell-only offline behavior
(ADR-0007), deferred mobile work (ADR-0008), space as the shared financial
container (ADR-0009), username/password authentication (ADR-0010), and assets
valued at purchase cost (ADR-0011).

### 2.2 User classes

- **Individual user (primary):** registers with a username and password, owns
  a default personal space, may create more spaces, and may join
  spaces to which they are invited.
- **Space owner:** a user role with full control over one space (settings,
  members, invitations, ownership transfer, deletion) plus financial editing.
- **Space editor / viewer:** members with financial editing rights or
  read-only rights respectively; neither can manage the space or its members.
- **Operator/developer (supporting):** deploys the API and web app, monitors
  health/readiness, applies migrations, and manages backups. Operators have no
  in-app administrative interface in the MVP and must not inspect user
  financial data during routine operations.
- **Future mobile user:** same permissions and data as the web user; the API
  must not depend on web-only behavior.

### 2.3 Operating environment

- **Web client:** evergreen desktop and mobile browsers; installable PWA on
  Chromium-based browsers and iOS Safari 16.4+. Requires JavaScript enabled.
- **API:** Linux container, Go 1.25+ binary, outbound network access to
  PostgreSQL.
- **Database:** PostgreSQL 17 or later.
- **Development:** Go 1.25+, Node.js 22.12+, npm, Docker (for local
  PostgreSQL); see [README](../README.md).

### 2.4 Design and implementation constraints

- All API routes live under `/api/v1` and follow ADR-0005 and ADR-0009.
- Money follows ADR-0006: signed 64-bit integer minor units, no floating-point
  money arithmetic in the domain, API, or database. Individual monetary amounts
  are bounded by `9,000,000,000,000,000` minor units in absolute value.
- One base currency and one reporting timezone per space (ADR-0006,
  ADR-0009). Different spaces may use different currencies and timezones.
- Asset values follow ADR-0011: purchase price only, no live prices or
  valuation history.
- Authentication follows ADR-0010: username and password, no email address,
  no email verification, and no self-service password recovery in the MVP or
  at public launch. Recovery is planned for a later release.
- API responses are JSON (UTF-8). JSON property names are `snake_case`.
- Timestamps are RFC 3339 in UTC. Calendar dates are `YYYY-MM-DD`. Months are
  `YYYY-MM`. Timezones are IANA identifiers.
- API-exposed resource identifiers are opaque UUIDs; sequential integers must
  not be exposed.
- The web app is a static SPA served over HTTPS with a service worker; no
  server-side rendering is assumed.
- The schema evolves only through SQL migrations in `apps/api/migrations`.
- English is the only UI language in the MVP, but user-visible strings are kept
  in shared modules and formatting uses `Intl` APIs.

### 2.5 Assumptions and dependencies

- Production PostgreSQL is managed or backed up by infrastructure with
  encryption at rest; TLS is used for remote database connections.
- Production terminates TLS 1.2+ (prefer 1.3) at the edge or reverse proxy.
- Users keep reasonably accurate device clocks and remember their username and
  password. Losing a password currently means losing access to the account;
  recovery is a planned post-MVP enhancement.
- Auth/session transport is recorded in ADR-0013 (opaque hashed access and
  refresh tokens; web `HttpOnly` refresh cookie; mobile body token flow with
  `X-Client-Type: mobile`). The migration runner is golang-migrate with
  embedded SQL migrations (ADR-0012). Deployment topology is still recorded in
  an ADR before private beta.

## 3. System features

### 3.1 Identity and access

| ID | Requirement |
| --- | --- |
| SRS-AUTH-001 | A person **SHALL** register with a username and password. Username input is trimmed and lowercased, then must match `^[a-z][a-z0-9_]{2,29}$` (3–30 characters, starting with a letter; only lowercase ASCII letters, digits, and underscores). Passwords are 12–128 characters, may contain any characters including spaces, and have no forced composition rules. An optional display name (1–80 characters after trimming) defaults to the username when omitted or blank. Registration creates the user, their default personal space (SRS-SP-001), and a session (SRS-AUTH-003), and returns `201` with the user profile and session. A duplicate username (case-insensitive) returns `409` with code `username_unavailable`. No email address is collected or required. Usernames are immutable in the MVP. |
| SRS-AUTH-002 | A registered user **SHALL** sign in with username and password. The username is normalized as in SRS-AUTH-001. A wrong username, wrong password, or both **SHALL** return `401` with code `invalid_credentials` and an identical message, with no indication of which part failed. The server **SHALL** perform password-hash verification against a dummy hash when the user is not found to reduce timing differences. Successful sign-in returns `200` with the user profile and a session per SRS-AUTH-003. Sign-out revokes the current refresh session, clears any auth cookie, and returns `204`, including when no valid session is presented. Auth responses **SHALL** include `Cache-Control: no-store`. |
| SRS-AUTH-003 | Sessions **SHALL** use a short-lived access credential of at most 15 minutes and a refresh session with an absolute lifetime of at most 30 days. Refresh credentials rotate on every use; reuse of an already-rotated refresh credential revokes the entire session family. Password change revokes all sessions for the user. All session tokens have at least 256 bits of entropy and are stored only as cryptographic hashes. In the web client, access credentials are held in memory only and refresh credentials are sent in an `HttpOnly`, `Secure` (production), `SameSite=Lax` or `Strict` cookie scoped to the auth endpoints; credentials **SHALL NOT** be stored in `localStorage` or `sessionStorage`. Future mobile clients **SHALL** store refresh credentials in OS-protected secure storage. Cookie-authenticated state-changing requests **SHALL** have CSRF protection (SameSite plus Origin/Referer validation and/or a CSRF token). |
| SRS-AUTH-004 | A signed-in user **SHALL** be able to change their password by supplying the current password and a new password that satisfies SRS-AUTH-001. An incorrect current password returns `401` with code `invalid_credentials` (subject to rate limiting). On success, the password hash is replaced, **all** sessions for the user are revoked, `204` is returned, and the client redirects to sign-in. |
| SRS-AUTH-005 | Authentication, registration, and password-change attempts **SHALL** be rate-limited: at most 10 failed sign-in attempts per normalized username+IP per 15 minutes, at most 20 registration attempts per IP per hour, and at most 5 failed password-change attempts per user+IP per 15 minutes. Exceeding a limit returns `429` with code `rate_limited` and a `Retry-After` header. Sign-in responses **SHALL NOT** reveal whether a username exists; registration is the only unauthenticated endpoint that reports an existing username (`409 username_unavailable`). |
| SRS-AUTH-006 | Passwords **SHALL** be hashed with Argon2id using a unique salt of at least 16 bytes and parameters at least OWASP's minimum baseline (19 MiB memory, 2 iterations, parallelism 1). Verification uses constant-time comparison. Plaintext passwords and raw tokens **SHALL NOT** appear in logs, error messages, analytics, or API responses. Session tokens are stored only as cryptographic hashes. |
| SRS-AUTH-007 | All endpoints except health, readiness, registration, sign-in, refresh, and sign-out **SHALL** require a valid session. Authorization **SHALL** be enforced server-side on every request: space access is granted only through an active membership (SRS-MEM-001), never through client-supplied user or role claims. Non-members of a space **SHALL** receive `404` (`not_found`) for the space and every nested resource, while members lacking the required role receive `403` (`forbidden`). List endpoints **SHALL** return only spaces and records the caller is entitled to see. Automated tests **SHALL** cover cross-user and cross-space reads, updates, deletes, and list filtering, plus each role's allowed and denied actions. No in-app administrative role exists in the MVP. |

**Acceptance checks — identity and access**

- Registering with `Ayu_01` stores username `ayu_01`, signs the user in, and
  creates a default "Personal" space; a second registration for `ayu_01`
  (any letter case) returns `409 username_unavailable`.
- Signing in with an unknown username and with a valid username plus wrong
  password both return the identical `401 invalid_credentials` response.
- A valid refresh rotation issues a new refresh credential; replaying the old
  one revokes the session family. Changing the password revokes every session.
- A non-member using a valid-looking space UUID receives `404` on every
  endpoint under that space; a viewer attempting a mutation receives `403`.
- Auth responses and password-change responses include `Cache-Control:
  no-store`; credentials never appear in web storage, logs, or responses other
  than the intended token/Set-Cookie channel.

### 3.2 User profile and spaces

| ID | Requirement |
| --- | --- |
| SRS-PRO-001 | An authenticated user **SHALL** be able to view their profile (username, display name) and update their display name (1–80 characters after trimming). Username is read-only in the MVP. No email field exists. Changing the password is handled by SRS-AUTH-004. |
| SRS-SP-001 | Registration **SHALL** create exactly one default space named "Personal" owned by the new user, with the creator's membership role set to `owner`, `onboarding_complete = false`, no base currency or timezone yet, and the default categories from SRS-CAT-001. The default space is a normal space and can be renamed, shared, or deleted like any other. |
| SRS-SP-002 | An authenticated user **SHALL** be able to create additional spaces. Creation requires a name (1–80 characters after trimming), a valid supported ISO 4217 base currency, and a valid IANA timezone; invalid values return `422`. The space is created with the creator as its single `owner`, `onboarding_complete = true`, and default categories seeded. There is no per-user limit on owned or joined spaces in the MVP. |
| SRS-SP-003 | An authenticated user **SHALL** be able to list all spaces they are a member of, with each space's id, name, base currency, timezone, onboarding flag, and the caller's role. Results are ordered by name case-insensitively, then creation time, then id. Spaces the user is not a member of **SHALL NOT** appear. A user switches spaces client-side; every API request names the space explicitly in its path, so there is no server-side "current space" state. A client **MAY** remember the last selected space locally as a UI preference and default to the "Personal" space when none is remembered. |
| SRS-SP-004 | A space owner **SHALL** be able to rename the space (1–80 characters after trimming) and change its IANA timezone at any time. All members can read space settings; editors and viewers cannot modify them (`403`). Changing timezone affects how "today", "current month", and invitation-free date validation are evaluated going forward; stored calendar dates are not rewritten. |
| SRS-SP-005 | A new default space starts onboarding-incomplete and **SHALL** become onboarding-complete only after valid base currency and timezone have been set, which sets both in one request. Until onboarding is complete, reads of the space and settings succeed, but creating accounts, assets, or transactions returns `409` with code `onboarding_required`. Base currency **SHALL** be changeable only while the space has zero accounts and zero assets (active or archived); once any account or asset exists, an attempt to change it returns `409` with code `base_currency_locked`. Timezone and name remain editable regardless. Additional spaces are onboarding-complete at creation and follow the same currency-lock rule afterward. |
| SRS-SP-006 | A space owner **SHALL** be able to delete a space. Deletion atomically removes the space, all memberships, pending invitations, accounts, categories, transactions, assets, and idempotency records, and returns `204`. All members lose access immediately. The UI **SHALL** require explicit confirmation naming the space and warning that data will be removed for all members. Only the owner can delete; editors and viewers receive `403`. |

**Acceptance checks — profile and spaces**

- After registration the user's space list contains only "Personal" with
  role `owner`, `onboarding_complete` false, and seeded categories.
- Creating an account, asset, or transaction before onboarding returns `409
  onboarding_required`; setting currency and timezone completes onboarding and
  the same request then succeeds.
- Changing base currency before any account/asset exists succeeds; after
  creating an account it returns `409 base_currency_locked`; renaming and
  changing timezone still succeed.
- A space created with USD and one with IDR keep balances, reports, and
  formatting separate; deleting one leaves the other untouched.
- Deleting a space removes it from every member's list and invalidates
  access immediately.

### 3.3 Membership, roles, and invitations

| ID | Requirement |
| --- | --- |
| SRS-MEM-001 | Each space **SHALL** have exactly one member with role `owner` and zero or more members with role `editor` or `viewer`. Roles grant capabilities as follows: all three roles can read the space and its accounts, categories, transactions, assets, reports, and member list; `owner` and `editor` can create, edit, archive/unarchive, and delete accounts, categories, transactions, and assets; only `owner` can edit space settings, delete the space, invite/revoke invitations, change non-owner roles, remove non-owner members, and transfer ownership. A member lacking the required role receives `403` with code `forbidden`. Every membership and role change takes effect on the next request. |
| SRS-MEM-002 | A space owner **SHALL** be able to invite an existing registered user to the space by exact username (normalized per SRS-AUTH-001) with role `editor` or `viewer`. Inviting an unknown username returns `404` with code `user_not_found`; inviting oneself returns `422`; inviting an existing member returns `409` with code `already_member`; a duplicate pending invitation for the same space and invitee returns `409` with code `invitation_exists`. A successful invite returns `201` and creates a pending invitation visible only to the invitee and the space owner, expiring 7 days after creation. Pending invitations grant no access to space data. The owner can list pending invitations for the space and revoke a pending invitation (`204`); revoked invitations cannot be accepted. Invitation creation is rate-limited to 30 per owner per hour (`429 rate_limited`). |
| SRS-MEM-003 | An authenticated user **SHALL** have an invitation inbox listing pending, non-expired invitations addressed to them, with the space name, inviter username and display name, role, creation time, and expiry time. Accepting creates the membership with the offered role and marks the invitation accepted atomically (`200`, membership returned); declining marks it declined (`204`). Only the invited user can accept or decline; any other user receives `404`. Accepting an expired invitation returns `409` with code `invitation_expired`; acting on an already accepted, declined, or revoked invitation returns `409` with code `invitation_not_pending`. Expired or handled invitations are excluded from the pending inbox. |
| SRS-MEM-004 | A space owner **SHALL** be able to list members (username, display name, role, joined time) and pending invitations. The owner can change an `editor` to `viewer` or a `viewer` to `editor` (`200`), and can remove an `editor` or `viewer` from the space (`204`), which revokes access immediately. The owner's own role cannot be changed and the owner cannot be removed through the member endpoints; such requests return `409` with code `cannot_modify_owner`. Financial records created by a removed member remain in the space. |
| SRS-MEM-005 | The space owner **SHALL** be able to transfer ownership to an existing member whose current role is `editor`. The transfer is atomic: the target becomes `owner`, the previous owner becomes `editor`, and the single-owner invariant holds throughout. Transferring to a non-member returns `404`; transferring to a `viewer` returns `409` with code `target_must_be_editor`. Only the current owner can initiate a transfer. |
| SRS-MEM-006 | A member with role `editor` or `viewer` **SHALL** be able to leave a space at any time (`204`), immediately losing access to the space and all nested resources. The owner **SHALL NOT** be able to leave while remaining the owner; the request returns `409` with code `owner_must_transfer`. The owner must first transfer ownership (SRS-MEM-005) or delete the space (SRS-SP-006). |

**Acceptance checks — membership, roles, and invitations**

- An owner invites a registered user as editor; before acceptance the invitee
  gets `404` on the space and does not see it in their list. After
  acceptance the space appears in their list with role `editor` and all
  space data is readable and editable.
- A viewer can read every financial resource and the overview but receives
  `403` on every create, edit, delete, archive, invite, settings, and delete
  attempt.
- Changing an editor to viewer takes effect on the next request; removing a
  member makes the space disappear from their list and returns `404` on its
  nested resources.
- Inviting an unknown username returns `404 user_not_found`; inviting an
  existing member or pending invitee returns the specified `409`; an invitation
  used after seven days returns `409 invitation_expired`.
- Owner transfers ownership to an editor: the target can manage members and
  settings, and the former owner receives `403` on owner-only actions and
  `409 owner_must_transfer` on leave. A viewer cannot receive ownership.

### 3.4 Accounts

| ID | Requirement |
| --- | --- |
| SRS-ACC-001 | A space owner or editor **SHALL** be able to create an account in that space with name (1–80 characters after trimming), type (`cash`, `bank`, `ewallet`, `credit_card`, `other`), and opening balance as a signed integer in minor units between `-9,000,000,000,000,000` and `9,000,000,000,000,000` (zero allowed). Negative opening balances represent money owed, such as credit card debt. Accounts use the space base currency. |
| SRS-ACC-002 | An account's current balance **SHALL** be derived as `opening_balance_minor + income amounts received + incoming transfers − expense amounts paid − outgoing transfers − funded asset purchase prices` over all committed records in that account. Balances are never directly editable. The account total **SHALL** be the sum of current balances of all accounts in the space, including archived accounts. |
| SRS-ACC-003 | An owner or editor **SHALL** be able to edit an account's name, type, and opening balance. Any balance change from editing the opening balance **SHALL** be reflected immediately in the account balance, account total, overview, and net worth, without affecting income or expense reports. |
| SRS-ACC-004 | An account with no referencing transactions (as source or target), no transfers (as source or target), and no asset purchases using it as `source_account_id` **SHALL** be deletable after confirmation, returning `204`. An account with any such reference **SHALL NOT** be deletable and returns `409` with code `account_has_activity`; the client offers archiving instead. |
| SRS-ACC-005 | An owner or editor **SHALL** be able to archive and unarchive an account. Archived accounts are excluded from pickers when creating transactions/transfers or assigning a funding account to an asset, while remaining visible in archived listings and still counting toward account totals and net worth. Existing transactions, transfers, and asset purchases referencing an archived account remain readable; edits may retain the archived reference but cannot newly assign it, and deletes remain allowed. Archiving is idempotent. |
| SRS-ACC-006 | The account list **SHALL** include active and archived accounts with each current balance and the space account total. Default ordering is active accounts first, then name case-insensitively, then creation time. Active-only views request active accounts. An empty space returns an empty list and a zero total. |

**Acceptance checks — accounts**

- Creating a credit card account with opening balance `-50000` (for example,
  −500.00 in a 2-decimal currency) and transferring `50000` from a bank account
  brings both balances to their expected totals and leaves income and expenses
  unchanged.
- Deleting an account referenced by a transaction, transfer, or funded asset
  purchase returns `409 account_has_activity`; deleting an unused account
  succeeds.
- Archived accounts cannot be chosen for new entries and remain in net worth.
- Account identifiers from another space are rejected as invalid references
  (`422`) and never expose the other space's data.

### 3.5 Categories

| ID | Requirement |
| --- | --- |
| SRS-CAT-001 | Each space creation **SHALL** seed a default set of at least five income categories and ten expense categories (for example, Salary, Freelance, Food & Dining, Transport, Housing, Health, Shopping, Other), each marked `is_default = true`. Seeded categories can be renamed, archived, and unarchived, but **SHALL NOT** be deletable. Categories created by users are custom and marked `is_default = false`. |
| SRS-CAT-002 | A space owner or editor **SHALL** be able to create and rename (edit) income and expense categories in the space. A newly created category is custom (`is_default = false`). Name is 1–60 characters after trimming and unique within a space and kind, compared case-insensitively across active, archived, and default/custom categories; conflicts return `409` with code `category_name_taken`. Category kind (`income` or `expense`) is immutable after creation; invalid kinds return `422`. Renaming does not change `is_default`. |
| SRS-CAT-003 | An owner or editor **SHALL** be able to archive and unarchive default and custom categories. Archived categories are hidden from pickers for new or reassigned transactions and cannot be chosen as a reassignment target. Existing transactions keep their archived category and continue to appear in reports. When editing a transaction whose category is archived, the existing archived reference may be retained if the transaction type is unchanged, but assigning an archived category to a new reference or after changing type returns `422` with field details. |
| SRS-CAT-004 | Category listings **SHALL** return active categories by default and all categories when `include_archived=true`. Each category exposes its `is_default` flag and kind, so pickers request the kind matching the transaction type, and management views can distinguish default from custom categories. Categories are never returned across space boundaries. |
| SRS-CAT-005 | An owner or editor **SHALL** be able to delete a custom category (`is_default = false`). Deleting a default category **SHALL** be rejected with `409` and code `category_is_default`. If no transaction references the category, deletion succeeds with `204` after UI confirmation. If one or more income/expense transactions reference it, deletion requires `reassign_to_category_id`: the target must be an active category of the same kind in the same space and not the category being deleted; a missing/invalid target returns `422` with field details, and a request without a target returns `409` with code `category_in_use` and the number of referencing transactions. When a valid target is supplied, the server **SHALL** atomically reassign every referencing transaction's category to the target and delete the category, returning `204`; all other transaction fields are unchanged and category summaries reflect the move immediately. Deleting an archived custom category follows the same rules. |

**Acceptance checks — categories**

- A new space has at least 15 seeded categories covering both kinds, all with
  `is_default = true`.
- Creating "clothes" as an expense category creates a custom category; renaming
  it to "Clothing" succeeds; creating "food & dining" when "Food & Dining"
  exists in the same space and kind returns `409`; the same name in a different
  kind or space is allowed.
- Archiving a category hides it from a new-expense picker; an existing expense
  with that category remains readable and is included in expense totals.
- Deleting an unused custom category succeeds; deleting a custom category used
  by three expenses without a reassignment target returns `409 category_in_use`
  with count 3 and changes nothing; repeating with a valid same-kind target
  moves all three expenses to the target, deletes the old category, and leaves
  totals unchanged while the per-category breakdown reflects the move.
- Deleting a default seeded category returns `409 category_is_default`; it can
  still be renamed or archived.
- Reassigning to an archived, wrong-kind, other-space, or same-category target
  returns `422` and leaves the category and transactions unchanged.

### 3.6 Transactions and transfers

| ID | Requirement |
| --- | --- |
| SRS-TXN-001 | An owner or editor **SHALL** be able to record an `income` or `expense` transaction in the space with: type; amount (positive integer minor units, 1 to 9,000,000,000,000,000); category (owned by the same space, active, and matching the transaction kind); date (`YYYY-MM-DD`, not earlier than `1900-01-01` and not later than today in the space timezone); optional note (trimmed, at most 500 characters; empty becomes null); and account fields by type. An **expense** requires `source_account_id` (the account the money leaves) and requires `target_account_id` to be absent or null. An **income** requires `target_account_id` (the account the money enters) and requires `source_account_id` to be absent or null. Referenced accounts must belong to the same space, be active, and exist; otherwise the request returns `422` with code `validation_error` and field-level `details`. Onboarding must be complete (`409 onboarding_required` otherwise). |
| SRS-TXN-002 | Creating an income or expense **SHALL** be atomic: income increases the target account balance and expense decreases the source account balance by the amount. The change is reflected in account balances, account totals, overview summaries, and net worth on the next read. Failed requests leave balances and reports unchanged. Income and expenses are never counted as transfers or asset purchases. |
| SRS-TXN-003 | An owner or editor **SHALL** be able to edit and delete income and expense transactions. Editing may change any field including type, but the resulting record must satisfy SRS-TXN-001, except that an already-referenced archived account or category may be retained if the transaction type and that reference are unchanged. Editing applies a single atomic change: the old balance effect is reversed and the new effect applied, updating old and new accounts as needed. Deleting removes the record and its balance/report effect and returns `204`. |
| SRS-TXN-004 | An owner or editor **SHALL** be able to record a `transfer` transaction with `source_account_id`, `target_account_id`, amount (positive integer minor units within the same bounds), date (same bounds as SRS-TXN-001), and optional note. Both accounts **SHALL** be present, distinct, owned by the space, and active; `category_id` **SHALL** be absent. Transfers atomically decrease the source balance and increase the target balance; they are exposed and edited as one logical transaction of type `transfer`. Editing or deleting a transfer reverses and re-applies both balance changes atomically, with the same archived-reference exception as SRS-TXN-003. Transfers **SHALL** be excluded from income, expense, net savings, and savings-rate calculations. |
| SRS-TXN-005 | Transaction listing **SHALL** be paginated and ordered by date descending, then creation time descending, then ID descending for a stable cursor. `limit` defaults to 50 and is capped at 100; `cursor` is an opaque value for the next page. Filters `type` (`income`, `expense`, `transfer`), `account_id` (matches source or target), `category_id`, inclusive `from` and `to` dates, and `q` (case-insensitive substring of the note, trimmed, empty ignored) **SHALL** be combinable with AND semantics. Invalid filters return `422`. An empty result returns an empty page with no next cursor. |
| SRS-TXN-006 | Create requests for transactions (including transfers) **SHALL** support an optional `Idempotency-Key` header (8–128 visible ASCII characters). For 24 hours, a repeated request in the same space and endpoint with the same key and equivalent payload returns the original result without creating a duplicate. Reusing the key with a different payload returns `409` with code `idempotency_conflict`. The web client also disables submit while a save is pending. |

**Acceptance checks — transactions and transfers**

- Fixture in one space: income `100000` (1,000.00) into account B, expense
  `40000` (400.00) from account A, and a transfer of `20000` (200.00) from A to
  B in the same month. Summary: income `100000`, expenses `40000`, net savings
  `60000`, savings rate `60.0`; A changes by `−40000 − 20000`, B by `+100000 +
  20000`.
- An expense with a target account, an income with a source account, a
  transfer with the same source and target, a category of the wrong kind, or an
  account/category from another space returns `422`.
- Deleting the transfer restores both account balances exactly; deleting the
  expense increases account A and lowers expenses.
- Reassigning an expense from account A to account B decreases A and applies
  the expense to B in one committed operation; failure applies neither.
- Two create requests with the same `Idempotency-Key` and payload return the
  same transaction ID; changing the amount with the same key returns `409`.
- A viewer receives `403` on create/edit/delete; an editor or owner succeeds.

### 3.7 Assets

| ID | Requirement |
| --- | --- |
| SRS-AST-001 | An owner or editor **SHALL** be able to record an asset purchase in the space with: name (1–100 characters after trimming); class (`gold`, `silver`, `stocks`, `bonds`, `property`, `vehicle`, `other`); purchase price (integer minor units, 0 to 9,000,000,000,000,000, representing the total amount paid); purchase date (`YYYY-MM-DD`, not earlier than `1900-01-01` and not later than today in the space timezone); optional quantity (a decimal string greater than zero with at most 8 fractional digits and at most 12 integer digits, e.g. `"10"` or `"0.5"`); optional unit (1–20 characters after trimming, required when quantity is present, e.g. `gram`, `share`); optional `source_account_id` (an active account owned by the space) representing the account used to pay; and optional note (at most 500 characters). Quantity and unit are descriptive metadata only and **SHALL NOT** be used in money arithmetic. Invalid input returns `422` with field details. |
| SRS-AST-002 | When `source_account_id` is present, creating the asset **SHALL** atomically decrease that account's balance by the purchase price and create the asset. This is an asset conversion, not an income, expense, or transfer: it **SHALL NOT** appear in income/expense totals or savings rate, and with the purchase price counted in assets, net worth is unchanged at the moment of purchase (accounts decrease by the price, assets increase by the price). When `source_account_id` is absent, no account balance changes and net worth increases by the purchase price. |
| SRS-AST-003 | An owner or editor **SHALL** be able to edit an asset's name, class, purchase price, purchase date, quantity, unit, source account, and note. The resulting record must satisfy SRS-AST-001, except that an existing reference to an archived source account may be retained if the source account is unchanged. Editing the purchase price or source account **SHALL** be atomic and apply the net account delta: the old source account is credited by the old purchase price and the new source account is debited by the new purchase price (or the same account is adjusted by the difference); removing the source account credits the old account in full. Newly assigning an archived account returns `422`. |
| SRS-AST-004 | An owner or editor **SHALL** be able to delete an asset. Deletion is atomic: the asset is removed and, if it had a source account, that account is credited by the purchase price. The response is `204`. Deleting an asset has no effect on income/expense reports; account totals, asset totals, allocation, and net worth update immediately. The UI **SHALL** require explicit confirmation naming the asset and stating whether a source account will be credited. |
| SRS-AST-005 | The asset summary **SHALL** return the total of all asset purchase prices in the space and totals for all seven classes (`gold`, `silver`, `stocks`, `bonds`, `property`, `vehicle`, `other`), with zero for classes that have no assets. The UI **SHALL** present each class's share of total assets rounded to one decimal place; when the total is zero, every share is displayed as `0%`. The asset list **SHALL** include each asset's name, class, purchase price, purchase date, quantity/unit if present, and source account if present, ordered by purchase date descending, then creation time descending, then ID descending. An empty space returns an empty list and zero totals. |
| SRS-AST-006 | In the MVP, asset value for every total, allocation, and net-worth calculation **SHALL** equal the recorded purchase price. There are no live prices, no manual valuation snapshots or history, no unrealized gain/loss, and no asset sale or proceeds flow. Recording an additional purchase of the same item creates a separate asset record. The UI **SHALL** label amounts and totals as "purchase price" or "at cost" and **SHALL NOT** label them as current or market value. Onboarding must be complete for asset creation (`409 onboarding_required` otherwise). |

**Acceptance checks — assets**

- Recording gold with purchase price `120000` (1,200.00), class `gold`,
  purchase date, quantity `"10"`, unit `"gram"`, and source account "Bank"
  (balance `500000`) yields: Bank balance `380000`; total assets `120000`; net
  worth unchanged from before the purchase; income and expenses unchanged.
- The same asset without a source account leaves all account balances unchanged
  and increases net worth by `120000`.
- Editing the purchase price to `150000` keeps the same source account and
  debits it by the additional `30000`; changing the source account credits the
  old account `150000` and debits the new one `150000`; removing the source
  account credits it in full.
- Deleting a funded asset credits its source account by the purchase price and
  removes the asset; deleting an unfunded asset only removes it.
- Allocation with class totals 60000, 30000, and 10000 displays 60.0%, 30.0%,
  and 10.0%; a zero total displays 0% for every class.
- Attempts to assign a category to an asset, or to post to a valuations
  endpoint, find no such feature; asset totals always equal purchase prices.
- A viewer can list assets and totals but receives `403` on create/edit/delete.

### 3.8 Overview and reporting

| ID | Requirement |
| --- | --- |
| SRS-RPT-001 | The space overview **SHALL** provide a monthly summary for a requested month `YYYY-MM` (default: current month in the space timezone; future months and months before 1900-01 return `422`). Income is the sum of income transactions dated within that calendar month; expenses are the sum of expense transactions in that month; transfers and asset purchases are excluded. Net savings is `income − expenses` and may be negative. Savings rate is `(income − expenses) / income × 100`, rounded to one decimal place, and is `null` when income is zero. |
| SRS-RPT-002 | The overview **SHALL** report current net worth for the space as `accounts_total_minor + assets_total_minor`, where accounts total is the sum of current balances of all accounts in the space (including archived) and assets total is the sum of all asset purchase prices. Net worth may be negative. Both subtotals are returned alongside the total. Spaces are always reported independently; no cross-space totals exist. |
| SRS-RPT-003 | The overview **SHALL** include: the selected month's summary; a zero-filled per-day `daily_flow` series for every calendar day of the selected month (income and expense totals, transfers excluded); the selected month's `expense_by_category` totals including archived categories with activity, largest first; net worth with account and asset subtotals; asset allocation by class; each asset's id, name, class, purchase price, purchase date, and `source_account_id` if any; the five most recent transactions (date descending, creation time descending, ID descending, including transfers); and flags indicating whether the space has any accounts, any transactions, and any assets. These flags allow the UI to distinguish "no data yet" from real zero values, and the daily, category, and summary totals reconcile within the same snapshot. |
| SRS-RPT-004 | All balances and summaries **SHALL** be computed from committed space data and reconcile exactly with the accounts, transactions, assets, and overview endpoints at the same point in time. After a successful mutation, the next read of any affected view returns updated figures for every member; the web client invalidates or updates affected queries after mutations rather than serving stale cached figures. |
| SRS-RPT-005 | Edge values **SHALL** behave deterministically: zero income yields `savings_rate = null`; positive income with zero expenses yields a `100.0` savings rate; expenses greater than income yield negative net savings and a negative savings rate; no accounts and no assets yield zero totals with `has_*` flags false; an all-zero-price asset portfolio yields zero allocation shares. Net worth of zero with data present is reported as zero with the corresponding flags true. |
| SRS-RPT-006 | Month boundaries **SHALL** be determined by each transaction's calendar date (`YYYY-MM-DD`). "Today" and "current month" are evaluated using the space timezone at request time. Timezone changes do not alter stored dates. Asset purchases contribute to net worth and asset totals regardless of purchase date, but never to monthly income or expenses. |

**Acceptance checks — overview and reporting**

- For a fixture with income, expenses, a transfer, and a funded asset purchase
  in one month, overview income/expenses equal the sums of matching
  transactions, net worth equals account balances plus asset purchase prices,
  and the transfer and asset purchase do not appear in the monthly summary.
- Editing an expense amount, deleting an income, editing an asset price, or
  deleting a funded asset changes the next overview response accordingly.
- With zero income and positive expenses, savings rate is `null` and net
  savings is negative; the UI shows an unavailable placeholder for the rate.
- A space with no records returns zero totals, empty lists, and all `has_*`
  flags false; the UI shows empty states rather than numeric zeros styled as
  real balances.

### 3.9 Client experience and PWA

| ID | Requirement |
| --- | --- |
| SRS-PWA-001 | The production web build **SHALL** be an installable PWA: a valid web app manifest with name, short name, description, `start_url`, scope, standalone display, theme/background colors, 192×192 and 512×512 any-purpose PNG icons, and a 512×512 maskable icon with content inside the safe zone; a registered service worker controlling the start URL after first load; served over HTTPS in production. The manifest and icons **SHALL** be verified in CI or release checks. |
| SRS-PWA-002 | The production service worker **SHALL** precache the app shell (HTML, JS, CSS, manifest, icons, fonts if any) and serve the shell for all client-side routes when offline. It **SHALL NOT** cache API responses containing financial data. A new deployment **SHALL** clean outdated caches and activate without corrupting local state or requiring user data migration; because offline writes do not exist (ADR-0007), an update may refresh the cached shell on next load. |
| SRS-PWA-003 | Core views **SHALL** be responsive from 320 CSS pixels to wide desktop viewports without horizontal scrolling. Phones use bottom navigation; desktop uses a sidebar. Primary touch controls **SHALL** meet WCAG 2.2 target-size minimums, with a preferred minimum of 44×44 CSS pixels, and layouts **SHALL** respect safe-area insets in standalone mode. |
| SRS-PWA-004 | When the API is unreachable, the app **SHALL** keep the app shell usable, clearly indicate that live data is unavailable, provide a retry action, and avoid presenting cached financial figures as current. Service-worker-detected offline state and API request failures are handled through the same user-facing offline/error pattern. |
| SRS-UI-001 | Forms **SHALL** validate required fields, numeric formats, and bounds before submission, disable submit while a request is pending, preserve user input on failure, and map server `422` field `details` back to the corresponding fields. Transaction forms **SHALL** label accounts according to type ("Paid from" source for expenses, "Received into" target for incomes, "From" and "To" for transfers). Asset forms **SHALL** label the amount as "Purchase price (total paid)" and the optional account as "Paid from". Validation is repeated authoritatively on the server. |
| SRS-UI-002 | Every data view **SHALL** implement distinct loading, empty, error, and success states. Empty states explain what will appear and the next action; error states use plain-language messages and offer retry; no view may show an unhandled exception, raw JSON error, or an infinite loading state. |
| SRS-UI-003 | Money **SHALL** be displayed and entered in major units using the space's base currency exponent and locale-aware grouping and separators via `Intl.NumberFormat`; raw minor-unit integers are never shown to users. Dates are displayed using locale-aware formatting via `Intl.DateTimeFormat`. Parsing user input converts to integer minor units exactly, rejecting excess precision with a field error rather than rounding silently. Quantities are displayed as entered (decimal string) with their unit. |
| SRS-UI-004 | Deleting transactions, assets, unused accounts, custom categories, spaces, members, and invitations **SHALL** require an explicit confirmation naming the affected record. Asset deletion confirmation states whether a source account will be credited; deleting a custom category that is in use asks for an active same-kind replacement category and states how many transactions will move (or offers archive instead); space deletion warns that data will be removed for all members; removing a member and revoking an invitation require confirmation. Successful saves, edits, and deletes **SHALL** produce visible status feedback, and list/summary views **SHALL** refresh to reflect the result. |
| SRS-UI-005 | Unauthenticated, expired-session, forbidden (insufficient role), not-found (including removed membership or revoked/expired invitation), rate-limited, onboarding-incomplete, and offline error conditions **SHALL** each produce a specific, actionable UI state. An expired session redirects to sign-in while preserving the intended in-app destination; a user removed from the current space is returned to their space list with an explanation. |
| SRS-UI-006 | The app shell **SHALL** always show the current space's name and base currency and provide a space switcher listing every space the user is a member of. Switching spaces updates all data views and resets navigation to that space's overview. For viewers, mutation controls (add/edit/delete/archive) are hidden or disabled with a short read-only explanation; for editors, owner-only settings, member-management, invitation, transfer, and deletion controls are not offered. |
| SRS-UI-007 | Asset values **SHALL** be presented honestly as cost basis: labels use "purchase price" or "at cost" for amounts, totals, allocation, and net-worth breakdowns, and values are never labelled "current value", "market value", or shown with gain/loss formatting. Asset totals and net worth screens **SHALL** include a short "at purchase cost" note where the asset component is displayed. |

**Acceptance checks — client experience and PWA**

- After one online visit to a production preview, going offline and reloading
  `/transactions` renders the app shell and an offline/unavailable notice; no
  financial API response is served from the service worker cache.
- Installing from Chromium's install criteria passes; manifest icons resolve
  and a screenshot at 390×844 shows bottom navigation while 1440×900 shows the
  sidebar.
- The space switcher lists only the user's spaces, switching changes the
  visible data and currency, and a viewer sees no enabled mutation controls.
- Entering `12.345` in a 2-decimal currency field shows a validation error; a
  failed server validation marks the same field with the server's message.
- At 320 CSS pixels, the app shell and core forms do not require horizontal
  scrolling.
- Overview asset totals and labels show "purchase price" / "at cost" and never
  imply a live market value.

### 3.10 API and platform

| ID | Requirement |
| --- | --- |
| SRS-API-001 | The HTTP API **SHALL** follow ADR-0005 and ADR-0009: JSON over HTTPS, routes under `/api/v1`, plural resource nouns, `snake_case` fields, UTC RFC 3339 timestamps, `YYYY-MM-DD` dates, `YYYY-MM` months, and the single error envelope `{ "error": { "code", "message", "details?" } }`. Top-level resources are `/me`, `/spaces`, and `/invitations`; space-scoped resources are nested under `/spaces/{space_id}/` (`/accounts`, `/categories`, `/transactions`, `/assets`, `/reports/overview`, `/members`, `/invitations`, and ownership transfer). Auth endpoint paths are defined in ADR-0013; remaining payload schemas are captured in OpenAPI. Success uses `200`/`201`/`204`; malformed JSON `400`, unauthenticated `401`, forbidden `403`, not found/not a member `404`, conflict `409`, validation failure `422`, rate limit `429`, payload too large `413`, unsupported media type `415`, and unexpected failure `500` with code `internal_error`. |
| SRS-API-002 | `GET /api/v1/health` **SHALL** return `200` with `status: "ok"`, service name, version, and UTC time without touching the database. `GET /api/v1/ready` **SHALL** ping PostgreSQL with a short timeout and return `200` with `{ "status": "ready", "checks": { "database": "ok" } }` or `503` with `{ "status": "not_ready", "checks": { "database": "unavailable" } }`. Both endpoints are unauthenticated and never expose internal error details. |
| SRS-API-003 | CORS **SHALL** allow only origins configured for the environment. Wildcard origins **SHALL NOT** be combined with credentialed requests. Authenticated API responses **SHALL** include `Cache-Control: no-store`. Application logs **SHALL NOT** include query-string values, request bodies, passwords, tokens, or auth headers. |
| SRS-API-004 | Unknown JSON fields in request bodies **SHALL** be ignored for forward compatibility. Field-level validation failures **SHALL** return `422` with `error.code = "validation_error"` and a `details` array where each item has `field`, `code`, and `message`; messages are safe to show to users or can be mapped by the client using `code`. Representative error codes include `unauthenticated`, `invalid_credentials`, `csrf_failed`, `rate_limited`, `invalid_json`, `unsupported_media_type`, `payload_too_large`, `forbidden`, `not_found`, `username_unavailable`, `onboarding_required`, `base_currency_locked`, `account_has_activity`, `category_name_taken`, `category_in_use`, `category_is_default`, `user_not_found`, `already_member`, `invitation_exists`, `invitation_expired`, `invitation_not_pending`, `cannot_modify_owner`, `owner_must_transfer`, `target_must_be_editor`, and `idempotency_conflict`. |
| SRS-API-005 | Before `apps/mobile` is scaffolded (and no later than M6), the complete `/api/v1` contract **SHALL** be documented in an OpenAPI 3.1 document checked into the repository and kept in sync with the implementation. CI or a contract test **SHALL** detect drift between documented and actual endpoints before public launch. |
| SRS-API-006 | Within `/api/v1`, only additive, backward-compatible changes are allowed once a client is released. Removing or renaming fields, changing validation semantics incompatibly, or changing response types requires a new `/api/v2` path. Once the mobile client is released, breaking changes require a parallel v2 and at least 180 days of overlap before v1 is retired. |

**Acceptance checks — API and platform**

- Health returns `200` even if PostgreSQL is unavailable; readiness returns
  `503` and logs a warning without leaking connection strings.
- Validation failures use the error envelope with field `details`; cross-origin
  requests from an unlisted origin receive no `Access-Control-Allow-Origin`
  header (and `403` on preflight).
- Response headers for authenticated data include `Cache-Control: no-store`;
  request logs contain method, path, status, latency, and request ID, but no
  query strings, bodies, passwords, or tokens.
- All space-scoped routes reject non-members with `404` before revealing
  whether nested resource IDs exist.

### 3.11 Privacy controls

| ID | Requirement |
| --- | --- |
| SRS-PRIV-001 | **(public launch)** An authenticated user **SHALL** be able to request an export of their personal data as a machine-readable JSON archive with a documented schema. The export **SHALL** include the user's profile (username, display name, timestamps), their space memberships and roles, and the financial data (space settings, accounts, categories, transactions, assets) of every space they are a member of; other members' private credentials and personal data are excluded beyond username/display name/role in membership listings. The export **SHALL** require a valid session and re-authentication if the session is older than 15 minutes, and **SHALL** be delivered over an authenticated connection. |
| SRS-PRIV-002 | **(public launch)** An authenticated user **SHALL** be able to delete their account after re-entering their password and explicit confirmation. If the user owns spaces that have other members, they must either transfer ownership of each such space to an editor (SRS-MEM-005) or explicitly confirm that those owned spaces will be deleted for all members; the UI names every affected space and member before confirmation. Deletion removes owned spaces and all their data (SRS-SP-006 semantics), removes the user's memberships in other spaces, revokes all sessions, and sends no email (no email is stored). Records the user created in spaces owned by others remain part of those spaces with creator attribution removed or replaced by a non-identifying tombstone. Active-system data **SHALL** be removed or irreversibly anonymized and inaccessible through the API and UI. |
| SRS-PRIV-003 | **(public launch)** Account deletion **SHALL** complete for active systems within 24 hours; remaining members of deleted spaces lose access immediately at confirmation. Disaster-recovery backups containing deleted data **SHALL** expire within 35 days. Expired or revoked invitations and expired auth tokens are purged per NFR-PRIV-004. |

**Acceptance checks — privacy controls**

- Exporting a seeded account contains profile data and the data of every
  space the user belongs to (personal and shared), preserving amounts and
  dates; another user's password hash, sessions, and private profile data never
  appear.
- A user who owns a shared space cannot delete their account without either
  transferring ownership or explicitly confirming deletion of that space;
  after deletion, remaining members lose access immediately and the deleted
  user's sessions are invalid.
- Deleting an account that is only a member of someone else's space removes
  the membership and leaves the space and its records intact for the owner.

## 4. External interface requirements

### 4.1 User interfaces

- Responsive PWA layout as specified in SRS-PWA-003 and SRS-UI-001–007.
- Core screens for the MVP: register, sign-in, onboarding for the default
  space, space switcher/create/settings, members and invitations
  (inbox, invite, pending list), overview, transactions list/detail/editor
  (income, expense, transfer), accounts, categories, assets list/detail/editor,
  profile/password change, and account deletion/export (public launch).
- Visual language and components follow the existing design tokens and
  component structure in `apps/web/src/styles/index.css` and
  `apps/web/src/components/`.
- Accessibility requirements are defined in NFR-A11Y-001/002.

### 4.2 Software interfaces

| Interface | Counterpart | Contract |
| --- | --- | --- |
| Web/mobile client ↔ API | `apps/web`, future `apps/mobile` | HTTPS JSON over `/api/v1`; auth per ADR-0013 (`/auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `/me`, `/me/password`); top-level `/spaces`, `/invitations`; space-scoped `/spaces/{space_id}/accounts`, `/categories`, `/transactions`, `/assets`, `/reports/overview`, `/members`, `/invitations`, ownership transfer. Remaining endpoint paths are finalized in OpenAPI. |
| API ↔ PostgreSQL | PostgreSQL 17+ | pgx pool; TLS required for remote connections; all schema changes via migrations |
| Web ↔ service worker | Browser | Generated Workbox worker precaching the app shell only (ADR-0007) |

There is no transactional email provider dependency in the MVP. Auth endpoint
paths and token/cookie transport are defined in ADR-0013; the OpenAPI document
will capture payload schemas. Behavioral requirements in §3.1 remain binding.

### 4.3 Communications

- All production client/API traffic uses HTTPS with TLS 1.2 or newer (TLS 1.3
  preferred); production web responses include HSTS.
- API JSON request bodies are limited to 1 MiB; larger bodies return `413`.
- Server timeouts and graceful shutdown follow the API entrypoint configuration;
  in-flight requests receive up to 10 seconds to complete during shutdown.
- Invitations are delivered only through the in-app inbox in the MVP; no
  invitation email or push notification is sent.

## 5. Data requirements

### 5.1 Logical entities

The physical table design, ERD, constraints, and indexes are in
[DATABASE.md](DATABASE.md) and implemented by the SQL migrations in
`apps/api/migrations`. The logical model is:

| Entity | Key attributes | Rules |
| --- | --- | --- |
| User | id, username (unique, normalized), display name, password hash, timestamps | Username immutable, case-insensitive unique; no email field; password hash never returned |
| Auth session / tokens | session id, user id, refresh token hashes, expiry, revocation/rotation state, timestamps | Raw tokens never stored; refresh sessions bound to a family for reuse detection |
| Space | id, name, base currency, timezone, onboarding complete flag, timestamps; owner via member role | Currency/timezone nullable only while default space onboarding is incomplete; currency locked per SRS-SP-005; owner is the single member with role `owner` |
| Space member | space id, user id, role (`owner`, `editor`, `viewer`), joined timestamp, timestamps | Unique space+user; exactly one `owner` per space enforced by constraint/transaction |
| Space invitation | id, space id, invitee user id, inviter user id, role (`editor`, `viewer`), status (`pending`, `accepted`, `declined`, `revoked`, `expired`), expires at, timestamps | At most one pending invitation per space+invitee; grants no data access until accepted |
| Account | id, space id, name, type, opening balance minor, archived timestamp, timestamps | Archive instead of delete when referenced; balance derived |
| Category | id, space id, name, kind, is default flag, archived timestamp, timestamps | Unique name per space and kind, case-insensitive across active/archived and default/custom; kind immutable; default categories cannot be deleted; custom deletion follows SRS-CAT-005 |
| Transaction | id, space id, type, amount minor, date, note, source account id, target account id, category id, timestamps | `income`: target required, source null, category kind income; `expense`: source required, target null, category kind expense; `transfer`: source and target required and distinct, category null; all account/category references belong to the same space |
| Asset | id, space id, name, class, purchase price minor, purchase date, quantity (decimal, nullable), unit (nullable), source account id (nullable), note, created by user id, timestamps | Value equals purchase price; quantity is descriptive with at most 8 fractional digits; source account and deleted-creator rules per §3.7 and SRS-PRIV-002 |
| Idempotency record | space id, endpoint, key, request fingerprint, response status/body, expiry, timestamps | Scoped to space + endpoint; retained 24 hours; only for transaction creation |
| Asset valuation | — | **Does not exist in the MVP** (ADR-0011). |

### 5.2 Data rules

- **Identifiers:** API-exposed IDs are UUIDs. Database primary keys may use UUIDs
  natively; no sequential IDs are exposed.
- **Money:** stored and transmitted as signed 64-bit integers in minor units
  (ADR-0006). Amounts on transaction and asset-purchase inputs are positive or
  non-negative as specified; balances and net worth may be negative.
  Aggregation must not overflow signed 64-bit arithmetic for any valid
  space. All amounts in a space use its base currency.
- **Quantities:** asset quantities are exact decimal strings with at most 8
  fractional digits, stored without binary floating-point. They are display
  metadata and never multiply or alter monetary values.
- **Dates and time:** transaction, purchase, and acquisition-like dates are
  calendar dates with no timezone offset. "Today" is resolved in the space
  timezone. Creation and update timestamps are UTC instants set by the server
  and immutable to clients.
- **Referential integrity:** foreign keys enforce space ownership and
  relationships; every financial row carries space_id; deleting a space
  cascades to its memberships, invitations, accounts, categories, transactions,
  assets, and idempotency records; deleting an asset has no dependents; account
  deletion is blocked by any transaction, transfer, or asset reference.
- **Atomicity:** any operation that changes more than one balance, related row,
  invite/membership, or ownership role (transfers, edits, deletes, account
  reassignment, funded asset create/edit/delete, invitation acceptance,
  ownership transfer) executes in a single database transaction. Partial writes
  are not allowed.
- **Deletion behavior:** deleted records and spaces are no longer returned
  by any API endpoint or included in any report or aggregate. Backups
  containing deleted records expire per NFR-REL-003 and SRS-PRIV-003.
- **Membership scoping:** every space-scoped query includes a membership
  check for the authenticated user; roles are checked before any mutation or
  owner-only action. Cross-space references are rejected.

## 6. Non-functional requirements

### 6.1 Performance and capacity

| ID | Requirement |
| --- | --- |
| NFR-PERF-001 | Under the target load in NFR-SCALE-001, API read endpoints **SHALL** have a server-side p95 latency of ≤ 300 ms and write endpoints ≤ 500 ms, excluding client network time, for requests returning at most 100 items. |
| NFR-PERF-002 | For a space with 10,000 transactions and 500 assets, the overview report **SHALL** return within 500 ms at p95 and filtered transaction lists within 400 ms at p95 on production-class hardware. |
| NFR-PERF-003 | On a mid-tier mobile device over a 4G connection in production (cold cache), the initial route **SHALL** meet Core Web Vitals targets at p75: LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1. The initial route's JavaScript **SHALL NOT** exceed 250 KB gzip; larger features are split or lazy-loaded. |
| NFR-SCALE-001 | The private beta architecture **SHALL** be designed for at least 1,000 registered users, 100 concurrent active users, up to 20 spaces per user, and per-space volumes in NFR-PERF-002, without architectural change. |

### 6.2 Reliability and availability

| ID | Requirement |
| --- | --- |
| NFR-REL-001 | The production API and web app **SHALL** target 99.5% monthly availability during the private beta, excluding announced maintenance. Public-launch targets are reviewed after beta. |
| NFR-REL-002 | Money-moving and multi-row mutations **SHALL** be atomic and idempotent where specified; a failed request **SHALL** leave persisted state unchanged. The API **SHALL** enforce read-header, read, write, and idle timeouts and shut down gracefully within 10 seconds. |
| NFR-REL-003 | Production data **SHALL** be backed up at least daily with point-in-time recovery where the hosting platform supports it, targeting RPO ≤ 24 hours and RTO ≤ 4 hours. A restore test **SHALL** be completed before public launch and at least every six months afterward. |
| NFR-REL-004 | Readiness **SHALL** fail when PostgreSQL is unreachable while liveness continues to reflect process health, so orchestrators stop routing traffic without crash-looping the process unnecessarily. |
| NFR-REL-005 | The service worker **SHALL NOT** leave the app stuck on an old shell after deployment: updates clean outdated caches and take control on the next load as described in SRS-PWA-002. |

### 6.3 Security

| ID | Requirement |
| --- | --- |
| NFR-SEC-001 | Production traffic **SHALL** use HTTPS with TLS 1.2+ (TLS 1.3 preferred) and HSTS. Passwords, tokens, and session cookies are transmitted only over HTTPS. |
| NFR-SEC-002 | The system **SHALL** address the OWASP Top 10 and target OWASP ASVS Level 1 for the API and web client: parameterized SQL only, server-side membership and role authorization on every space-scoped request, output encoding via React, CSRF protection for cookie-authenticated mutations, and validation of all input. |
| NFR-SEC-003 | Secrets (database credentials, token signing keys, future provider keys) **SHALL** come from environment/secret storage, never from committed files, and **SHALL NOT** appear in logs or client bundles. Local example files contain non-production defaults only. |
| NFR-SEC-004 | Production web responses **SHALL** set a Content-Security-Policy that disallows inline and third-party scripts (`script-src 'self'` by default), plus `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` or stricter, and `Permissions-Policy` restricting unused device features. API responses set `Cache-Control: no-store` on authenticated data. |
| NFR-SEC-005 | Production database storage **SHALL** be encrypted at rest, and remote database connections **SHALL** use TLS. Least-privilege database credentials are used per environment. |
| NFR-SEC-006 | Before public launch, CI **SHALL** run Go vet/tests/build, web lint/type-check/tests/build, and a dependency vulnerability audit that fails on known high or critical vulnerabilities with no documented mitigation. A security review of authentication, session handling, membership/role authorization, invitation flows, and money-moving operations is required before public launch. |

### 6.4 Privacy

| ID | Requirement |
| --- | --- |
| NFR-PRIV-001 | Orrery **SHALL** collect only data needed to operate the product (username, optional display name, password hash, preferences, and user-entered financial records). It **SHALL NOT** sell personal data, run advertising trackers, or use financial records to train third-party models. |
| NFR-PRIV-002 | Logs, error reports, and product analytics **SHALL NOT** contain passwords, tokens, financial amounts, transaction notes, asset names/values, or full usernames/display names. Server logs identify actors by internal UUIDs where identity is needed. Analytics, if enabled, is limited to event names, coarse timestamps, and pseudonymous identifiers, with consent where required by law. |
| NFR-PRIV-003 | Only strictly necessary cookies/local storage are used in the MVP (session and basic UI preferences such as last selected space). Non-essential analytics or marketing cookies are not used without consent. |
| NFR-PRIV-004 | Retention: expired or revoked auth tokens are purged within 24 hours of expiry/revocation; pending invitations expire after 7 days and are purged within 30 days; backups expire per NFR-REL-003; deleted account data follows SRS-PRIV-002/003. |

### 6.5 Accessibility

| ID | Requirement |
| --- | --- |
| NFR-A11Y-001 | Core web flows **SHALL** conform to WCAG 2.2 Level AA, including keyboard operation, visible focus, semantic landmarks and headings, programmatic labels for inputs, error identification tied to fields, status messages, minimum contrast (4.5:1 normal text, 3:1 large text), target size, and reflow at 320 CSS pixels (400% zoom at 1280 px). |
| NFR-A11Y-002 | The UI **SHALL** honor `prefers-reduced-motion`, avoid conveying status by color alone, remain usable at 200% text zoom, and pass automated accessibility checks plus a manual keyboard/screen-reader pass for register/sign-in, transaction entry, transfer, asset purchase, space switching, and member management before private beta. |

### 6.6 Compatibility

| ID | Requirement |
| --- | --- |
| NFR-COMPAT-001 | The PWA **SHALL** support the latest two stable major versions of Chrome, Edge, Firefox, and Safari on desktop, Chrome on Android (latest two), and iOS Safari 16.4+ for installation, with usable layouts from 320 px to 1920+ px wide. |
| NFR-COMPAT-002 | The API **SHALL** accept and emit UTF-8 JSON with standard RFC 3339/ISO 8601 dates and times and **SHALL NOT** depend on a specific client timezone or locale. Currency and date formatting rely on browser `Intl` support. |

### 6.7 Maintainability, observability, and localization

| ID | Requirement |
| --- | --- |
| NFR-MAINT-001 | Required CI checks for merge **SHALL** include Go formatting/vet/tests/build and web lint/type-check/tests/build. Tests for authentication, membership and role authorization, cross-space isolation, money arithmetic, transfers, funded asset create/edit/delete, and overview calculations are mandatory and deterministic, with no external network dependencies in unit tests. |
| NFR-MAINT-002 | Database schema changes **SHALL** be applied only through reviewed migrations. Migrations run before the new application version serves traffic; destructive or locking migrations require an explicit rollout plan. |
| NFR-MAINT-003 | New API endpoints and features **SHALL** update this SRS/PRD only when requirements change and **SHALL** update the OpenAPI contract once it exists. Architectural decisions that alter constraints require an ADR. |
| NFR-OBS-001 | The API **SHALL** emit structured JSON logs containing request ID, method, path, status, response size, and duration for each request, plus error context without sensitive values. Health and readiness endpoints support automated probes. |
| NFR-OBS-002 | Before public launch, production **SHALL** have monitoring and alerts for availability, 5xx error rate, p95 latency, database connectivity/saturation, backup failures, and certificate expiry. |
| NFR-I18N-001 | User-visible strings **SHALL** be kept out of deep component logic to allow later localization. MVP copy is English; money and date display uses locale-aware `Intl` formatting; timezones use IANA identifiers. |

## 7. Verification and traceability

### 7.1 Verification methods

| Method | Applies to |
| --- | --- |
| Go unit tests (`go test`) | Config parsing, validation, username/password rules, session/token logic, handlers, middleware, error envelope |
| Go integration tests against PostgreSQL | Migrations, constraints, atomic transactions/transfers/funded asset mutations, balance derivation, report queries, invitation/ownership transactions, cross-user and cross-space isolation, role matrix, idempotency |
| Web unit/component tests (Vitest) | API client, formatting/parsing helpers, form validation, space context, role-aware controls, key UI states |
| End-to-end browser tests | Register → onboard → account → transaction → transfer → asset purchase → overview; create space → invite → accept → role checks; offline shell and PWA install checks |
| Manual exploratory and accessibility audit | Keyboard/screen-reader pass, zoom/reflow, small viewport, error/offline/read-only states |
| Load test | NFR-PERF-001/002 and NFR-SCALE-001 at the target dataset size |
| Security review | Auth, session handling, invitation flow, membership/role authorization boundaries, CSRF/CORS/headers, dependency audit, secrets |

### 7.2 PRD → SRS traceability

| PRD requirement | SRS requirements |
| --- | --- |
| PRD-AUTH-01 | SRS-AUTH-001, SRS-AUTH-002, SRS-AUTH-003, SRS-AUTH-005, SRS-AUTH-006 |
| PRD-AUTH-02 | SRS-AUTH-004 |
| PRD-AUTH-03 | SRS-AUTH-003 |
| PRD-AUTH-04 | SRS-AUTH-007, SRS-MEM-001, NFR-SEC-002 |
| PRD-SP-01 | SRS-SP-001, SRS-SP-002, SRS-SP-003 |
| PRD-SP-02 | SRS-SP-003, SRS-SP-004, SRS-SP-005, SRS-SP-006 |
| PRD-SP-03 | SRS-MEM-002, SRS-MEM-003 |
| PRD-SP-04 | SRS-MEM-001, SRS-MEM-004, SRS-MEM-005, SRS-MEM-006 |
| PRD-ACC-01 | SRS-ACC-001, SRS-ACC-003 |
| PRD-ACC-02 | SRS-ACC-002, SRS-ACC-006, SRS-TXN-002, SRS-AST-002 |
| PRD-ACC-03 | SRS-ACC-004, SRS-ACC-005 |
| PRD-ACC-04 | SRS-ACC-001, SRS-ACC-002, SRS-RPT-002 |
| PRD-CAT-01 | SRS-CAT-001 |
| PRD-CAT-02 | SRS-CAT-002, SRS-CAT-003 |
| PRD-CAT-03 | SRS-CAT-003, SRS-CAT-004 |
| PRD-CAT-04 | SRS-CAT-005, SRS-UI-004 |
| PRD-TXN-01 | SRS-TXN-001, SRS-UI-001 |
| PRD-TXN-02 | SRS-TXN-002, SRS-TXN-003 |
| PRD-TXN-03 | SRS-TXN-004 |
| PRD-TXN-04 | SRS-TXN-005 |
| PRD-TXN-05 | SRS-TXN-001, SRS-TXN-006, SRS-UI-001, SRS-MEM-001 |
| PRD-AST-01 | SRS-AST-001 |
| PRD-AST-02 | SRS-AST-001, SRS-AST-002 |
| PRD-AST-03 | SRS-AST-003, SRS-AST-004, SRS-UI-004 |
| PRD-AST-04 | SRS-AST-006, SRS-UI-007 |
| PRD-AST-05 | SRS-AST-005, SRS-AST-006 |
| PRD-RPT-01 | SRS-RPT-001, SRS-RPT-006, SRS-UI-003 |
| PRD-RPT-02 | SRS-RPT-002 |
| PRD-RPT-03 | SRS-RPT-003, SRS-UI-002 |
| PRD-RPT-04 | SRS-RPT-001, SRS-RPT-004, SRS-RPT-005, SRS-UI-003, SRS-UI-007 |
| PRD-RPT-05 | SRS-RPT-004 |
| PRD-PWA-01 | SRS-PWA-001 |
| PRD-PWA-02 | SRS-PWA-003, SRS-UI-006, NFR-COMPAT-001 |
| PRD-PWA-03 | SRS-PWA-002, SRS-PWA-004, SRS-UI-005 |
| PRD-PLAT-01 | SRS-API-001, SRS-API-002, SRS-API-003, SRS-API-004, SRS-API-005, SRS-API-006 |
| PRD-SET-01 | SRS-PRO-001, SRS-SP-004 |
| PRD-PRIV-01 | SRS-PRIV-001, SRS-PRIV-002, SRS-PRIV-003 |

### 7.3 Release gates

**Private beta gate**

- All MVP requirements except those marked **(public launch)** are implemented
  and verified.
- Authentication, membership/role authorization, cross-space isolation,
  money arithmetic, transfer atomicity, funded asset mutations, and overview
  calculations have automated tests, including negative isolation tests.
- PWA installability and offline shell behavior pass release checks.
- No known critical or high severity security issue is open.
- Production backups and health/readiness probes are configured.
- Core flows pass the manual accessibility checklist.

**Public launch gate (M6)**

- All private-beta gate items still hold.
- SRS-PRIV-001–003 (export and account deletion) are verified.
- OpenAPI contract is published and drift-checked; backup restore test and
  security review (including shared-space authorization) are complete.
- Dependency audit and monitoring/alerting requirements are in place.
- Launch-market privacy/compliance review is recorded.

## 8. Open issues

The following are tracked as open questions or upcoming ADRs and do not block
this SRS from being reviewed:

| Issue | Owner | Target |
| --- | --- | --- |
| Shared rate limiting and trusted-proxy client IP extraction for multi-instance deployments | Engineering | Before private beta |
| Password recovery design (deferred; choose recovery codes vs. optional email) | Product + engineering | Post-MVP |
| Asset market pricing, manual valuations, sales, gain/loss, lot grouping | Product + engineering | Post-MVP |
| Remaining product decisions listed in [PRD §12](PRD.md#12-assumptions-and-open-questions) | Product | Per PRD |
| Offline data/write-sync design | Engineering + product | After private beta |
| Deployment topology and managed PostgreSQL provider | Engineering | Before private beta |
| Multi-currency accounts inside one space and FX handling | Product + engineering | Post-MVP, before committing to it |
| Audit trail / attribution UI for shared spaces | Product + engineering | After private beta |
