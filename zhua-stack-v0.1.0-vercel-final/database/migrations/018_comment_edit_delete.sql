ALTER TABLE issue_comments
ADD COLUMN updated_at TEXT;

ALTER TABLE issue_comments
ADD COLUMN deleted_at TEXT;

ALTER TABLE pull_request_comments
ADD COLUMN updated_at TEXT;

ALTER TABLE pull_request_comments
ADD COLUMN deleted_at TEXT;

ALTER TABLE pull_request_line_comments
ADD COLUMN updated_at TEXT;

ALTER TABLE pull_request_line_comments
ADD COLUMN deleted_at TEXT;

UPDATE issue_comments
SET updated_at = created_at
WHERE updated_at IS NULL;

UPDATE pull_request_comments
SET updated_at = created_at
WHERE updated_at IS NULL;

UPDATE pull_request_line_comments
SET updated_at = created_at
WHERE updated_at IS NULL;

INSERT INTO schema_meta(key, value)
VALUES ('schema_version', '18')
ON CONFLICT(key) DO UPDATE SET value = excluded.value;
