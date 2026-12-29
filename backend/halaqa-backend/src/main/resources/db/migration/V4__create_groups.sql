CREATE TABLE groups (
    id               VARCHAR(36)  PRIMARY KEY,
    name             VARCHAR(60)  NOT NULL,
    course_code      VARCHAR(12),             -- optional
    category         VARCHAR(40)  NOT NULL,
    type             VARCHAR(30)  NOT NULL,   -- Study Group / Project Team / Exam Prep / Community
    membership_type  VARCHAR(20)  NOT NULL,   -- Open to Join / Request to Join
    max_members      INT          NOT NULL CHECK (max_members BETWEEN 2 AND 50),
    description      VARCHAR(500),            -- optional
    tags             TEXT[]       DEFAULT '{}',
    cover_img_url    TEXT,
    accent           VARCHAR(20)  NOT NULL DEFAULT 'sky',  -- violet/sky/amber/rose — display only
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),
    last_active_at   TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE group_members (
    group_id    VARCHAR(36)  NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    user_id     VARCHAR(36)  NOT NULL REFERENCES users(id)  ON DELETE CASCADE,
    role        VARCHAR(10)  NOT NULL,  -- OWNER / LEADER / MEMBER
    joined_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
    pinned      BOOLEAN      NOT NULL DEFAULT false,
    PRIMARY KEY (group_id, user_id)
);

-- Enforce exactly one OWNER per group
CREATE UNIQUE INDEX uq_one_owner_per_group
    ON group_members (group_id)
    WHERE role = 'OWNER';

CREATE INDEX idx_group_members_user ON group_members (user_id);

CREATE TABLE join_requests (
    id             VARCHAR(36)  PRIMARY KEY,
    group_id       VARCHAR(36)  NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    user_id        VARCHAR(36)  NOT NULL REFERENCES users(id)  ON DELETE CASCADE,
    requested_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
    UNIQUE (group_id, user_id)
);
