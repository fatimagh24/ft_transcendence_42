CREATE TABLE tasks (
    id            VARCHAR(36)  PRIMARY KEY,
    group_id      VARCHAR(36)  NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    title         VARCHAR(80)  NOT NULL,
    assignee_id   VARCHAR(36)  REFERENCES users(id),  -- NULL = "Everyone"
    status        VARCHAR(15)  NOT NULL DEFAULT 'IN_PROGRESS',  -- IN_PROGRESS / DONE
    due_at        TIMESTAMPTZ  NOT NULL,
    created_by    VARCHAR(36)  NOT NULL REFERENCES users(id),
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX idx_tasks_group ON tasks (group_id);
CREATE INDEX idx_tasks_assignee ON tasks (assignee_id);
