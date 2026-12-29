CREATE TABLE user_settings (
    user_id                     VARCHAR(36)  PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    theme                       VARCHAR(10)  NOT NULL DEFAULT 'system',  -- light/dark/system
    time_format                 VARCHAR(5)   NOT NULL DEFAULT '24h',     -- 12h/24h
    show_email                  BOOLEAN      NOT NULL DEFAULT false,

    group_invites_in_app        BOOLEAN      NOT NULL DEFAULT true,
    group_invites_email         BOOLEAN      NOT NULL DEFAULT true,

    messages_mode               VARCHAR(10)  NOT NULL DEFAULT 'mentions', -- all/mentions/off
    messages_in_app             BOOLEAN      NOT NULL DEFAULT true,
    messages_email              BOOLEAN      NOT NULL DEFAULT true,

    task_assigned_in_app        BOOLEAN      NOT NULL DEFAULT true,
    task_assigned_email         BOOLEAN      NOT NULL DEFAULT true,

    task_due_in_app             BOOLEAN      NOT NULL DEFAULT true,
    task_due_email              BOOLEAN      NOT NULL DEFAULT true,

    pause_until                 TIMESTAMPTZ,
    quiet_hours_enabled         BOOLEAN      NOT NULL DEFAULT false,
    quiet_hours_start           TIME,
    quiet_hours_end             TIME
);
