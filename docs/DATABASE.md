# Orrery — Database Schema and ERD

| Field | Value |
| --- | --- |
| Status | Draft v0.2 — initial schema plus session access credentials |
| Last updated | 2026-12-28 |
| Database | PostgreSQL 17 |
| Migrations | `apps/api/migrations/000001`–`000004` |
| Related documents | [PRD](PRD.md) · [SRS](SRS.md) · [Architecture](architecture.md) · [ADRs](ADR/README.md) |

## 1. Overview

The database is the single source of truth for identity, spaces, memberships,
and all financial records. The schema follows the requirements in the SRS and
the decisions in ADR-0006 (integer minor units), ADR-0009 (space as the shared
financial container), ADR-0010 (username/password auth), and ADR-0011 (assets
at purchase cost).

Core rules reflected in the schema:

- Every financial row belongs to exactly one **space** and is reached only
  through space membership.
- Money is stored as `BIGINT` in the space's base-currency minor units.
- Account balances are **derived** (view `account_balances`), never stored.
- Transactions use composite foreign keys so accounts and categories always
  belong to the same space as the transaction.
- Asset values equal purchase price; there is no valuation table.
- Default categories and custom categories share one table, distinguished by
  `is_default`.
- The owner of a space is the single `space_members` row with
  `role = 'owner'`.

Conventions:

- **Primary keys:** UUID (`gen_random_uuid()`), never sequential integers.
- **Naming:** plural `snake_case` tables, singular columns, explicit constraint
  names (`<table>_<rule>_check`, `<table>_<columns>_key`, `<table>_<columns>_fkey`).
- **Timestamps:** `timestamptz` in UTC, defaulted to `now()`; mutable tables
  have an `updated_at` trigger.
- **Dates:** `date` (`YYYY-MM-DD`), evaluated in the space timezone by the API.
- **Enumerations:** `text` plus named `CHECK` constraints instead of PostgreSQL
  enum types, so new values are simple migrations.
- **Booleans/quantity:** `boolean` and `numeric(20, 8)` for descriptive asset
  quantities. Quantities never participate in money arithmetic.
- **Deletes:** accounts and categories are archived when referenced; spaces,
  transactions, and assets are deleted with cascades or application-ordered
  statements as described below.

## 2. Entity-Relationship Diagram

