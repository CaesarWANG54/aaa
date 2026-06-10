CREATE TABLE IF NOT EXISTS moderation_reports (
  id TEXT PRIMARY KEY,
  reporter TEXT NOT NULL DEFAULT '',
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'rejected', 'confirmed')),
  handled_by TEXT NOT NULL DEFAULT '',
  handled_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS takedowns (
  id TEXT PRIMARY KEY,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'lifted')),
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  lifted_by TEXT NOT NULL DEFAULT '',
  lifted_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_moderation_reports_status_created
  ON moderation_reports(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_moderation_reports_target
  ON moderation_reports(target_type, target_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_takedowns_target_status
  ON takedowns(target_type, target_id, status);
CREATE INDEX IF NOT EXISTS idx_takedowns_status_created
  ON takedowns(status, created_at DESC);

INSERT INTO schema_meta(key, value)
VALUES ('schema_version', '30')
ON CONFLICT(key) DO UPDATE SET value = excluded.value;
