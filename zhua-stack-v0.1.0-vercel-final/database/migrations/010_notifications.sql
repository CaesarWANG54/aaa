CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  recipient TEXT NOT NULL,
  actor TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL,
  repo_id TEXT,
  subject_type TEXT NOT NULL DEFAULT '',
  subject_id TEXT NOT NULL DEFAULT '',
  subject_number INTEGER,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  metadata_json TEXT NOT NULL DEFAULT '{}',
  dedupe_key TEXT NOT NULL DEFAULT '',
  is_read INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0, 1)),
  created_at TEXT NOT NULL,
  read_at TEXT,
  FOREIGN KEY (recipient) REFERENCES users(username) ON DELETE CASCADE,
  FOREIGN KEY (repo_id) REFERENCES repositories(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_read_created
  ON notifications(recipient, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_recipient_created
  ON notifications(recipient, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_repo_created
  ON notifications(repo_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_subject
  ON notifications(subject_type, subject_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_recipient_dedupe
  ON notifications(recipient, dedupe_key)
  WHERE dedupe_key <> '';

INSERT INTO schema_meta(key, value)
VALUES ('schema_version', '10')
ON CONFLICT(key) DO UPDATE SET value = excluded.value;
