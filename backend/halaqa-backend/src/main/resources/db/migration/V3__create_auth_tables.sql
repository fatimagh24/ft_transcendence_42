CREATE TABLE linked_accounts (
    id                VARCHAR(36)  PRIMARY KEY,
    user_id           VARCHAR(36)  NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider          VARCHAR(30)  NOT NULL,  -- 'google', etc.
    provider_user_id  VARCHAR(255) NOT NULL,
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT now(),
    UNIQUE (user_id, provider)
);

CREATE TABLE refresh_tokens (
    id           VARCHAR(36)  PRIMARY KEY,
    user_id      VARCHAR(36)  NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash   VARCHAR(255) NOT NULL,
    expires_at   TIMESTAMPTZ  NOT NULL,
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
    revoked_at   TIMESTAMPTZ            -- NULL = still active
);

CREATE INDEX idx_refresh_tokens_user ON refresh_tokens (user_id);

CREATE TABLE verification_codes (
    id          VARCHAR(36)  PRIMARY KEY,
    email       VARCHAR(254) NOT NULL,          -- no FK: may precede account creation
    type        VARCHAR(30)  NOT NULL,          -- VERIFY_EMAIL / RESET_PASSWORD / DELETE_ACCOUNT
    code_hash   VARCHAR(255) NOT NULL,
    expires_at  TIMESTAMPTZ  NOT NULL,
    used_at     TIMESTAMPTZ,
    attempts    INT          NOT NULL DEFAULT 0
);

CREATE INDEX idx_verification_codes_email ON verification_codes (email);

CREATE TABLE two_factor (
    user_id     VARCHAR(36)  PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    secret      VARCHAR(255) NOT NULL,   -- encrypted at rest
    enabled     BOOLEAN      NOT NULL DEFAULT false,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE recovery_codes (
    id         VARCHAR(36)  PRIMARY KEY,
    user_id    VARCHAR(36)  NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    code_hash  VARCHAR(255) NOT NULL,
    used_at    TIMESTAMPTZ            -- NULL = still usable (single-use)
);

CREATE INDEX idx_recovery_codes_user ON recovery_codes (user_id);
