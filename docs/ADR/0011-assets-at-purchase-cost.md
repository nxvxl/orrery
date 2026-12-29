# ADR-0011: Track asset purchases at cost in the MVP

- **Status:** Accepted
- **Date:** 2026-12-28
- **Deciders:** Orrery product + engineering
- **Related:** [PRD](../PRD.md), [SRS](../SRS.md), [ADR-0006](0006-money-as-integer-minor-units.md), [ADR-0009](0009-space-as-shared-financial-container.md)

## Context

The first draft modelled assets as manually re-valued holdings with a valuation
history (property, vehicles, valuables). The product direction is more
specific: users want to record **purchases of assets** such as gold, silver,
stocks, and bonds and keep the **price they were bought for**. Live market
prices, brokerage integrations, and portfolio performance analytics are not
needed for the MVP.

Two questions shape the model, and the product direction confirms the choices
below:

1. **How is an asset valued?** Without live prices, the only trustworthy number
   is what the user actually paid. Allowing arbitrary manual "current values"
   would mix cost and market value and imply a precision the app cannot verify.
2. **Does buying an asset affect an account?** If a user pays for gold from
   their bank account, counting both the unchanged bank balance and the gold
   purchase would overstate net worth. The purchase either needs to debit a
   space account or be recorded only as an external/pre-existing asset.

## Decision

- An **asset** record represents one **purchase lot** with:
  - `name` (for example, "Antam gold 10g" or "BBCA shares"),
  - `class`: `gold`, `silver`, `stocks`, `bonds`, `property`, `vehicle`, or
    `other`,
  - `purchase_price_minor`: total amount paid in space currency (integer
    minor units, zero allowed for gifts),
  - `purchase_date`,
  - optional `quantity` (decimal, up to 8 fractional digits) and `unit` label
    (for example, gram or share) — descriptive metadata only,
  - optional `note`,
  - optional `source_account_id` identifying the space account used to pay.
- **MVP value equals purchase price (cost basis).** There are no live prices,
  no manual valuation history, and no unrealized gain/loss calculation. The UI
  labels the amount as "purchase price" / "at cost", never as market value.
- **Optional funding account:** if `source_account_id` is set, creating the
  asset atomically debits that account by the purchase price and records the
  asset. This is an asset conversion, **not** an expense or transfer, so it does
  not affect income/expense summaries; net worth is unchanged at the moment of
  purchase (cash down, asset up). If no source account is chosen, the asset is
  recorded without changing any account (for example, a gift or an asset owned
  before using Orrery).
- Editing an asset's price or source account applies the net account delta
  atomically; removing the source account credits it back. Deleting the asset
  credits the source account, if any. Accounts referenced by an asset purchase
  cannot be deleted, only archived.
- Additional purchases of the same item are recorded as separate asset records.
  Grouping lots into holdings and recording sales are post-MVP.
- Assets are included in space net worth and allocation at purchase cost.

## Consequences

### Positive

- Simple, honest numbers: the app never implies a market price it does not
  have.
- The optional funding account keeps account balances and net worth consistent
  when users buy assets from tracked money.
- No market-data vendor, symbol mapping, or exchange-rate complexity in the
  MVP.
- The model leaves room for later market pricing or manual valuation without
  changing how purchases are captured.

### Negative / trade-offs

- Net worth changes only through purchases, sales (not yet supported), or
  account activity; it does not reflect market appreciation or depreciation.
- Users cannot see profit/loss or update an asset's value without changing its
  purchase record (or deleting and re-adding it), which may frustrate
  spreadsheet-trained users.
- Sales are not modelled; deleting an asset is a correction, not a disposal.
  Users who sell an asset cannot record proceeds in the MVP.
- One record per purchase lot can produce duplicate-looking rows for frequent
  buys of the same stock or metal.

### Follow-up

- Design a dedicated ADR for market prices, manual valuations, sales, gain/loss,
  crypto or other new classes, and FX before adding any of them.
- Define how lot grouping/holdings should appear in a future release.

## Alternatives considered

- **Manual valuation history (previous draft)** — allows tracking appreciation
  without live prices, but mixes cost and estimate and adds a second value
  timeline; deferred until user research shows it is needed.
- **Live price feeds** — out of scope by product decision; adds vendors, symbol
  mapping, FX, rate limits, and cost.
- **Asset value not linked to accounts** — simplest, but double-counts net worth
  whenever an asset is bought from a tracked account.
- **Holding with many purchase lots** — better for frequent stock buys, but
  adds grouping, weighted-average cost, and sale accounting before the core
  workflow is validated.