```mermaid
erDiagram
    users ||--o{ auth_sessions : "has"
    auth_sessions ||--o{ auth_refresh_tokens : "rotates"

    users ||--o{ space_members : "joins"
    spaces ||--o{ space_members : "includes"
    spaces ||--o{ space_invitations : "offers"
    users ||--o{ space_invitations : "receives (invitee)"
    users ||--o{ space_invitations : "sends (inviter)"

    spaces ||--o{ accounts : "tracks"
    spaces ||--o{ categories : "classifies"
    spaces ||--o{ transactions : "records"
    spaces ||--o{ assets : "owns"
    spaces ||--o{ idempotency_records : "caches"

    accounts |o--o{ transactions : "source account (expense/transfer)"
    accounts |o--o{ transactions : "target account (income/transfer)"
    categories |o--o{ transactions : "category (income/expense)"
    accounts |o--o{ assets : "funding account (optional)"
    users |o--o{ assets : "created by (nullable)"

    users {
        uuid id PK
        text username UK "lowercase, 3-30 chars"
        text display_name
        text password_hash
        timestamptz created_at
        timestamptz updated_at
    }

    auth_sessions {
        uuid id PK
        uuid user_id FK
        bytea access_token_hash UK "SHA-256, 32 bytes"
        timestamptz access_expires_at "at most 15 minutes"
        timestamptz created_at
        timestamptz last_used_at "nullable"
        timestamptz expires_at "absolute 30-day session expiry"
        timestamptz revoked_at "nullable"
        text revoked_reason "nullable"
    }

    auth_refresh_tokens {
        uuid id PK
        uuid session_id FK
        bytea token_hash UK "SHA-256, 32 bytes"
        timestamptz issued_at
        timestamptz expires_at
        timestamptz used_at "nullable"
        uuid replaced_by_token_id FK "nullable, self-reference"
    }

    spaces {
        uuid id PK
        text name
        text base_currency "nullable until onboarding"
        text timezone "nullable until onboarding"
        boolean onboarding_complete
        timestamptz created_at
        timestamptz updated_at
    }

    space_members {
        uuid space_id PK, FK
        uuid user_id PK, FK
        text role "owner, editor, or viewer"
        timestamptz joined_at
        timestamptz updated_at
    }

    space_invitations {
        uuid id PK
        uuid space_id FK
        uuid invitee_user_id FK
        uuid inviter_user_id FK
        text role "editor or viewer"
        text status "pending, accepted, declined, revoked, expired"
        timestamptz expires_at
        timestamptz responded_at "nullable"
        timestamptz created_at
        timestamptz updated_at
    }

    accounts {
        uuid id PK
        uuid space_id FK
        text name
        text type "cash, bank, ewallet, credit_card, other"
        bigint opening_balance_minor
        timestamptz archived_at "nullable"
        timestamptz created_at
        timestamptz updated_at
    }

    categories {
        uuid id PK
        uuid space_id FK
        text name
        text kind "income or expense"
        boolean is_default
        timestamptz archived_at "nullable"
        timestamptz created_at
        timestamptz updated_at
    }

    transactions {
        uuid id PK
        uuid space_id FK
        text type "income, expense, or transfer"
        bigint amount_minor "positive"
        date date
        text note "nullable, max 500"
        uuid source_account_id FK "nullable, expense/transfer"
        uuid target_account_id FK "nullable, income/transfer"
        uuid category_id FK "nullable, income/expense"
        timestamptz created_at
        timestamptz updated_at
    }

    assets {
        uuid id PK
        uuid space_id FK
        text name
        text class "gold, silver, stocks, bonds, property, vehicle, other"
        bigint purchase_price_minor "non-negative"
        date purchase_date
        numeric quantity "nullable, 12.8"
        text unit "nullable, required with quantity"
        uuid source_account_id FK "nullable funding account"
        text note "nullable, max 500"
        uuid created_by_user_id FK "nullable, ON DELETE SET NULL"
        timestamptz created_at
        timestamptz updated_at
    }

    idempotency_records {
        uuid space_id PK, FK
        text endpoint PK
        text key PK "8-128 visible ASCII chars"
        bytea request_fingerprint "SHA-256, 32 bytes"
        smallint response_status
        jsonb response_body
        timestamptz created_at
        timestamptz expires_at
    }
```

The `account_balances` view is defined over `accounts`, `transactions`, and
`assets`; it is omitted from the diagram to keep the stored relationships
readable.

## 3. Table Reference

### 3.1 `users`

Registered accounts. Username is the only login identifier; no email is stored.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK, `gen_random_uuid()` |
| `username` | `text` | no | Unique; matches `^[a-z][a-z0-9_]{2,29}$` |
| `display_name` | `text` | no | 1–80 chars, trimmed; defaults to username in the service |
| `password_hash` | `text` | no | Argon2id encoded hash; never returned by the API |
| `created_at` | `timestamptz` | no | Default `now()` |
| `updated_at` | `timestamptz` | no | Maintained by trigger |

Constraints and indexes:

- `users_username_key` unique on `username`.
- `users_username_format_check`, `users_display_name_check`,
  `users_password_hash_check`.
- Trigger `users_set_updated_at`.

### 3.2 `auth_sessions`

One login session and refresh-token family.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK; also the session/family identifier |
| `user_id` | `uuid` | no | FK → `users.id`, `ON DELETE CASCADE` |
| `access_token_hash` | `bytea` | no | SHA-256 of the current opaque bearer access token; unique; 32 bytes (added in `000004`) |
| `access_expires_at` | `timestamptz` | no | Access-token expiry, at most 15 minutes after issue and never after `expires_at` (added in `000004`) |
| `created_at` | `timestamptz` | no | Default `now()` |
| `last_used_at` | `timestamptz` | yes | Updated on successful refresh |
| `expires_at` | `timestamptz` | no | Absolute refresh-session expiry (≤ 30 days) |
| `revoked_at` | `timestamptz` | yes | Set when logged out, password changed, or reuse detected |
| `revoked_reason` | `text` | yes | `logout`, `password_change`, `reuse_detected`, or `account_deletion`; paired with `revoked_at` |

Constraints and indexes:

