ALTER TABLE pull_requests
ADD COLUMN merge_strategy TEXT NOT NULL DEFAULT '';

INSERT INTO schema_meta(key, value)
VALUES ('schema_version', '24')
ON CONFLICT(key) DO UPDATE SET value = excluded.value;
