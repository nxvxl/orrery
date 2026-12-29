# ADR-0004: React + Vite PWA with TanStack Query and Tailwind CSS

- **Status:** Accepted
- **Date:** 2026-12-28
- **Deciders:** Orrery engineering
- **Related:** [PRD](../PRD.md), [SRS](../SRS.md), [Architecture](../architecture.md)

## Context

The web client must be fast on mid-range phones, installable as a PWA, and
usable offline at least for the app shell. It is a private, authenticated
personal-finance tool, so SEO and server-side rendering are not priorities. The
team also plans a React Native client later, so keeping React and TypeScript
skills transferable is valuable.

The frontend will grow feature by feature (auth, accounts, categories,
transactions, assets, reporting) and needs conventions that prevent it from
becoming a single tangled folder.

## Decision

Use a **single-page React application** built with:

- **React 19 + TypeScript (strict)** with **Vite** as the build tool.
- **React Router** for client-side routing, with a persistent `AppShell` layout.
- **TanStack Query** for server state, caching, retries, and invalidation after
  mutations. No global client-state library is introduced until there is state
  that is not server state.
- **Tailwind CSS v4** with design tokens declared in CSS (`@theme`) and shared
  primitives in `src/components/ui`.
- **vite-plugin-pwa** (Workbox) for the manifest, icons, and generated service
  worker.
- **Feature-first source layout**: `src/features/<feature>` owns pages, hooks,
  and feature components; `src/components` holds only cross-feature layout and
  UI primitives.

## Consequences

### Positive

- Static assets can be hosted from any CDN or behind the API origin; no Node
  server is required in production.
- The PWA approach gives installability and offline shell support now, and
  leaves room for a richer offline strategy later.
- TanStack Query removes most manual loading/error/cache code and pairs well
  with optimistic updates when needed.
- Tailwind tokens keep visual decisions consistent across features.
- React/TypeScript knowledge carries over to React Native.

### Negative / trade-offs

- No SSR/SSG: not suitable for public marketing pages or SEO-sensitive content
  without a separate site.
- Client-side rendering means a loading state on first paint; route-level code
  splitting may be needed as the bundle grows.
- Service worker caching adds a second caching layer that must be understood
  during debugging and deploys.
- Tailwind utility markup can become verbose without shared components.

### Follow-up

- Add route-level code splitting when the main bundle exceeds the performance
  budget in the SRS.
- Establish form and toast primitives in `components/ui` before building the
  first data-entry flows.
- Revisit client state tooling only if cross-feature client state appears.

## Alternatives considered

- **Next.js / Remix** — strong SSR and routing, but unnecessary server runtime
  for an authenticated SPA and more deployment complexity than the MVP needs.
- **Vue / Svelte** — both capable; React was chosen for ecosystem depth and
  future React Native reuse.
- **Angular** — heavier framework footprint for a small team and a compact app.
- **React Native Web or Capacitor** — sharing the mobile UI now would constrain
  the web experience before the mobile app exists.
