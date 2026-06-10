ALTER TABLE notifications ADD COLUMN archived_at TEXT;

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_archived_created
  ON notifications(recipient, archived_at, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_archived_read_created
  ON notifications(recipient, archived_at, is_read, created_at DESC);

INSERT INTO schema_meta(key, value)
VALUES ('schema_version', '14')
ON CONFLICT(key) DO UPDATE SET value = excluded.value;
