# ADR-0008: Defer the mobile client; plan for React Native with Expo

- **Status:** Accepted
- **Date:** 2026-12-28
- **Deciders:** Orrery engineering
- **Related:** [PRD](../PRD.md), [SRS](../SRS.md), [Architecture](../architecture.md)

## Context

A React Native mobile app is part of the product vision, but the MVP is a
web/PWA client and the API contract is still being defined. Scaffolding a mobile
app now would mean building against unstable endpoints, duplicating UI work
before core flows are validated, and maintaining a second build/release
pipeline. At the same time, the architecture should not make the future mobile
client an afterthought.

## Decision

- Keep `apps/mobile` as a documented placeholder for now.
- Target **React Native with Expo and TypeScript** when mobile development
  starts. Revisit the framework choice if a concrete requirement (for example,
  heavy native modules) makes a bare React Native workflow necessary; record
  that in a new ADR.
- Build the mobile client against the same `/api/v1` REST/JSON contract and
  error envelope as the web app, including username/password authentication
  and space-scoped resources. Mobile should not require web-only endpoints.
- Do **not** create `packages/` shared code until the mobile app (or another
  consumer) actually needs it. At that point, extract framework-agnostic API
  types/client and domain helpers, not web or native UI.
- Mobile-first release scope when it starts: authentication, space
  list/switching, overview, transactions (including quick entry), accounts, and
  assets. Feature parity with web (including member management) is the default
  unless explicitly narrowed.

## Consequences

### Positive

- Web MVP learns from real usage before mobile engineering time is spent.
- Mobile starts with a more stable contract and documented auth flow.
- Avoids maintaining a premature shared package with a single consumer.
- The API remains the single source of business rules for both clients.

### Negative / trade-offs

- Mobile users wait for a native app; PWA install is the bridge.
- Some API or auth choices that are convenient for web may need adjustment
  when mobile arrives. The auth ADR must consider both clients up front.
- Extracting shared code later takes deliberate effort and a workspace tool.

### Follow-up

- Publish OpenAPI for `/api/v1` before scaffolding `apps/mobile`.
- Choose the auth/session transport with web cookies and mobile secure storage
  in mind.
- Revisit push notifications, biometric unlock, and offline behavior as mobile
  discovery topics.

## Alternatives considered

- **Build mobile in parallel now** — duplicates unfinished flows and slows the
  web beta; rejected for sequencing, not for technical merit.
- **PWA-only forever** — avoids native code, but iOS PWA capabilities and App
  Store presence may be limiting for a finance app long term.
- **Capacitor wrapper around the web app** — quick store packaging, but offers
  weaker native UX and still leaves open whether a real native client is needed.
- **Flutter** — capable cross-platform option, but a second language/UI paradigm
  for a team already using React and TypeScript.
