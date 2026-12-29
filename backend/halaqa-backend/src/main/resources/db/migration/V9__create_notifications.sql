CREATE TABLE notifications (
    id            VARCHAR(36)  PRIMARY KEY,
    user_id       VARCHAR(36)  NOT NULL REFERENCES users(id) ON DELETE CASCADE,  -- who receives it
    actor_id      VARCHAR(36)  REFERENCES users(id),      -- who caused it (nullable: system events)
    group_id      VARCHAR(36)  REFERENCES groups(id) ON DELETE CASCADE,
    type          VARCHAR(30)  NOT NULL,  -- MENTION / TASK_ASSIGNED / GROUP_INVITE / ...
    target_type   VARCHAR(20)  NOT NULL,  -- GROUP / WORKSPACE / REQUESTS / PROFILE
    target_id     VARCHAR(36),
    read          BOOLEAN      NOT NULL DEFAULT false,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX idx_notifications_user_unread ON notifications (user_id, read);
