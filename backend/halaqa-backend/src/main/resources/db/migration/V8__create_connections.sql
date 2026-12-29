-- Convention: user_a_id is always the lexicographically smaller id,
-- enforced in application code (not the DB), so (A,B) and (B,A) never both exist.
CREATE TABLE connections (
    user_a_id   VARCHAR(36)  NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    user_b_id   VARCHAR(36)  NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    PRIMARY KEY (user_a_id, user_b_id),
    CHECK (user_a_id < user_b_id)
);

CREATE TABLE connection_requests (
    id             VARCHAR(36)  PRIMARY KEY,
    from_user_id   VARCHAR(36)  NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    to_user_id     VARCHAR(36)  NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
    UNIQUE (from_user_id, to_user_id)
);
