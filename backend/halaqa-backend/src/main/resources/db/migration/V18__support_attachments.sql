-- A report carries up to five screenshots (§10.4), not one.
CREATE TABLE support_attachments (
    id            VARCHAR(36)  PRIMARY KEY,
    request_id    VARCHAR(36)  NOT NULL REFERENCES support_requests(id) ON DELETE CASCADE,
    name          VARCHAR(255) NOT NULL,
    content_type  VARCHAR(100) NOT NULL,
    size_bytes    BIGINT       NOT NULL,
    storage_path  TEXT         NOT NULL,
    position      INT          NOT NULL
);
CREATE INDEX idx_support_attachments_request ON support_attachments (request_id);

ALTER TABLE support_requests DROP COLUMN attachment_name, DROP COLUMN attachment_path;
