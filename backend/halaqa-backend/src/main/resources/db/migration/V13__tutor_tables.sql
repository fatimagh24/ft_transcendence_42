-- The tutor thread (§11.1). Rate limits live in the AI service (§11.3), so ai_usage goes.
DROP TABLE assistant_messages;
DROP TABLE ai_usage;

CREATE TABLE tutor_threads (
    id          VARCHAR(36)  PRIMARY KEY,
    user_id     VARCHAR(36)  NOT NULL REFERENCES users(id)  ON DELETE CASCADE,
    group_id    VARCHAR(36)  NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    UNIQUE (user_id, group_id)
);

CREATE INDEX idx_tutor_threads_group ON tutor_threads (group_id);

CREATE TABLE tutor_messages (
    id          VARCHAR(36)  PRIMARY KEY,
    thread_id   VARCHAR(36)  NOT NULL REFERENCES tutor_threads(id) ON DELETE CASCADE,
    role        VARCHAR(10)  NOT NULL CHECK (role IN ('user', 'assistant')),
    content     TEXT         NOT NULL DEFAULT '',
    sources     JSONB        NOT NULL DEFAULT '[]',   -- [{id, name}] of files cited
    stopped     BOOLEAN      NOT NULL DEFAULT false,  -- the client aborted the stream (§11.1)
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX idx_tutor_messages_thread_created ON tutor_messages (thread_id, created_at);
