CREATE TABLE files (
    id             VARCHAR(36)  PRIMARY KEY,
    group_id       VARCHAR(36)  NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    name           VARCHAR(255) NOT NULL,
    size_bytes     BIGINT       NOT NULL,
    content_type   VARCHAR(100) NOT NULL,
    storage_path   TEXT         NOT NULL,   -- where it actually lives (disk/S3), not a public URL
    uploaded_by    VARCHAR(36)  NOT NULL REFERENCES users(id),
    source         VARCHAR(10)  NOT NULL,   -- PANEL (Files tab) / CHAT (sent in a message)
    uploaded_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX idx_files_group ON files (group_id);
