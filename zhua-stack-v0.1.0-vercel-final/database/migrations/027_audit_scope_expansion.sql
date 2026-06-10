DROP INDEX IF EXISTS idx_audit_logs_actor_created;
DROP INDEX IF EXISTS idx_audit_logs_repo_created;
DROP INDEX IF EXISTS idx_audit_logs_scope_created;
DROP INDEX IF EXISTS idx_audit_logs_created;

ALTER TABLE audit_logs RENAME TO audit_logs_old;

CREATE TABLE audit_logs (
  id TEXT PRIMARY KEY,
  actor TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL,
  scope TEXT NOT NULL DEFAULT 'system' CHECK (scope IN ('account', 'repository', 'git', 'system', 'security', 'moderation', 'marketplace', 'community')),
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

INSERT INTO audit_logs(
  id,
  actor,
  action,
  scope,
  repo_id,
  target_type,
  target_id,
  target_name,
  detail,
  metadata_json,
  ip,
  user_agent,
  created_at
)
SELECT
  id,
  actor,
  action,
  scope,
  repo_id,
  target_type,
  target_id,
  target_name,
  detail,
  metadata_json,
  ip,
  user_agent,
  created_at
FROM audit_logs_old;

DROP TABLE audit_logs_old;

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_created
  ON audit_logs(actor, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_repo_created
  ON audit_logs(repo_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_scope_created
  ON audit_logs(scope, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created
  ON audit_logs(created_at DESC);

UPDATE schema_meta
SET value = '27'
WHERE key = 'schema_version';
