ALTER TABLE git_tokens
ADD COLUMN repository_ids_json TEXT NOT NULL DEFAULT '[]';

INSERT INTO schema_meta(key, value)
VALUES ('schema_version', '17')
ON CONFLICT(key) DO UPDATE SET value = excluded.value;
