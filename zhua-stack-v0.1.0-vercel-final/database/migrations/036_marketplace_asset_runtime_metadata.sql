ALTER TABLE marketplace_assets ADD COLUMN install_text TEXT NOT NULL DEFAULT '';
ALTER TABLE marketplace_assets ADD COLUMN run_example TEXT NOT NULL DEFAULT '';
ALTER TABLE marketplace_assets ADD COLUMN compatibility TEXT NOT NULL DEFAULT '';
ALTER TABLE marketplace_assets ADD COLUMN risk_flags_json TEXT NOT NULL DEFAULT '[]';

INSERT INTO schema_meta(key, value)
VALUES ('schema_version', '36')
ON CONFLICT(key) DO UPDATE SET value = excluded.value;
