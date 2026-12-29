-- A row held by pause or quiet hours is stored at once and shown when it is released (§10.3).
ALTER TABLE notifications ADD COLUMN held BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX idx_notifications_held ON notifications (user_id) WHERE held;
