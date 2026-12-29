-- 000004_add_session_access_tokens.up.sql
-- Opaque access credentials live on the session row (hashed). See ADR-0013.

-- Access credentials are introduced before release; any pre-existing dev
-- sessions are invalidated (refresh tokens cascade from auth_sessions).
DELETE FROM auth_sessions;

ALTER TABLE auth_sessions
    ADD COLUMN access_token_hash bytea,
    ADD COLUMN access_expires_at timestamptz;

ALTER TABLE auth_sessions
    ALTER COLUMN access_token_hash SET NOT NULL,
    ALTER COLUMN access_expires_at SET NOT NULL,
    ADD CONSTRAINT auth_sessions_access_token_hash_key UNIQUE (access_token_hash),
    ADD CONSTRAINT auth_sessions_access_token_hash_length_check CHECK (octet_length(access_token_hash) = 32),
    ADD CONSTRAINT auth_sessions_access_expiry_check CHECK (
        access_expires_at > created_at
        AND access_expires_at <= expires_at
    );

CREATE INDEX auth_sessions_access_expires_at_idx ON auth_sessions (access_expires_at);

COMMENT ON COLUMN auth_sessions.access_token_hash IS 'SHA-256 of the current opaque bearer access token; never the raw token.';
COMMENT ON COLUMN auth_sessions.access_expires_at IS 'Expiry of the current access token (at most 15 minutes after issue).';
