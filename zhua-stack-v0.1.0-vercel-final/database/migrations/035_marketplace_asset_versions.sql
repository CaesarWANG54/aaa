CREATE TABLE IF NOT EXISTS marketplace_asset_versions (
  id TEXT PRIMARY KEY,
  asset_id TEXT NOT NULL,
  version_number INTEGER NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('draft', 'pending', 'approved', 'rejected', 'hidden', 'takedown', 'archived')),
  submitted_by TEXT NOT NULL DEFAULT '',
  submitted_at TEXT NOT NULL,
  reviewed_by TEXT NOT NULL DEFAULT '',
  reviewed_at TEXT,
  reject_reason TEXT NOT NULL DEFAULT '',
  UNIQUE(asset_id, version_number),
  FOREIGN KEY (asset_id) REFERENCES marketplace_assets(id) ON DELETE CASCADE,
  FOREIGN KEY (submitted_by) REFERENCES users(username) ON DELETE SET DEFAULT
);

CREATE INDEX IF NOT EXISTS idx_marketplace_asset_versions_asset_number
  ON marketplace_asset_versions(asset_id, version_number DESC);
CREATE INDEX IF NOT EXISTS idx_marketplace_asset_versions_submitter
  ON marketplace_asset_versions(submitted_by, submitted_at DESC);

INSERT OR IGNORE INTO marketplace_asset_versions(
  id, asset_id, version_number, title, summary, body, status,
  submitted_by, submitted_at, reviewed_by, reviewed_at, reject_reason
)
SELECT
  'mav_' || id,
  id,
  1,
  title,
  summary,
  body,
  status,
  author,
  created_at,
  reviewed_by,
  reviewed_at,
  reject_reason
FROM marketplace_assets;

INSERT INTO schema_meta(key, value)
VALUES ('schema_version', '35')
ON CONFLICT(key) DO UPDATE SET value = excluded.value;
