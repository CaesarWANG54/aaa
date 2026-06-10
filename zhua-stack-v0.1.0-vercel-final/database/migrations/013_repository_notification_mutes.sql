CREATE TABLE IF NOT EXISTS repository_notification_mutes (
  username TEXT NOT NULL,
  repo_id TEXT NOT NULL,
  muted_at TEXT NOT NULL,
  PRIMARY KEY (username, repo_id),
  FOREIGN KEY (username) REFERENCES users(username) ON DELETE CASCADE,
  FOREIGN KEY (repo_id) REFERENCES repositories(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_repository_notification_mutes_user
  ON repository_notification_mutes(username, muted_at DESC);
CREATE INDEX IF NOT EXISTS idx_repository_notification_mutes_repo
  ON repository_notification_mutes(repo_id);

INSERT INTO schema_meta(key, value)
VALUES ('schema_version', '13')
ON CONFLICT(key) DO UPDATE SET value = excluded.value;