- `auth_sessions_expiry_check`, `auth_sessions_last_used_check`,
  `auth_sessions_revocation_check`, `auth_sessions_revoked_reason_check`.
- `auth_sessions_access_token_hash_key` unique on `access_token_hash`;
  `auth_sessions_access_token_hash_length_check` (32 bytes);
  `auth_sessions_access_expiry_check` (`access_expires_at > created_at` and
  `<= expires_at`).
- Indexes on `user_id`, `expires_at`, `access_token_hash` (via unique
  constraint), and `access_expires_at`.

The opaque access token is stored only as a hash; refreshing rotates both the
access and refresh tokens on the same session without extending `expires_at`.
See [ADR-0013](ADR/0013-auth-session-transport.md). Migration `000004` clears
pre-release sessions before adding these non-null columns.

### 3.3 `auth_refresh_tokens`

Hashed rotating refresh credentials. A session is the token family; rotations
insert a new row and mark the previous row used.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK |
| `session_id` | `uuid` | no | FK → `auth_sessions.id`, `ON DELETE CASCADE` |
| `token_hash` | `bytea` | no | SHA-256 of the raw token; unique; exactly 32 bytes |
| `issued_at` | `timestamptz` | no | Default `now()` |
| `expires_at` | `timestamptz` | no | Token expiry, no later than the session's expiry |
| `used_at` | `timestamptz` | yes | Set when rotated; a second use is replay |
| `replaced_by_token_id` | `uuid` | yes | Self-FK → `auth_refresh_tokens.id`, `ON DELETE SET NULL` |

Constraints and indexes:

- `auth_refresh_tokens_hash_key` unique on `token_hash`.
- `auth_refresh_tokens_hash_length_check`,
  `auth_refresh_tokens_expiry_check`, `auth_refresh_tokens_used_at_check`.
- Indexes on `session_id` and `expires_at`.

Refresh flow (service transaction): look up the hash, reject if the session is
revoked/expired or the token is expired; if `used_at` is already set, revoke the
session (`reuse_detected`); otherwise insert a new token, then set the old
token's `used_at` and `replaced_by_token_id`.

### 3.4 `spaces`

A personal or shared set of books. The owner is derived from `space_members`
(`role = 'owner'`); there is no duplicated owner column on `spaces`.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK |
| `name` | `text` | no | 1–80 chars, trimmed; duplicates allowed |
| `base_currency` | `text` | yes | ISO 4217 uppercase code; `NULL` only during default-space onboarding |
| `timezone` | `text` | yes | IANA timezone; `NULL` only during default-space onboarding |
| `onboarding_complete` | `boolean` | no | Default `false` |
| `created_at` / `updated_at` | `timestamptz` | no | `updated_at` maintained by trigger |

Constraints and indexes:

- `spaces_name_check`, `spaces_base_currency_format_check`,
  `spaces_timezone_format_check`.
- `spaces_onboarding_state_check`: `onboarding_complete` is true exactly when
  both currency and timezone are non-null; incomplete spaces have both null.
- Currency validity against ISO 4217, timezone validity against IANA, the
  onboarding gate, and the base-currency lock are enforced by the service; the
  currency-lock check must lock the space row (`SELECT … FOR UPDATE`) while
  creating the first account or asset.

### 3.5 `space_members`

Membership and role of a user in a space. Composite primary key
`(space_id, user_id)`.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `space_id` | `uuid` | no | PK, FK → `spaces.id`, `ON DELETE CASCADE` |
| `user_id` | `uuid` | no | PK, FK → `users.id`, `ON DELETE RESTRICT` |
| `role` | `text` | no | `owner`, `editor`, or `viewer` |
| `joined_at` | `timestamptz` | no | Default `now()` |
| `updated_at` | `timestamptz` | no | Maintained by trigger on role change |

Constraints and indexes:

- `space_members_role_check`.
- `space_members_one_owner_idx`: partial unique index on `(space_id) WHERE role = 'owner'`
  — at most one owner per space.
- Index on `user_id` for listing a user's spaces.

Invariants maintained by service transactions:

- Creating a space inserts the space and its owner membership together.
- Ownership transfer demotes the current owner to `editor` first, then promotes
  the target `editor` to `owner` in the same transaction (the partial unique
  index stays satisfied).
