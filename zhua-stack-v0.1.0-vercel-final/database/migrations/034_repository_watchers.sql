CREATE TABLE IF NOT EXISTS repository_watchers (
  repo_id TEXT NOT NULL,
  username TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (repo_id, username),
  FOREIGN KEY (repo_id) REFERENCES repositories(id) ON DELETE CASCADE,
  FOREIGN KEY (username) REFERENCES users(username) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_repository_watchers_username
  ON repository_watchers(username, created_at DESC);

INSERT OR IGNORE INTO repository_watchers(repo_id, username, created_at)
SELECT id, owner, COALESCE(created_at, updated_at)
FROM repositories
WHERE owner IS NOT NULL AND owner <> '';

UPDATE repositories
SET watchers = (
  SELECT COUNT(*)
  FROM repository_watchers
  WHERE repository_watchers.repo_id = repositories.id
);

INSERT INTO schema_meta(key, value)
VALUES ('schema_version', '34')
ON CONFLICT(key) DO UPDATE SET value = excluded.value;
