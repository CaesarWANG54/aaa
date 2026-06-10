CREATE TABLE IF NOT EXISTS branch_protections (
  repo_id TEXT NOT NULL,
  branch TEXT NOT NULL,
  block_direct_push INTEGER NOT NULL DEFAULT 1 CHECK (block_direct_push IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (repo_id, branch),
  FOREIGN KEY (repo_id) REFERENCES repositories(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_branch_protections_repo
  ON branch_protections(repo_id, branch);

INSERT INTO schema_meta(key, value)
VALUES ('schema_version', '15')
ON CONFLICT(key) DO UPDATE SET value = excluded.value;
