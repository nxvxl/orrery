# ADR-0009: Use a space as the shared financial container

- **Status:** Accepted
- **Date:** 2026-12-28
- **Deciders:** Orrery product + engineering
- **Related:** [PRD](../PRD.md), [SRS](../SRS.md), [ADR-0005](0005-versioned-rest-json-api.md), [ADR-0006](0006-money-as-integer-minor-units.md)

## Context

The first draft assumed each user had exactly one private workspace. The
product direction is broader:

- A user may track a **personal** set of finances or **share** finances with
  other people (for example, a partner, family, or a small group).
- The same user may need several separate sets of books — a personal space, a
  household space, a side-project space — without mixing their accounts,
  transactions, and assets.
- Sharing must never mean sharing a login. Each person keeps their own user
  account and sees only spaces they own or have been invited to.

We need a clear ownership boundary for every financial record, a permission
model that is simple enough for the MVP, and an API shape that still works for
the future mobile client.

The container is named **space** to fit the Orrery theme: a user's personal
finances and shared finances each have their own space. The `owner`, `editor`,
and `viewer` role model and ownership-transfer rules below are confirmed for the
MVP.

## Decision

- A **space** is the top-level financial container. Every account, category,
  transaction, and asset belongs to exactly one space.
- Each space has its own **name, base currency, timezone, and onboarding
  state**. Different spaces of the same user may use different base
  currencies.
- A **user** can create any number of spaces and can be a member of any
  number of spaces created by others. Registration creates one default
  space named "Personal" with the registering user as owner; onboarding
  configures its currency and timezone.
- **Roles** in the MVP are `owner`, `editor`, and `viewer`:
  - Exactly one `owner` controls space settings, members, invitations,
    ownership transfer, and deletion, and can edit financial data.
  - An `editor` can read and create/edit/delete financial data (accounts,
    categories, transactions, assets) but cannot manage the space or its
    members.
  - A `viewer` has read-only access to all space financial data and reports.
- **Invitations** are sent in-app by exact username to an existing registered
  user and carry an intended role (`editor` or `viewer`). The invited user must
  explicitly accept before gaining any access. Invitations expire after seven
  days and can be revoked by the owner while pending. No email invitation is
  sent in the MVP.
- **Ownership lifecycle:** the owner may transfer ownership to an existing
  editor, who becomes owner while the previous owner becomes an editor.
  Non-owner members may leave at any time. The owner cannot leave without
  transferring ownership first; deleting the space is the alternative.
- **API shape:** financial resources are nested under the space:
  `/api/v1/spaces/{space_id}/accounts`, `/categories`, `/transactions`,
  `/assets`, and `/reports/overview`. Membership is checked on every request;
  non-members receive `404`, and members without sufficient role receive `403`.
- Members can be in multiple spaces; records are never moved between
  spaces in the MVP.

## Consequences

### Positive

- One consistent scoping rule (space membership) for authorization, queries,
  and tests.
- Personal and shared tracking use the same model; a space becomes "shared"
  simply by inviting members.
- A user can keep separate currencies and contexts (for example, personal USD
  and family IDR) cleanly separated.
- Invite-by-username fits username-only authentication and requires no email
  infrastructure.

### Negative / trade-offs

- The MVP now includes multi-tenant collaboration: invitations, roles, member
  management, and their tests.
- Shared data lifecycles are more complex, especially ownership transfer,
  leaving a space, and account deletion when other members are involved.
- `space` is a broad word used elsewhere in UI copy ("spacing", empty space);
  labels such as "Spaces" and "Switch space" must stay unambiguous.
- Scoping every query through memberships adds a join/check that must never be
  skipped.

### Follow-up

- Decide whether an audit trail (who created/edited each record) is required
  beyond storing creator IDs internally.
- Design invitation notifications and optional email/push delivery after the
  MVP.
- Apply the `space` terminology consistently in UI copy, API paths (`/spaces`),
  and database naming when the feature is implemented (current scaffold copy
  still says "workspace" as a placeholder).

## Alternatives considered

- **Single-user workspace (previous draft)** — simpler, but does not support
  shared finances or multiple books per user.
- **Shared login per household** — no accountability or least privilege, poor
  security, and impossible to leave a household cleanly.
- **Organization/team hierarchy with custom roles** — powerful, but too heavy
  for personal finance and a small MVP team.
- **Sharing individual accounts instead of a container** — fine-grained but
  confusing authorization; sharing a whole space is easier to reason about.
- **Separate "personal" and "group" space types** — an unnecessary split:
  any space is personal until members are invited.