- The owner membership cannot be removed or changed through member endpoints;
  the owner must transfer ownership or delete the space.
- `ON DELETE RESTRICT` on `user_id` means deleting a user requires removing
  their memberships (and deleting/transferring owned spaces) first, as required
  by the account-deletion flow.

### 3.6 `space_invitations`

In-app invitations addressed to an existing user by username.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK |
| `space_id` | `uuid` | no | FK → `spaces.id`, `ON DELETE CASCADE` |
| `invitee_user_id` | `uuid` | no | FK → `users.id`, `ON DELETE CASCADE` |
| `inviter_user_id` | `uuid` | no | FK → `users.id`, `ON DELETE CASCADE` |
| `role` | `text` | no | `editor` or `viewer` |
| `status` | `text` | no | `pending`, `accepted`, `declined`, `revoked`, or `expired`; default `pending` |
| `expires_at` | `timestamptz` | no | Default `now() + 7 days` |
| `responded_at` | `timestamptz` | yes | Required for every non-pending status, null while pending |
| `created_at` / `updated_at` | `timestamptz` | no | `updated_at` maintained by trigger |

Constraints and indexes:

- `space_invitations_role_check`, `space_invitations_status_check`,
  `space_invitations_not_self_check`, `space_invitations_expiry_check`,
  `space_invitations_response_state_check`.
- `space_invitations_one_pending_idx`: partial unique index on
  `(space_id, invitee_user_id) WHERE status = 'pending'`. A pending row that
  has passed `expires_at` must be moved to `expired` before a new invitation
  can be created; the cleanup/lazy-expiry logic owns that transition.
- Index on `(invitee_user_id, status, expires_at)` for the inbox and on
  `(space_id, status, created_at)` for owner listings.
- Invitations are never deleted when accepted/declined; they retain their
  history with `status` and `responded_at`.

### 3.7 `accounts`

Money sources inside a space. Current balances are not stored.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK |
| `space_id` | `uuid` | no | FK → `spaces.id`, `ON DELETE CASCADE` |
| `name` | `text` | no | 1–80 chars, trimmed; duplicates allowed |
| `type` | `text` | no | `cash`, `bank`, `ewallet`, `credit_card`, `other` |
| `opening_balance_minor` | `bigint` | no | Signed minor units, default `0`; negative for debt |
| `archived_at` | `timestamptz` | yes | `NULL` = active |
| `created_at` / `updated_at` | `timestamptz` | no | `updated_at` maintained by trigger |

Constraints and indexes:

- Unique `(space_id, id)` so child tables can use same-space composite FKs.
- `accounts_name_check`, `accounts_type_check`,
  `accounts_opening_balance_range_check` (±9,000,000,000,000,000).
- `accounts_space_listing_idx` on
  `(space_id, (archived_at IS NOT NULL), lower(name), created_at, id)` for the
  active-first, name-sorted account list.
- Account deletion is protected by the composite foreign keys from
  `transactions` and `assets` (default `NO ACTION`). The service checks first
  and returns `409 account_has_activity`; the FK remains the final guard.

### 3.8 `categories`

Income and expense categories, seeded defaults and user-created custom rows.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK |
| `space_id` | `uuid` | no | FK → `spaces.id`, `ON DELETE CASCADE` |
| `name` | `text` | no | 1–60 chars, trimmed |
| `kind` | `text` | no | `income` or `expense`; immutable |
| `is_default` | `boolean` | no | `true` for seeded defaults; default `false` |
| `archived_at` | `timestamptz` | yes | `NULL` = active |
| `created_at` / `updated_at` | `timestamptz` | no | `updated_at` maintained by trigger |

Constraints and indexes:

- Unique `(space_id, id)` for same-space composite FKs.
- `categories_space_kind_name_key`: unique index on
  `(space_id, kind, lower(name))` spanning active, archived, default, and
  custom rows.
- `categories_space_listing_idx` on
  `(space_id, kind, (archived_at IS NOT NULL), lower(name), id)`.
- `categories_name_check`, `categories_kind_check`.
- Deleting a default category is blocked by the service (DB `DELETE` on a
  referenced default row is also blocked by `transactions_category_fkey`). For
  custom-category deletion, the service transaction reassigns referencing
  transactions to the active same-kind target and then deletes the category.

