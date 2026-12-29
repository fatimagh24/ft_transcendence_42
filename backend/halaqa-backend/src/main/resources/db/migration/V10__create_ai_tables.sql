CREATE TABLE assistant_messages (
    id          VARCHAR(36)  PRIMARY KEY,
    user_id     VARCHAR(36)  NOT NULL REFERENCES users(id)  ON DELETE CASCADE,
    group_id    VARCHAR(36)  NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    role        VARCHAR(10)  NOT NULL,   -- user / assistant
    content     TEXT         NOT NULL,
    sources     JSONB        DEFAULT '[]',  -- [{id, name}] of files cited
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- (user_id, group_id) identifies "the thread" — no separate thread table needed
CREATE INDEX idx_assistant_messages_thread ON assistant_messages (user_id, group_id, created_at);

CREATE TABLE ai_usage (
    user_id         VARCHAR(36)  NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    day             DATE         NOT NULL,
    tokens_used     BIGINT       NOT NULL DEFAULT 0,
    requests_count  INT          NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, day)
);
