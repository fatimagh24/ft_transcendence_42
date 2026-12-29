CREATE TABLE support_requests (
    id                VARCHAR(36)  PRIMARY KEY,
    user_id           VARCHAR(36)  NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    category          VARCHAR(50)  NOT NULL,
    message           VARCHAR(500) NOT NULL,
    attachment_name   VARCHAR(255),
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT now()
);
