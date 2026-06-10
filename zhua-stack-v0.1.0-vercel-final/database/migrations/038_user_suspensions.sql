ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended'));
ALTER TABLE users ADD COLUMN suspended_reason TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN suspended_by TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN suspended_at TEXT;

CREATE INDEX IF NOT EXISTS idx_users_status
  ON users(status, username);

INSERT INTO schema_meta(key, value)
VALUES ('schema_version', '38')
ON CONFLICT(key) DO UPDATE SET value = excluded.value;
