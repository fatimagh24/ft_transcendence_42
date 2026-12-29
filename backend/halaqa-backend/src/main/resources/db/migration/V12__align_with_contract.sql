-- Aligns V1..V11 with HALAQA-API-CONTRACT.md v2.1.
-- V1..V11 are never edited; every correction lives here.

-- ---------------------------------------------------------------- users
ALTER TABLE users DROP COLUMN banner_url;
ALTER TABLE users ADD COLUMN token_version INT NOT NULL DEFAULT 0;

-- Stored value is the status the user picked; OFFLINE is computed, never stored.
UPDATE users SET presence = 'ONLINE' WHERE presence NOT IN ('ONLINE', 'IDLE', 'DND', 'INVISIBLE');
ALTER TABLE users ALTER COLUMN presence SET DEFAULT 'ONLINE';
ALTER TABLE users ADD CONSTRAINT ck_users_presence
    CHECK (presence IN ('ONLINE', 'IDLE', 'DND', 'INVISIBLE'));

ALTER TABLE users ALTER COLUMN name TYPE VARCHAR(50);
ALTER TABLE users ADD CONSTRAINT ck_users_name_length CHECK (char_length(name) BETWEEN 2 AND 50);

-- One account per address, whatever the casing.
ALTER TABLE users DROP CONSTRAINT users_email_key;
CREATE UNIQUE INDEX uq_users_email_lower ON users (lower(email));

UPDATE users SET skills = '{}' WHERE skills IS NULL;
UPDATE users SET interests = '{}' WHERE interests IS NULL;
UPDATE users SET goals = '{}' WHERE goals IS NULL;
UPDATE users SET links = '[]' WHERE links IS NULL;
ALTER TABLE users ALTER COLUMN skills SET NOT NULL;
ALTER TABLE users ALTER COLUMN interests SET NOT NULL;
ALTER TABLE users ALTER COLUMN goals SET NOT NULL;
ALTER TABLE users ALTER COLUMN links SET NOT NULL;

-- --------------------------------------------------------- user_settings
ALTER TABLE user_settings DROP COLUMN group_invites_in_app;
ALTER TABLE user_settings DROP COLUMN group_invites_email;

ALTER TABLE user_settings
    ADD COLUMN task_updates_in_app    BOOLEAN     NOT NULL DEFAULT true,
    ADD COLUMN task_updates_email     BOOLEAN     NOT NULL DEFAULT false,
    ADD COLUMN group_activity_in_app  BOOLEAN     NOT NULL DEFAULT true,
    ADD COLUMN group_activity_email   BOOLEAN     NOT NULL DEFAULT false,
    ADD COLUMN join_requests_in_app   BOOLEAN     NOT NULL DEFAULT true,
    ADD COLUMN join_requests_email    BOOLEAN     NOT NULL DEFAULT true,
    ADD COLUMN connections_in_app     BOOLEAN     NOT NULL DEFAULT true,
    ADD COLUMN connections_email      BOOLEAN     NOT NULL DEFAULT true,
    ADD COLUMN pause_duration         VARCHAR(10) NOT NULL DEFAULT '30m',
    ADD COLUMN pause_custom           VARCHAR(5)  NOT NULL DEFAULT '01:00';

ALTER TABLE user_settings ALTER COLUMN theme SET DEFAULT 'light';
ALTER TABLE user_settings ALTER COLUMN time_format SET DEFAULT '12h';

UPDATE user_settings SET quiet_hours_start = '22:00' WHERE quiet_hours_start IS NULL;
UPDATE user_settings SET quiet_hours_end = '07:00' WHERE quiet_hours_end IS NULL;
ALTER TABLE user_settings ALTER COLUMN quiet_hours_start SET DEFAULT '22:00';
ALTER TABLE user_settings ALTER COLUMN quiet_hours_start SET NOT NULL;
ALTER TABLE user_settings ALTER COLUMN quiet_hours_end SET DEFAULT '07:00';
ALTER TABLE user_settings ALTER COLUMN quiet_hours_end SET NOT NULL;