### 3.9 `transactions`

Income, expense, and transfer entries in one table; the type determines which
account references are populated.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK |
| `space_id` | `uuid` | no | FK → `spaces.id`, `ON DELETE CASCADE` |
| `type` | `text` | no | `income`, `expense`, or `transfer` |
| `amount_minor` | `bigint` | no | Positive, 1–9,000,000,000,000,000 |
| `date` | `date` | no | `>= 1900-01-01`; not after "today" in the space timezone (service) |
| `note` | `text` | yes | 1–500 chars after trimming; empty is stored as `NULL` |
| `source_account_id` | `uuid` | yes | Expense or transfer source; `NULL` for income |
| `target_account_id` | `uuid` | yes | Income or transfer target; `NULL` for expense |
| `category_id` | `uuid` | yes | Required for income/expense; `NULL` for transfer |
| `created_at` / `updated_at` | `timestamptz` | no | `updated_at` maintained by trigger |

Shape constraint (`transactions_shape_check`):

| `type` | `source_account_id` | `target_account_id` | `category_id` |
| --- | --- | --- | --- |
| `income` | `NULL` | required | required (income kind) |
| `expense` | required | `NULL` | required (expense kind) |
| `transfer` | required | required, `<> source` | `NULL` |

Constraints and indexes:

- Composite FKs `(space_id, source_account_id)`,
  `(space_id, target_account_id)` → `accounts(space_id, id)`, and
  `(space_id, category_id)` → `categories(space_id, id)` guarantee same-space
  references. They use default `NO ACTION` so a space delete can cascade
  accounts, categories, and transactions together, while deleting a referenced
  account/category directly fails.
- `transactions_amount_range_check`, `transactions_date_range_check`,
  `transactions_note_check`.
- Category-kind matching (`income` category for income, `expense` category for
  expense) and "not a future date" are enforced by the service, which loads the
  category kind and evaluates today in `spaces.timezone`.
- `transactions_space_timeline_idx` on
  `(space_id, date DESC, created_at DESC, id DESC)` — default list order and
  monthly reports.
- `transactions_space_type_timeline_idx` on
  `(space_id, type, date DESC, created_at DESC, id DESC)` — type filter and
  report aggregates.
- Partial indexes on `(space_id, source_account_id, date DESC)`,
  `(space_id, target_account_id, date DESC)`, and
  `(space_id, category_id, date DESC)` for account/category filters, balance
  derivation, and category reassignment.
- Free-text note search (`q`) uses a case-insensitive substring predicate
  scoped to `space_id`; no trigram index is added for the MVP volumes.

### 3.10 `assets`

Purchase lots valued at purchase price. One row per purchase; there is no
valuation, price, or sale table in the MVP.

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK |
| `space_id` | `uuid` | no | FK → `spaces.id`, `ON DELETE CASCADE` |
| `name` | `text` | no | 1–100 chars, trimmed |
| `class` | `text` | no | `gold`, `silver`, `stocks`, `bonds`, `property`, `vehicle`, `other` |
| `purchase_price_minor` | `bigint` | no | Total paid, 0–9,000,000,000,000,000 |
| `purchase_date` | `date` | no | `>= 1900-01-01`; not in the future (service) |
| `quantity` | `numeric(20, 8)` | yes | Positive, up to 12 integer and 8 fractional digits; descriptive only |
| `unit` | `text` | yes | 1–20 chars, trimmed; required when `quantity` is present |
| `source_account_id` | `uuid` | yes | Optional funding account; its balance is reduced by the purchase price |
| `note` | `text` | yes | 1–500 chars after trimming |
| `created_by_user_id` | `uuid` | yes | FK → `users.id`, `ON DELETE SET NULL`; tombstoned on account deletion |
| `created_at` / `updated_at` | `timestamptz` | no | `updated_at` maintained by trigger |

Constraints and indexes:

- Composite FK `(space_id, source_account_id)` → `accounts(space_id, id)` with
  default `NO ACTION`: funds cannot reference another space, deleting a
  funding account is blocked, and space deletion still cascades both tables.
- `assets_name_check`, `assets_class_check`,
  `assets_purchase_price_range_check`, `assets_purchase_date_range_check`,
  `assets_quantity_check`, `assets_unit_check`, `assets_quantity_unit_check`,
  `assets_note_check`.
