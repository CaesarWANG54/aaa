CREATE TABLE IF NOT EXISTS notification_preferences (
  username TEXT NOT NULL,
  category TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  updated_at TEXT NOT NULL,
  PRIMARY KEY (username, category),
  FOREIGN KEY (username) REFERENCES users(username) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_notification_preferences_username
  ON notification_preferences(username);

INSERT INTO schema_meta(key, value)
VALUES ('schema_version', '12')
ON CONFLICT(key) DO UPDATE SET value = excluded.value;
