-- 000001_create_identity.up.sql
-- Identity and session storage: users, sessions, and rotating refresh tokens.

CREATE FUNCTION set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

CREATE TABLE users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    username text NOT NULL,
    display_name text NOT NULL,
    password_hash text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT users_username_key UNIQUE (username),
    CONSTRAINT users_username_format_check CHECK (username ~ '^[a-z][a-z0-9_]{2,29}$'),
    CONSTRAINT users_display_name_check CHECK (
        char_length(display_name) BETWEEN 1 AND 80
        AND display_name = btrim(display_name)
    ),
    CONSTRAINT users_password_hash_check CHECK (btrim(password_hash) <> '')
);

CREATE TRIGGER users_set_updated_at
BEFORE UPDATE ON users
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

COMMENT ON TABLE users IS 'Registered accounts identified by a unique lowercase username.';
COMMENT ON COLUMN users.password_hash IS 'Argon2id encoded hash; plaintext passwords are never stored.';

CREATE TABLE auth_sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    last_used_at timestamptz,
    expires_at timestamptz NOT NULL,
    revoked_at timestamptz,
    revoked_reason text,

    CONSTRAINT auth_sessions_expiry_check CHECK (expires_at > created_at),
    CONSTRAINT auth_sessions_last_used_check CHECK (last_used_at IS NULL OR last_used_at >= created_at),
    CONSTRAINT auth_sessions_revocation_check CHECK ((revoked_at IS NULL) = (revoked_reason IS NULL)),
    CONSTRAINT auth_sessions_revoked_reason_check CHECK (
        revoked_reason IS NULL
        OR revoked_reason IN ('logout', 'password_change', 'reuse_detected', 'account_deletion')
    )
);

CREATE INDEX auth_sessions_user_id_idx ON auth_sessions (user_id);
CREATE INDEX auth_sessions_expires_at_idx ON auth_sessions (expires_at);

COMMENT ON TABLE auth_sessions IS 'A login session and refresh-token family. Revoking the session invalidates the whole family.';

CREATE TABLE auth_refresh_tokens (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id uuid NOT NULL REFERENCES auth_sessions (id) ON DELETE CASCADE,
    token_hash bytea NOT NULL,
    issued_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    used_at timestamptz,
    replaced_by_token_id uuid REFERENCES auth_refresh_tokens (id) ON DELETE SET NULL,

    CONSTRAINT auth_refresh_tokens_hash_key UNIQUE (token_hash),
    CONSTRAINT auth_refresh_tokens_hash_length_check CHECK (octet_length(token_hash) = 32),
    CONSTRAINT auth_refresh_tokens_expiry_check CHECK (expires_at > issued_at),
    CONSTRAINT auth_refresh_tokens_used_at_check CHECK (used_at IS NULL OR used_at >= issued_at)
);

CREATE INDEX auth_refresh_tokens_session_id_idx ON auth_refresh_tokens (session_id);
CREATE INDEX auth_refresh_tokens_expires_at_idx ON auth_refresh_tokens (expires_at);

COMMENT ON TABLE auth_refresh_tokens IS 'Hashed rotating refresh tokens. Presenting an already-used token is reuse and revokes its session.';
