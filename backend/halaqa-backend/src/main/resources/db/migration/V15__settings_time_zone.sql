-- Quiet hours are wall-clock times in the user's own zone (§4.3).
ALTER TABLE user_settings ADD COLUMN time_zone VARCHAR(64) NOT NULL DEFAULT 'UTC';
