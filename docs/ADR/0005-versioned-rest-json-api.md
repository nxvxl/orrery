# ADR-0005: Versioned REST/JSON API conventions

- **Status:** Accepted
- **Date:** 2026-12-28
- **Deciders:** Orrery engineering
- **Related:** [Architecture](../architecture.md), [SRS](../SRS.md), [PRD](../PRD.md), [ADR-0009](0009-space-as-shared-financial-container.md)

## Context

The Go API serves the React PWA now and a React Native client later. Both need
one predictable contract: how resources are named, how versions are handled,
how errors are shaped, and how clients distinguish "the server is alive" from
"the server can reach its database". The API is resource-oriented (accounts,
transactions, assets) with little need for ad-hoc queries or nested graph
fetching.

## Decision

- **REST over HTTPS with JSON bodies**, all routes under `/api/v1`.
- **Resource-oriented URLs using plural nouns**. Top-level user resources are
  `/me`, `/spaces`, and `/invitations`. Space-scoped financial resources
  are nested under the space (see ADR-0009): `/spaces/{space_id}/accounts`,
  `/categories`, `/transactions`, `/assets`, and `/reports/overview`.
- **Versioning in the URL path.** Breaking changes require a new version
  (`/api/v2`); additive, backward-compatible fields do not.
- **JSON field names use `snake_case`.** Timestamps are RFC 3339 in UTC; calendar
  dates use `YYYY-MM-DD`; months use `YYYY-MM`.
- **One error envelope** for all non-2xx responses:

  ```json
  {
    "error": {
      "code": "validation_error",
      "message": "amount must be greater than zero",
      "details": [{ "field": "amount", "code": "must_be_positive", "message": "…" }]
    }
  }
  ```

  `details` is optional and is used for field-level validation errors.
- **Consistent status codes**: `200`/`201`/`204` on success, `400` for malformed
  requests, `401` unauthenticated, `403` forbidden (member lacks the required
  space role), `404` not found (also used for spaces and resources the
  caller is not a member of), `409` conflict, `422` validation failure, `429`
  rate limited, `500` unexpected server error.
- **Liveness and readiness are separate**: `GET /api/v1/health` checks only the
  process; `GET /api/v1/ready` checks dependencies such as PostgreSQL.
- **Lists are paginated and deterministically ordered**; filters are query
  parameters and are combinable.
- The API contract will be documented in OpenAPI before the mobile client is
  scaffolded.

## Consequences

### Positive

- Simple to implement, test with `httptest`, inspect with curl, and consume from
  both web and mobile.
- A stable error shape lets clients show field errors and handle auth/rate
  limits consistently.
- URL versioning gives mobile clients a safe upgrade path after they are
  installed on user devices.
- Health and readiness map directly to container orchestrator probes.

### Negative / trade-offs

- REST resource shapes may need careful design for dashboard aggregates and
  transfer workflows; purpose-built endpoints (for example, a report endpoint)
  are acceptable when they do not fit CRUD.
- URL versioning can lead to duplicated handlers if breaking changes are
  frequent; we rely on additive evolution to avoid that.
- Snake_case JSON differs from TypeScript's usual camelCase; mapping is handled
  in the API client layer.
- OpenAPI must be maintained or generated; drift is a real risk until automated.

### Follow-up

- Add the validation `details` shape to `writeError` when the first validated
  endpoint is built (the current envelope already permits it additively).
- Publish an OpenAPI document and check it in CI before starting `apps/mobile`.

## Alternatives considered

- **GraphQL** — flexible for clients, but adds schema/resolver complexity and
  caching challenges for a small, well-bounded resource set.
- **RPC-style endpoints (`/createTransaction`)** — quick to write, but less
  consistent for filtering, pagination, and HTTP semantics.
- **Unversioned API** — simpler initially, but risky once a mobile client is
  installed and cannot be force-updated.
- **Header-based versioning** — works, but is less visible and harder to test
  and document than a path prefix.
