-- 000002_create_spaces.up.sql
-- Spaces (shared financial containers), membership roles, and invitations.

CREATE TABLE spaces (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    base_currency text,
    timezone text,
    onboarding_complete boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT spaces_name_check CHECK (
        char_length(name) BETWEEN 1 AND 80
        AND name = btrim(name)
    ),
    CONSTRAINT spaces_base_currency_format_check CHECK (
        base_currency IS NULL OR base_currency ~ '^[A-Z]{3}$'
    ),
    CONSTRAINT spaces_timezone_format_check CHECK (
        timezone IS NULL OR (char_length(timezone) BETWEEN 1 AND 64 AND timezone = btrim(timezone))
    ),
    CONSTRAINT spaces_onboarding_state_check CHECK (
        (onboarding_complete AND base_currency IS NOT NULL AND timezone IS NOT NULL)
        OR (NOT onboarding_complete AND base_currency IS NULL AND timezone IS NULL)
    )
);

CREATE TRIGGER spaces_set_updated_at
BEFORE UPDATE ON spaces
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

COMMENT ON TABLE spaces IS 'Personal or shared sets of books. Currency and timezone are set together when onboarding completes.';

CREATE TABLE space_members (
    space_id uuid NOT NULL REFERENCES spaces (id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    role text NOT NULL,
    joined_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),

    PRIMARY KEY (space_id, user_id),
    CONSTRAINT space_members_role_check CHECK (role IN ('owner', 'editor', 'viewer'))
);

-- At most one owner per space. Services keep at least one owner by creating the
-- owner membership with the space and transferring ownership in one transaction.
CREATE UNIQUE INDEX space_members_one_owner_idx
    ON space_members (space_id)
    WHERE role = 'owner';

CREATE INDEX space_members_user_id_idx ON space_members (user_id);

CREATE TRIGGER space_members_set_updated_at
BEFORE UPDATE ON space_members
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

COMMENT ON TABLE space_members IS 'Membership and role of a user in a space. The owner is the single member row with role = owner.';

CREATE TABLE space_invitations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    space_id uuid NOT NULL REFERENCES spaces (id) ON DELETE CASCADE,
    invitee_user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    inviter_user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    role text NOT NULL,
    status text NOT NULL DEFAULT 'pending',
    expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
    responded_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT space_invitations_role_check CHECK (role IN ('editor', 'viewer')),
    CONSTRAINT space_invitations_status_check CHECK (
        status IN ('pending', 'accepted', 'declined', 'revoked', 'expired')
    ),
    CONSTRAINT space_invitations_not_self_check CHECK (invitee_user_id <> inviter_user_id),
    CONSTRAINT space_invitations_expiry_check CHECK (expires_at > created_at),
    CONSTRAINT space_invitations_response_state_check CHECK (
        (status = 'pending' AND responded_at IS NULL)
        OR (status <> 'pending' AND responded_at IS NOT NULL)
    )
);

-- One pending invitation per space and invitee. Expired pending rows must be
-- transitioned to 'expired' before a new invitation can be created.
CREATE UNIQUE INDEX space_invitations_one_pending_idx
    ON space_invitations (space_id, invitee_user_id)
    WHERE status = 'pending';

CREATE INDEX space_invitations_invitee_idx
    ON space_invitations (invitee_user_id, status, expires_at);

CREATE INDEX space_invitations_space_idx
    ON space_invitations (space_id, status, created_at);

CREATE TRIGGER space_invitations_set_updated_at
BEFORE UPDATE ON space_invitations
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

COMMENT ON TABLE space_invitations IS 'In-app invitations addressed to an existing username. Pending invitations grant no data access.';
