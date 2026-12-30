# ADR-0006: Represent money as integer minor units

- **Status:** Accepted
- **Date:** 2026-12-28
- **Deciders:** Orrery engineering
- **Related:** [SRS](../SRS.md), [Architecture](../architecture.md), [ADR-0009](0009-space-as-shared-financial-container.md)

## Context

Orrery records income, expenses, account balances, transfers, asset values, and
net worth. Floating-point arithmetic cannot represent most decimal money values
exactly (`0.1 + 0.2 != 0.3`), and rounding drift in balances or summaries erodes
user trust. Amounts also need to work identically across Go, PostgreSQL,
TypeScript, and the future mobile client.

The MVP targets a single base currency per space. A user may keep different
spaces in different currencies, but accounts and assets within one space
share its base currency. Multi-currency accounts inside one space and
exchange rates add conversion and rate-date concerns that are not needed to
validate the core product.

## Decision

- Store and transmit monetary amounts as **signed 64-bit integers in the
  currency's minor unit** (for example, cents for USD/EUR, whole yen for JPY),
  accompanied by an ISO 4217 currency code where the currency is not already
  implied by the space.
- **Never use floating-point or binary decimal types for money** in the domain,
  API, or database. Database columns use `BIGINT`. JavaScript clients format
  numbers only for display and never do money math with floating point.
- Each space has **one base currency** in the MVP. All accounts,
  transactions, transfers, asset purchases, and reports in that space use
  it; reports never combine amounts across spaces.
- Minor-unit exponents come from one fixed table shared by every client
  (`packages/api-client/src/money.ts`): 2 for USD, 0 for JPY, 3 for KWD. The
  table follows CLDR, which differs from ISO 4217 for some currencies (IDR and
  HUF have 0 here, 2 in ISO 4217). It is not read from `Intl` at run time,
  because engines disagree. Changing an entry requires migrating stored amounts.
  Parsing user input and formatting for display live at the edges.
- Amounts on income/expense/transfer records are positive; direction is carried
  by the record type and account role. Account balances may be negative
  (notably credit card debt).
- The base currency can be changed only before the first account or asset is
  created; after that it is immutable in the MVP.

## Consequences

### Positive

- Exact addition and subtraction across all services and clients.
- Simple, portable representation (BIGINT / JSON number within safe integer
  range; JavaScript `Number` is exact up to 2^53 − 1, far above realistic
  personal balances).
- Forces explicit thought about currency exponents and rounding at input/output
  boundaries.
- Leaves a clean path to multi-currency: add currency on each record and
  conversion at read time.

### Negative / trade-offs

- Every UI input/output must convert to and from major units, including
  currencies with 0 or 3 decimals.
- API consumers must respect minor units; documentation and examples must be
  explicit (`amount: 1250` means 12.50 in USD).
- One currency per space limits users who hold accounts in more than one
  currency unless they split them across spaces.

### Follow-up

- Build shared parsing/formatting helpers with thorough tests for 0-, 2-, and
  3-decimal currencies before the first money input ships.
- Write an ADR for multi-currency accounts and FX rates before expanding beyond
  one base currency per space.

## Alternatives considered

- **IEEE-754 floating point** — rejected; rounding errors are unacceptable for
  balances and summaries.
- **Decimal strings in JSON (`"12.50"`)** — exact and human-readable, but
  requires arbitrary-precision or scaled-integer handling in every client and
  makes aggregate queries and sums less direct.
- **PostgreSQL `NUMERIC`** — exact in the database, but needs a defined scale
  per currency and still requires decimal handling in Go and TypeScript; integer
  minor units are simpler end to end.
- **Multi-currency from day one** — more capable, but materially expands the
  data model, UX, and reporting scope before product-market fit is tested.
