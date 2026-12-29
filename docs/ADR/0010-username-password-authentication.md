# ADR-0010: Username and password authentication for the MVP

- **Status:** Accepted
- **Date:** 2026-12-28
- **Deciders:** Orrery product + engineering
- **Related:** [PRD](../PRD.md), [SRS](../SRS.md), [ADR-0009](0009-space-as-shared-financial-container.md), [ADR-0013](0013-auth-session-transport.md)

## Context

Orrery needs low-friction authentication that works for a multi-user app with
shared spaces. The initial draft assumed email/password with email
verification and emailed password-reset links. That adds a transactional email
provider, deliverability concerns, and verification friction before the core
finance features are validated.

The product direction is to register and sign in with a **username and
password**, and to invite collaborators by username. Invitations and sharing
are handled inside the app.

## Decision

- Users register and sign in with a **username and password**. No email address
  is required or stored in the MVP.
- Usernames are 3–30 characters, begin with a lowercase ASCII letter, and
  contain only lowercase ASCII letters, digits, and underscores
  (`^[a-z][a-z0-9_]{2,29}$`). Input is trimmed and lowercased before validation
  and lookup; uniqueness is enforced case-insensitively. Usernames are
  immutable in the MVP.
- An optional display name (defaulting to the username) is shown in member and
  invitation lists. It is not a login identifier.
- Passwords are 12–128 characters with no forced composition rules and are
  hashed with Argon2id (SRS-AUTH-006).
- Registration creates the user and a default personal space and signs the
  user in. No email verification step exists.
- Sign-in failures return a generic `invalid_credentials` error. Failed sign-in
  attempts are rate-limited per username and IP.
- An authenticated user can change their password by supplying the current
  password; all sessions are revoked and the user signs in again.
- **Self-service forgotten-password recovery is deferred.** It is not part of
  the MVP or the public-launch gate. When it is added later, a separate ADR will
  choose between recovery codes generated at registration and optional email;
  until then, a forgotten password means losing access to the account. The
  product is initially intended for personal use, so this limitation is
  accepted for now.
- Session transport details are recorded in ADR-0013: opaque hashed access and
  refresh tokens, `HttpOnly` cookie delivery for web, JSON body tokens for
  `X-Client-Type: mobile`, Origin/Referer CSRF checks for cookie-bearing
  refresh/logout, and `X-Client-Type: mobile` token delivery.

## Consequences

### Positive

- No transactional email provider, deliverability setup, or verification flow
  is needed to launch the MVP.
- Invitations can target an existing username directly, with acceptance inside
  the app.
- Users are not asked for personal contact information to try the product.
- The auth surface is small and easy to reason about.

### Negative / trade-offs

- **No self-service password recovery** until a recovery mechanism is added.
  Losing a password means losing access to the account; this is accepted for
  now but becomes a serious gap as the user base grows. Sign-up and settings
  should set expectations and encourage keeping data exported.
- Usernames are discoverable by exact lookup when inviting, and users must
  remember an exact username to be invited.
- No email channel means no email notifications, receipts, or magic links in
  the MVP; adding email later requires a profile change and a new decision.
- Users who want to change their username cannot do so in the MVP.

### Follow-up

- Auth/session transport is recorded in ADR-0013 (opaque hashed tokens, web
  cookie flow, mobile body flow).
- Record a follow-up ADR for password recovery (recovery codes vs. optional
  email) when that enhancement is scheduled, post-MVP.
- Decide whether optional email (for recovery and notifications) is added
  later.
- Document the exact username and password error codes in the OpenAPI contract.

## Alternatives considered

- **Email + password (previous draft)** — better recovery and notification
  path, but requires email infrastructure and verification before validating the
  core product.
- **Passkeys / WebAuthn** — excellent phishing resistance, but device and
  recovery UX complexity is too high for the first beta.
- **OAuth social sign-in** — requires third-party accounts, adds provider
  configuration, and does not fit invite-by-username cleanly.
- **Magic links only** — requires email and is slower for repeated sign-ins on
  shared devices.
