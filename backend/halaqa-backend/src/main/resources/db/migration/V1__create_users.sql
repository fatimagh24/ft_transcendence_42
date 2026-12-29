CREATE TABLE users (
    id              VARCHAR(36)   PRIMARY KEY,
    name            VARCHAR(100)  NOT NULL,
    email           VARCHAR(254)  NOT NULL UNIQUE,
    password_hash   VARCHAR(255),              -- NULL if Google-only login
    avatar_url      TEXT,
    banner_url      TEXT,
    tagline         VARCHAR(80),
    bio             VARCHAR(500),
    university      VARCHAR(80),
    major           VARCHAR(60),
    year            VARCHAR(30),
    skills          TEXT[]        DEFAULT '{}',
    interests       TEXT[]        DEFAULT '{}',
    goals           TEXT[]        DEFAULT '{}',
    links           JSONB         DEFAULT '[]', -- [{label, url}] e.g. github/portfolio/linkedin
    presence        VARCHAR(20)   NOT NULL DEFAULT 'OFFLINE',
    pending_email   VARCHAR(254),              -- unconfirmed new email, awaiting verification
    created_at      TIMESTAMPTZ   NOT NULL DEFAULT now(),
    deleted_at      TIMESTAMPTZ               -- NULL = active account (soft delete)
);

CREATE INDEX idx_users_deleted_at ON users (deleted_at);
