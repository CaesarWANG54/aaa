CREATE TABLE IF NOT EXISTS repository_collaborator_invitations (
  id TEXT PRIMARY KEY,
  repo_id TEXT NOT NULL,
  username TEXT NOT NULL,
  permission TEXT NOT NULL DEFAULT 'read' CHECK (permission IN ('read', 'write')),
  invited_by TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'canceled')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  responded_at TEXT NOT NULL DEFAULT '',
  UNIQUE(repo_id, username),
  FOREIGN KEY (repo_id) REFERENCES repositories(id) ON DELETE CASCADE,
  FOREIGN KEY (username) REFERENCES users(username) ON DELETE CASCADE,
  FOREIGN KEY (invited_by) REFERENCES users(username) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_repository_collaborator_invitations_repo_status
  ON repository_collaborator_invitations(repo_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_repository_collaborator_invitations_user_status
  ON repository_collaborator_invitations(username, status, updated_at DESC);

INSERT INTO schema_meta(key, value)
VALUES ('schema_version', '16')
ON CONFLICT(key) DO UPDATE SET value = excluded.value;
