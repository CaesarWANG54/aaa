ALTER TABLE sessions ADD COLUMN last_seen_at TEXT;
UPDATE sessions
SET last_seen_at = created_at
WHERE last_seen_at IS NULL OR last_seen_at = '';

ALTER TABLE git_tokens ADD COLUMN scope TEXT NOT NULL DEFAULT 'write';
ALTER TABLE git_tokens ADD COLUMN expires_at TEXT;

CREATE TABLE IF NOT EXISTS repository_collaborators (
  id TEXT PRIMARY KEY,
  repo_id TEXT NOT NULL,
  username TEXT NOT NULL,
  permission TEXT NOT NULL DEFAULT 'read' CHECK (permission IN ('read', 'write')),
  added_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  UNIQUE(repo_id, username),
  FOREIGN KEY (repo_id) REFERENCES repositories(id) ON DELETE CASCADE,
  FOREIGN KEY (username) REFERENCES users(username) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_repository_collaborators_repo
  ON repository_collaborators(repo_id);
CREATE INDEX IF NOT EXISTS idx_repository_collaborators_user
  ON repository_collaborators(username);

INSERT INTO schema_meta(key, value)
VALUES ('schema_version', '5')
ON CONFLICT(key) DO UPDATE SET value = excluded.value;
