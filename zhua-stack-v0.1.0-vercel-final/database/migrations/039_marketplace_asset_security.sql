ALTER TABLE marketplace_assets ADD COLUMN manifest_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE marketplace_assets ADD COLUMN package_sha256 TEXT NOT NULL DEFAULT '';
ALTER TABLE marketplace_assets ADD COLUMN security_status TEXT NOT NULL DEFAULT 'pending' CHECK (security_status IN ('pending', 'passed', 'review', 'blocked'));
ALTER TABLE marketplace_assets ADD COLUMN security_score INTEGER NOT NULL DEFAULT 0;
ALTER TABLE marketplace_assets ADD COLUMN security_report_json TEXT NOT NULL DEFAULT '{}';

CREATE INDEX IF NOT EXISTS idx_marketplace_assets_security_status
  ON marketplace_assets(security_status, status, updated_at);

INSERT INTO schema_meta(key, value)
VALUES ('schema_version', '39')
ON CONFLICT(key) DO UPDATE SET value = excluded.value;