- `assets_space_purchases_idx` on
  `(space_id, purchase_date DESC, created_at DESC, id DESC)` — default list
  order.
- `assets_space_class_idx` on `(space_id, class)` for allocation grouping.
- `assets_source_account_idx` on `(space_id, source_account_id)` partial index —
  funding lookups and balance derivation.

### 3.11 `idempotency_records`

Replay cache for transaction creation requests (including transfers).

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `space_id` | `uuid` | no | PK, FK → `spaces.id`, `ON DELETE CASCADE` |
| `endpoint` | `text` | no | PK; 1–100 chars, e.g. `POST /transactions` |
| `key` | `text` | no | PK; 8–128 visible ASCII characters (`!`–`~`) |
| `request_fingerprint` | `bytea` | no | SHA-256 (32 bytes) of the canonical request payload |
| `response_status` | `smallint` | no | Original 2xx status (200–299) |
| `response_body` | `jsonb` | no | Original JSON object, replayed verbatim |
| `created_at` | `timestamptz` | no | Default `now()` |
| `expires_at` | `timestamptz` | no | Default `now() + 24 hours` |

Constraints and indexes:

- Primary key `(space_id, endpoint, key)`.
- `idempotency_records_endpoint_check`, `idempotency_records_key_check`,
  `idempotency_records_fingerprint_check`,
  `idempotency_records_response_status_check`,
  `idempotency_records_response_body_check`,
  `idempotency_records_expiry_check`.
- Index on `expires_at` for periodic cleanup.
- Creation flow: inside the same transaction as the transaction insert, look up
  the key; on replay with the same fingerprint return the stored response; on
  replay with a different fingerprint return `409 idempotency_conflict`. A
  concurrent duplicate loses on the primary key and is retried as a replay.

### 3.12 View `account_balances`

Derived current balance for every account in minor units:

```text
current_balance_minor =
    opening_balance_minor
  + income received into the account
  - expenses paid from the account
  + incoming transfers
  - outgoing transfers
  - purchase prices of assets funded from the account
```

The view returns `account_id`, `space_id`, `name`, `type`,
`opening_balance_minor`, `archived_at`, `created_at`, `updated_at`, and
`current_balance_minor` (`bigint`). All amounts use the space's base currency
and there is no exchange-rate conversion. The view intentionally computes from
committed rows; services query it inside the same transaction after mutations
so responses are consistent with the write.

## 4. Cross-Cutting Design Decisions

| Topic | Decision |
| --- | --- |
| Same-space integrity | Accounts and categories expose `UNIQUE (space_id, id)`; transactions and assets reference them through composite FKs on `(space_id, <ref_id>)`. Cross-space references are rejected by the database, not only by the service. |
| Balance correctness | No `current_balance` column. `account_balances` is the only formula; funded asset purchases subtract from the account that paid. |
| Money | `BIGINT` minor units with range checks; no floating point anywhere. |
| Owner model | Owner is the single `space_members` row with `role = 'owner'`, protected by a partial unique index. Ownership lives in one place instead of duplicating `owner_user_id` on `spaces`. The service keeps at least one owner transactionally. |
| Membership deletion | `space_members.user_id` uses `ON DELETE RESTRICT`; deleting a user requires deleting owned spaces and removing other memberships first. Invitations cascade; asset creator attribution becomes `NULL`. |
| Space delete | Cascades to memberships, invitations, accounts, categories, transactions, assets, and idempotency records. Composite child FKs use `NO ACTION` so the cascades succeed as one statement. |
| Categories | Seeded defaults and custom categories share one table. Defaults can be renamed/archived but not deleted. Custom deletion reassigns transactions then deletes in a service transaction. |
| Account delete | `409 account_has_activity` when any transaction, transfer, or asset references the account; DB FKs remain the final guard. Referenced accounts use `archived_at` instead. |
| Onboarding | `spaces_onboarding_state_check` keeps currency/timezone and `onboarding_complete` consistent; the service gates account, transaction, and asset creation until complete. |
| Transaction shape | Enforced by `transactions_shape_check`; category-kind matching and future-date rejection need cross-row/clock checks and live in the service. |
| Privacy | No email addresses; secrets are stored only as hashes; deleting a user/space removes dependent rows or nulls attribution. |
| Audit trail | Only `created_at`/`updated_at` are stored in the MVP. `created_by` is kept on assets only (for account-deletion attribution); per-record change history is post-MVP. |