ALTER TABLE user_settings
    ADD CONSTRAINT ck_settings_theme          CHECK (theme IN ('light', 'dark', 'system')),
    ADD CONSTRAINT ck_settings_time_format    CHECK (time_format IN ('12h', '24h')),
    ADD CONSTRAINT ck_settings_messages_mode  CHECK (messages_mode IN ('all', 'mentions', 'off')),
    ADD CONSTRAINT ck_settings_pause_duration CHECK (pause_duration IN ('30m', '1h', '4h', 'tomorrow', 'custom')),
    -- "HH:MM", never above 23:59 (§4.3)
    ADD CONSTRAINT ck_settings_pause_custom   CHECK (pause_custom ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');

-- --------------------------------------------------------- auth tables
-- Google sign-in looks the account up by the provider's own id.
ALTER TABLE linked_accounts ADD CONSTRAINT uq_linked_accounts_provider_user
    UNIQUE (provider, provider_user_id);

ALTER TABLE refresh_tokens
    ADD COLUMN remember_me BOOLEAN     NOT NULL DEFAULT false,
    -- last real sign-in (password, 2FA, Google); copied into every refreshed access token
    ADD COLUMN auth_time   TIMESTAMPTZ NOT NULL DEFAULT now();
CREATE UNIQUE INDEX uq_refresh_tokens_hash ON refresh_tokens (token_hash);

-- Codes and one-time tokens: 6-digit codes, the reset token, the email-change link.
ALTER TABLE verification_codes
    ADD COLUMN user_id    VARCHAR(36) REFERENCES users(id) ON DELETE CASCADE,
    ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE verification_codes ADD CONSTRAINT ck_verification_codes_type
    CHECK (type IN ('VERIFY_EMAIL', 'RESET_PASSWORD', 'RESET_TOKEN', 'CHANGE_EMAIL', 'DELETE_ACCOUNT'));
DROP INDEX idx_verification_codes_email;
CREATE INDEX idx_verification_codes_email_type ON verification_codes (lower(email), type);

-- Sign-up waits here until /verify passes (decision 2).
CREATE TABLE pending_registrations (
    email          VARCHAR(254) PRIMARY KEY,   -- stored lower-cased
    name           VARCHAR(50)  NOT NULL CHECK (char_length(name) BETWEEN 2 AND 50),
    password_hash  VARCHAR(255) NOT NULL,
    expires_at     TIMESTAMPTZ  NOT NULL,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- Password accepted, second factor still owed (§3.2 challengeId).
CREATE TABLE login_challenges (
    id           VARCHAR(36)  PRIMARY KEY,
    user_id      VARCHAR(36)  NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    remember_me  BOOLEAN      NOT NULL DEFAULT false,
    attempts     INT          NOT NULL DEFAULT 0,
    expires_at   TIMESTAMPTZ  NOT NULL,
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX idx_login_challenges_user ON login_challenges (user_id);

-- --------------------------------------------------------------- groups
ALTER TABLE groups RENAME COLUMN course_code TO course;
UPDATE groups SET course = '' WHERE course IS NULL;
ALTER TABLE groups ALTER COLUMN course SET DEFAULT '';
ALTER TABLE groups ALTER COLUMN course SET NOT NULL;

ALTER TABLE groups RENAME COLUMN cover_img_url TO cover;

UPDATE groups SET description = '' WHERE description IS NULL;
ALTER TABLE groups ALTER COLUMN description SET DEFAULT '';
ALTER TABLE groups ALTER COLUMN description SET NOT NULL;

UPDATE groups SET tags = '{}' WHERE tags IS NULL;
ALTER TABLE groups ALTER COLUMN tags SET NOT NULL;

ALTER TABLE groups
    ADD CONSTRAINT ck_groups_name_length CHECK (char_length(name) >= 3),
    ADD CONSTRAINT ck_groups_category CHECK (category IN (
        'Business', 'Computer Science', 'Data Science', 'Design',
        'Information Systems', 'Mathematics', 'Software Engineering', 'Other')),
    ADD CONSTRAINT ck_groups_type CHECK (type IN ('Community', 'Exam Prep', 'Project Team', 'Study Group')),
    ADD CONSTRAINT ck_groups_membership_type CHECK (membership_type IN ('Open to Join', 'Request to Join')),
    ADD CONSTRAINT ck_groups_accent CHECK (accent IN ('violet', 'sky', 'amber', 'rose'));

-- Explore sorts: active (last_active_at) and newest (created_at).
CREATE INDEX idx_groups_last_active ON groups (last_active_at);
CREATE INDEX idx_groups_created ON groups (created_at);

-- Pins are per user and may point at groups the user never joined (§4.1).
ALTER TABLE group_members DROP COLUMN pinned;
ALTER TABLE group_members ADD CONSTRAINT ck_group_members_role
    CHECK (role IN ('OWNER', 'LEADER', 'MEMBER'));

CREATE TABLE user_pins (
    user_id    VARCHAR(36)  NOT NULL REFERENCES users(id)  ON DELETE CASCADE,
    group_id   VARCHAR(36)  NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    position   SMALLINT     NOT NULL CHECK (position BETWEEN 0 AND 1),
    PRIMARY KEY (user_id, group_id),
    UNIQUE (user_id, position)   -- at most 2 pins, one per slot
);

-- Oldest first on the requests panel (§5.4).
CREATE INDEX idx_join_requests_group_requested ON join_requests (group_id, requested_at);

-- ---------------------------------------------------------------- files
ALTER TABLE files
    ADD COLUMN width  INT,   -- images only (§8.1 image)
    ADD COLUMN height INT;
ALTER TABLE files ADD CONSTRAINT ck_files_source CHECK (source IN ('PANEL', 'CHAT'));
DROP INDEX idx_files_group;
CREATE INDEX idx_files_group_source ON files (group_id, source);

-- ------------------------------------------------------------- messages
-- System messages and server-written rows have no client id (§8.1 clientId null).
ALTER TABLE messages ALTER COLUMN client_id DROP NOT NULL;

UPDATE messages SET content = '' WHERE content IS NULL;
ALTER TABLE messages ALTER COLUMN content SET DEFAULT '';
ALTER TABLE messages ALTER COLUMN content SET NOT NULL;

UPDATE messages SET mentions = '{}' WHERE mentions IS NULL;
ALTER TABLE messages ALTER COLUMN mentions SET NOT NULL;

ALTER TABLE messages
    ADD CONSTRAINT ck_messages_type CHECK (type IN ('text', 'file', 'image', 'system')),
    -- only a system line has no author; a deleted user's messages keep theirs
    ADD CONSTRAINT ck_messages_system_author CHECK ((type = 'system') = (author_id IS NULL));

-- "before" cursor: newest-last pages per group, id breaks ties.
DROP INDEX idx_messages_group_created;
CREATE INDEX idx_messages_group_created_id ON messages (group_id, created_at, id);

-- ---------------------------------------------------------------- tasks
ALTER TABLE tasks
    ADD COLUMN due_notified_at TIMESTAMPTZ,   -- TASK_DUE is sent once
    ADD COLUMN updated_at      TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE tasks ADD CONSTRAINT ck_tasks_status CHECK (status IN ('IN_PROGRESS', 'DONE'));
CREATE INDEX idx_tasks_due_pending ON tasks (due_at)
    WHERE status = 'IN_PROGRESS' AND due_notified_at IS NULL;

-- ---------------------------------------------------------- connections
ALTER TABLE connection_requests ADD CONSTRAINT ck_connection_requests_not_self
    CHECK (from_user_id <> to_user_id);
CREATE INDEX idx_connection_requests_to ON connection_requests (to_user_id);
CREATE INDEX idx_connections_user_b ON connections (user_b_id);

-- -------------------------------------------------------- notifications
-- GROUP_DELETED rows must outlive their group.
ALTER TABLE notifications DROP CONSTRAINT notifications_group_id_fkey;
ALTER TABLE notifications ADD CONSTRAINT notifications_group_id_fkey
    FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE SET NULL;

ALTER TABLE notifications
    ADD COLUMN group_name     VARCHAR(60),
    ADD COLUMN title          VARCHAR(300) NOT NULL DEFAULT '',
    ADD COLUMN count          INT,
    -- held by pause or quiet hours until this instant (§10.3)
    ADD COLUMN deliver_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
    ADD COLUMN email_sent_at  TIMESTAMPTZ;
ALTER TABLE notifications ALTER COLUMN title DROP DEFAULT;

ALTER TABLE notifications
    ADD CONSTRAINT ck_notifications_type CHECK (type IN (
        'MESSAGES', 'MENTION', 'TASK_ASSIGNED', 'TASK_DUE', 'TASK_UPDATED', 'MEMBER_JOINED',
        'ROLE_CHANGED', 'GROUP_UPDATED', 'FILE_ADDED', 'MEMBER_REMOVED', 'GROUP_DELETED',
        'JOIN_REQUEST', 'CONNECTION')),
    ADD CONSTRAINT ck_notifications_target_type CHECK (target_type IN ('GROUP', 'WORKSPACE', 'REQUESTS', 'PROFILE')),
    ADD CONSTRAINT ck_notifications_count CHECK ((type = 'MESSAGES') = (count IS NOT NULL));

COMMENT ON COLUMN notifications.type IS 'One of the §10.3 types; there is no GROUP_INVITE';

-- MESSAGES is one row per group per user, bumped in place.
CREATE UNIQUE INDEX uq_notifications_messages_row ON notifications (user_id, group_id)
    WHERE type = 'MESSAGES';
DROP INDEX idx_notifications_user_unread;
CREATE INDEX idx_notifications_user_deliver ON notifications (user_id, deliver_at DESC);

-- -------------------------------------------------------------- support
ALTER TABLE support_requests
    ADD COLUMN ticket_code     VARCHAR(10) NOT NULL UNIQUE CHECK (ticket_code ~ '^HLQ-[A-Z0-9]{6}$'),
    ADD COLUMN attachment_path TEXT;

-- ------------------------------------------------------- AI ingest queue
-- PANEL uploads and deletes are reported to the AI service after commit and retried
-- until it answers (§9). No FKs: the report must survive the group's deletion.
CREATE TABLE ai_ingest_jobs (
    id               VARCHAR(36)  PRIMARY KEY,
    op               VARCHAR(15)  NOT NULL CHECK (op IN ('INGEST', 'DELETE_FILE', 'DELETE_GROUP')),
    group_id         VARCHAR(36)  NOT NULL,
    file_id          VARCHAR(36),
    attempts         INT          NOT NULL DEFAULT 0,
    next_attempt_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    last_error       TEXT,
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX idx_ai_ingest_jobs_next ON ai_ingest_jobs (next_attempt_at);
