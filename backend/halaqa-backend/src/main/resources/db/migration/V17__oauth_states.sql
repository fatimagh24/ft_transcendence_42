-- One row per Google round trip; the callback consumes it (§3.2).
CREATE TABLE oauth_states (
    id          VARCHAR(36)  PRIMARY KEY,
    state_hash  VARCHAR(64)  NOT NULL UNIQUE,
    intent      VARCHAR(10)  NOT NULL,
    user_id     VARCHAR(36)  REFERENCES users(id) ON DELETE CASCADE,
    expires_at  TIMESTAMPTZ  NOT NULL,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- A Google account signs in to one Halaqa account only.
ALTER TABLE linked_accounts ADD CONSTRAINT uq_linked_accounts_subject UNIQUE (provider, provider_user_id);
