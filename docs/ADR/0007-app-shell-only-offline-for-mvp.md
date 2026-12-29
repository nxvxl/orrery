# ADR-0007: Cache only the app shell offline in the MVP

- **Status:** Accepted
- **Date:** 2026-12-28
- **Deciders:** Orrery engineering
- **Related:** [PRD](../PRD.md), [SRS](../SRS.md), [Architecture](../architecture.md)

## Context

Orrery is a PWA and users will expect it to open from their home screen and not
show a browser error page on a weak connection. Full offline-first finance
management is attractive, but it introduces hard problems: local persistence of
sensitive data, queued mutations, idempotency, conflict resolution across
devices, and reporting over partially synced data. Those problems deserve a
dedicated design once the core online flows and API contract are stable.

## Decision

For the MVP:

- Precache the **app shell** (HTML, JS, CSS, icons, manifest) with a generated
  Workbox service worker so the shell loads offline and client-side routes fall
  back to `index.html`.
- Do **not** cache API responses containing financial data and do **not**
  support offline mutations.
- When the API is unreachable, show an explicit offline/unavailable state with
  a retry action; never display stale account or asset numbers as if they were
  current.
- Use `autoUpdate` service-worker registration with cache cleanup. Because there
  are no offline writes, activating a new shell does not risk unsynced data.
- A new offline-sync design must be recorded in a superseding or new ADR before
  offline reads or writes are added.

## Consequences

### Positive

- Installable, fast-launching PWA without the complexity and risk of a local
  financial database.
- No conflict-resolution or duplicate-transaction bugs from queued writes in
  the first release.
- Sensitive financial data is not persisted in browser caches beyond the active
  session's in-memory/HTTP cache behavior.
- Clear expectations: offline means "the app opens and explains it is offline".

### Negative / trade-offs

- Users cannot review balances or record expenses while fully offline in the
  MVP.
- The service worker provides little beyond shell caching, so "offline support"
  in marketing must be described precisely.
- Adding offline sync later will touch data fetching, auth refresh, and service
  worker routing and will need a careful migration.

### Follow-up

- Evaluate PowerSync, ElectricSQL, RxDB, or a custom outbox/idempotency design
  when offline writes become a priority; record the chosen approach in an ADR.
- Ensure every data view has a clear loading, error, and offline state.

## Alternatives considered

- **Network-only (no service worker)** — simpler, but fails the installable PWA
  baseline and gives a poor experience on flaky mobile networks.
- **Cache API GET responses with a network-first strategy** — easy to add, but
  can show stale balances without clear freshness and stores financial data in
  the browser cache; not worth the ambiguity for MVP.
- **Full offline-first now** — best long-term mobile experience, but requires a
  sync engine, conflict rules, and more testing than the feature set justifies
  today.
