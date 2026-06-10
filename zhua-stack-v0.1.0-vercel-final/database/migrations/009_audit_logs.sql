CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL,
  scope TEXT NOT NULL DEFAULT 'system' CHECK (scope IN ('account', 'repository', 'git', 'system')),
  repo_id TEXT,
  target_type TEXT NOT NULL DEFAULT '',
  target_id TEXT NOT NULL DEFAULT '',
  target_name TEXT NOT NULL DEFAULT '',
  detail TEXT NOT NULL DEFAULT '',
  metadata_json TEXT NOT NULL DEFAULT '{}',
  ip TEXT NOT NULL DEFAULT '',
  user_agent TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  FOREIGN KEY (repo_id) REFERENCES repositories(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_created
  ON audit_logs(actor, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_repo_created
  ON audit_logs(repo_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_scope_created
  ON audit_logs(scope, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created
  ON audit_logs(created_at DESC);

INSERT INTO schema_meta(key, value)
VALUES ('schema_version', '9')
ON CONFLICT(key) DO UPDATE SET value = excluded.value;
