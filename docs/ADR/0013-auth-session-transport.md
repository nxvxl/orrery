# ADR-0013: Opaque hashed session tokens with a web cookie and mobile body flow

- **Status:** Accepted
- **Date:** 2026-12-28
- **Deciders:** Orrery engineering
- **Related:** [ADR-0010](0010-username-password-authentication.md), [ADR-0012](0012-golang-migrate-embedded-migrations.md), [SRS](../SRS.md), [DATABASE.md](../DATABASE.md)

## Context

SRS-AUTH-003/004 require short-lived access credentials (≤ 15 minutes), rotating
refresh sessions (≤ 30 days), reuse detection that revokes the token family,
immediate revocation on password change, hashed token storage, and browser
credentials that avoid `localStorage`. The React PWA is the first client; a
React Native client will reuse the same API later. The auth transport was the
last open decision blocking M1 implementation.

## Decision

### Tokens

- **Both access and refresh tokens are opaque random values** (32 bytes from
  `crypto/rand`, base64url encoded, 256 bits of entropy). No JWT signing key is
  introduced.
- Only **SHA-256 hashes** are stored:
  - the current access token hash lives on `auth_sessions.access_token_hash`
    with `access_expires_at` (added by migration `000004`);
  - rotating refresh token hashes live in `auth_refresh_tokens.token_hash`.
- `auth_sessions.expires_at` is the absolute 30-day session lifetime. Refresh
  rotation keeps the same session and absolute expiry; it never extends it.
- Every authenticated request hashes the bearer token and resolves it against
  an unrevoked, unexpired session and access credential. Revoking a session or
  rotating the access token invalidates the previous access token immediately.
- Refresh rotation marks the old token used and links `replaced_by_token_id`.
  Presenting an already-used token revokes the session family
  (`reuse_detected`) and returns `401 unauthenticated`.
- Password change revokes all sessions (`password_change`); logout revokes the
  current session (`logout`).

### Web clients (default)

- Access tokens are returned in JSON and kept **in memory only**.
- The refresh token is delivered only as an `HttpOnly`, `SameSite=Lax` cookie
  named `orrery_refresh`, scoped to `Path=/api/v1/auth`; `Secure` is set
  whenever `APP_ENV` is not `development` (production/staging). The cookie is
  never returned in the JSON body for web requests.
- Cookie-bearing `POST /api/v1/auth/refresh` and `/logout` calls require a
  matching `Origin` (or `Referer`) from the configured allowed origins or the
  request host. Missing or mismatched origins return `403 csrf_failed`.
  Login/register are not cookie-authenticated and need no CSRF check.
- The SPA is expected to call refresh on startup and keep the access token in
  memory; it must not write tokens to `localStorage` or `sessionStorage`.

### Mobile / non-browser clients

- A client sends `X-Client-Type: mobile` on register, login, refresh, and
  logout. In that mode the refresh token is returned in the JSON body
  (`refresh_token`) and no cookie is set; refresh/logout accept
  `{"refresh_token": "..."}` in the body and do not require an Origin header
  because no ambient cookie credential is involved.
- The access token remains a `Bearer` token. Mobile clients must store the
  refresh token in OS-protected secure storage.

### Endpoints

| Method and path | Auth | Behavior |
| --- | --- | --- |
| `POST /api/v1/auth/register` | public | Create user + default Personal space + seeded categories + session; `201` |
| `POST /api/v1/auth/login` | public | Verify credentials and create a session; `200` |
| `POST /api/v1/auth/refresh` | refresh cookie or body token | Rotate refresh/access tokens; `200` (or `401 unauthenticated`) |
| `POST /api/v1/auth/logout` | refresh cookie/body token, or bearer fallback | Revoke session and clear cookie; `204` idempotently |
| `GET /api/v1/me` | bearer | Current profile |
| `PATCH /api/v1/me` | bearer | Update display name |
| `POST /api/v1/me/password` | bearer | Verify current password, set new password, revoke all sessions; `204` |

Success session responses contain `user`, `access_token`, `token_type`
(`Bearer`), `expires_in` (seconds), `refresh_expires_in` (remaining session
seconds), and `refresh_token` only for mobile-mode requests. All API responses
are sent with `Cache-Control: no-store`.

### Passwords and rate limiting

- Passwords use Argon2id with a 16-byte random salt, 32-byte key, 19 MiB memory,
  2 iterations, and parallelism 1; hashes use PHC encoding and are verified in
  constant time. Unknown/invalid usernames still spend dummy Argon2id work.
- In-memory sliding-window rate limits protect the MVP process: 10 failed
  sign-ins per normalized username+IP per 15 minutes, 20 registration attempts
  per IP per hour, and 5 failed password-change attempts per user+IP per
  15 minutes. Blocked requests return `429 rate_limited` with `Retry-After`.
- Client IP is taken from the connection `RemoteAddr`; trusted-proxy header
  handling is a deployment follow-up.

### Error envelope additions

- `422 validation_error` includes field-level `details` entries.
- JSON decode failures return `400 invalid_json`, wrong `Content-Type` returns
  `415 unsupported_media_type`, and bodies over 1 MiB return
  `413 payload_too_large`.
- Auth failures use `401 invalid_credentials` (generic for sign-in; for password
  change the message says the current password is incorrect),
  `409 username_unavailable`, `401 unauthenticated` (with
  `WWW-Authenticate: Bearer` on protected routes), `403 csrf_failed`, and
  `429 rate_limited`.

## Consequences

### Positive

- Tokens are revocable immediately; logout, password change, and refresh reuse
  take effect on the very next request.
- No JWT signing-key management or clock-skew handling.
- Raw tokens never touch persistent storage, logs, or (for web) JSON responses
  after login/register.
- Same API supports web cookie flow and future mobile body flow.

### Negative / trade-offs

- Every authenticated request performs a database lookup by access-token hash;
  acceptable for the MVP and index-backed.
- Rate limiting is per process and resets on restart; horizontal scaling
  requires a shared limiter (for example PostgreSQL or Redis).
- `RemoteAddr`-based limiting can over-block behind an unconfigured reverse
  proxy until trusted-proxy handling is added.
- The mobile body flow is defined and implemented server-side but has no client
  yet; the `X-Client-Type` contract must be kept in sync with the future app.

### Follow-up

- Add a shared/persistent rate limiter and trusted-proxy IP extraction before
  running multiple API instances.
- Add auth integration tests to CI against a disposable PostgreSQL service.
- Wire the React PWA auth screens to these endpoints (currently the frontend is
  still the synthetic mockup).
- Add cookie/security header verification (HSTS, CSP) in deployment config.
- Revisit passkeys or email recovery in later releases (ADR-0010).

## Alternatives considered

- **JWT access tokens** — stateless, but revocation needs a session check
  anyway, adds signing-key management, and conflicts with the SRS wording that
  session tokens are stored hashed.
- **Server-side sessions with only an opaque cookie** — simple for web, but
  weaker fit for the mobile bearer flow and CSRF surface on every request.
- **Storing raw access/refresh tokens** — rejected; a database leak would grant
  immediate account access.
- **Returning the refresh token in JSON to web clients too** — rejected; it
  would expose the long-lived credential to JavaScript despite the HttpOnly
  cookie design.
