-- 000004_add_session_access_tokens.down.sql

DROP INDEX IF EXISTS auth_sessions_access_expires_at_idx;

ALTER TABLE auth_sessions
    DROP CONSTRAINT IF EXISTS auth_sessions_access_expiry_check,
    DROP CONSTRAINT IF EXISTS auth_sessions_access_token_hash_length_check,
    DROP CONSTRAINT IF EXISTS auth_sessions_access_token_hash_key,
    DROP COLUMN IF EXISTS access_expires_at,
    DROP COLUMN IF EXISTS access_token_hash;
