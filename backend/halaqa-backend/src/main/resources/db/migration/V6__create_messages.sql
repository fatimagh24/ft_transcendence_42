CREATE TABLE messages (
    id            VARCHAR(36)  PRIMARY KEY,
    client_id     VARCHAR(36)  NOT NULL,   -- frontend-generated, prevents duplicate sends on retry
    group_id      VARCHAR(36)  NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    author_id     VARCHAR(36)  REFERENCES users(id),  -- NULL = system message
    type          VARCHAR(10)  NOT NULL,   -- text / file / image / system
    content       TEXT,
    mentions      TEXT[]       DEFAULT '{}',  -- array of user IDs (or 'everyone')
    reply_to_id   VARCHAR(36)  REFERENCES messages(id),  -- self-reference
    file_id       VARCHAR(36)  REFERENCES files(id),
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
    UNIQUE (group_id, client_id)  -- dedupe scope: per-group, per-client-generated id
);

CREATE INDEX idx_messages_group_created ON messages (group_id, created_at);
