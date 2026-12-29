# ADR-0001: Monorepo with `apps/api`, `apps/web`, and reserved `apps/mobile`

- **Status:** Accepted
- **Date:** 2026-12-28
- **Deciders:** Orrery engineering
- **Related:** [Architecture](../architecture.md), [SRS](../SRS.md)

## Context

Orrery will ship three clients over time: a Go API, a React PWA, and later a
React Native mobile app. They share one product language, one API contract, and
(eventually) some client-side types or API-client code. The team is small
enough that cross-cutting changes should be atomic — a change to an API field
and both web and mobile clients should be reviewable together.

We also want clear boundaries: Go tooling must not be mixed into the JavaScript
workspace, and the mobile client should not be scaffolded before its contract
exists.

## Decision

Use a single repository with application-first folders:

```text
apps/api/      Go HTTP API
apps/web/      React PWA
apps/mobile/   Reserved for the React Native app
packages/      Reserved for code shared by web and mobile
docs/          PRD, SRS, ADRs, architecture
```

- Each app owns its own toolchain and lockfile: Go modules for `apps/api`,
  `package-lock.json` for `apps/web`.
- Cross-app automation lives at the root (`Makefile`, `compose.yaml`, CI).
- `apps/mobile` and `packages/` contain only a README until there is real code
  to put there.
- Add a JavaScript workspace tool only when a second JS package exists and the
  coordination cost justifies it.

## Consequences

### Positive

- One clone, one PR, one CI run for end-to-end changes.
- Contract and documentation changes stay in sync with implementations.
- Clear ownership and independent build/deploy lifecycles per app.
- No premature monorepo tooling (Nx, Turborepo, Bazel) to maintain.

### Negative / trade-offs

- CI runs API and web jobs separately; path filters may be needed as the repo
  grows.
- Versioning and releases are per app unless coordinated manually.
- Shared JS/TS code has no workspace wiring yet; extracting `packages/` later
  will require adding a workspace tool.

### Follow-up

- Introduce npm workspaces (or another lightweight workspace tool) only when
  `packages/` gets its first real consumer.
- Split CI into affected-project jobs if build times become painful.

## Alternatives considered

- **Polyrepo (separate API, web, mobile repos)** — stronger release isolation,
  but slower contract changes and duplicated docs/tooling for a small team.
- **Flat layout (`backend/`, `frontend/`, `mobile/`)** — equally workable, but
  `apps/` plus `packages/` scales more naturally once shared code exists.
- **Adopt Nx/Turborepo now** — unnecessary orchestration overhead with one
  JavaScript app; revisit when shared packages or more apps exist.