### 4.1 Transactions the service must run atomically

1. **Create space:** insert `spaces`, insert owner `space_members`, seed default
   `categories`.
2. **Transfer ownership:** demote owner to `editor`, promote target `editor` to
   `owner` (same transaction, demotion first).
3. **Accept invitation:** lock/check invitation is still pending and unexpired,
   insert `space_members`, mark invitation `accepted` with `responded_at`.
4. **Create/edit/delete income, expense, or transfer:** validate active
   account/category and kind; write transaction; affected balances are derived
   by the view, no separate balance update exists.
5. **Create/edit/delete funded asset:** validate active funding account or keep
   an unchanged archived reference; write asset; account balance changes are
   derived from `assets.source_account_id` and `purchase_price_minor`.
6. **Delete custom category:** if referenced, validate an active same-kind
   target category, update all referencing `transactions.category_id`, delete
   the category.
7. **Create wallet/change currency or onboarding:** lock the space row before
   checking the currency lock / onboarding gate so concurrent account or asset
   creation cannot race.
8. **Delete user (public launch):** handle owned spaces (delete or transfer),
   delete remaining memberships, then delete the user; auth sessions cascade,
   asset `created_by_user_id` is set to `NULL`.

## 5. Migration Files

| File | Creates |
| --- | --- |
| `000001_create_identity.up.sql` / `.down.sql` | `set_updated_at()`, `users`, `auth_sessions`, `auth_refresh_tokens` |
| `000002_create_spaces.up.sql` / `.down.sql` | `spaces`, `space_members`, `space_invitations` |
| `000003_create_ledger.up.sql` / `.down.sql` | `accounts`, `categories`, `transactions`, `assets`, `idempotency_records`, view `account_balances` |
| `000004_add_session_access_tokens.up.sql` / `.down.sql` | Adds hashed access credentials and expiry to `auth_sessions` (ADR-0013) |

Migrations are embedded into the binary and applied with **golang-migrate**
(ADR-0012). Start the database and apply pending migrations from the repository
root:

```bash
make db-up
make db-migrate
```

`make db-migrate` runs `go run ./cmd/migrate up` from `apps/api` with
`apps/api/.env` loaded. The CLI supports:

| Command | Behaviour |
| --- | --- |
| `go run ./cmd/migrate up` | Apply all pending migrations; prints "database is up to date" when nothing is pending |
| `go run ./cmd/migrate down` | Roll back exactly one migration (development/emergency use) |
| `go run ./cmd/migrate version` | Print the applied version and clean/dirty state |

`make db-rollback` wraps `down`, and `make api` runs `up` before starting the
API. golang-migrate creates the `schema_migrations (version, dirty)` table,
uses a PostgreSQL advisory lock while migrating, and marks the database dirty
if a migration fails; `up`/`down` refuse to continue on a dirty database until
it is repaired.

Apply migrations before deploying a new API version; the API process itself
does not auto-migrate. Production rollbacks should be forward fixes rather
than `down` migrations. The schema in this repository has been applied,
constraint-tested, rolled back to zero, and re-applied against PostgreSQL 17
using the runner.

## 6. Deliberately Deferred

- Row-Level Security (authorization stays in the API with membership checks).
- `pg_trgm` or full-text indexes for note search.
- Historical net-worth snapshots / materialized reporting tables.
- Transaction and account change history / audit log.
- Multi-currency accounts, exchange rates, and per-record currency.
- Asset valuations, market prices, sales, gain/loss, and lot grouping.
- Email addresses, recovery credentials, and notification preferences.
- Soft-delete tombstones beyond asset creator attribution.

## 7. ERD Change Log

| Version | Date | Change |
| --- | --- | --- |
| 0.1 | 2026-12-28 | Initial schema and ERD: identity, sessions, spaces, memberships, invitations, accounts, categories, transactions, assets, idempotency, derived balances view |
| 0.2 | 2026-12-28 | Add hashed access-token columns to `auth_sessions` for opaque bearer sessions (ADR-0013) |
