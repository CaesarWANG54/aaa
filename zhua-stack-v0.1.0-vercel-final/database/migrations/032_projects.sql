CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  repo_id TEXT,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('public', 'private')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (owner) REFERENCES users(username) ON DELETE CASCADE,
  FOREIGN KEY (repo_id) REFERENCES repositories(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS project_columns (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  title TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS project_cards (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  column_id TEXT NOT NULL,
  subject_type TEXT NOT NULL DEFAULT 'note' CHECK (subject_type IN ('issue', 'pull', 'note')),
  subject_id TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  url TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (column_id) REFERENCES project_columns(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_projects_owner_updated
  ON projects(owner, updated_at);
CREATE INDEX IF NOT EXISTS idx_projects_repo_updated
  ON projects(repo_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_project_columns_project_position
  ON project_columns(project_id, position);
CREATE INDEX IF NOT EXISTS idx_project_cards_column_position
  ON project_cards(column_id, position);
CREATE INDEX IF NOT EXISTS idx_project_cards_subject
  ON project_cards(subject_type, subject_id);

INSERT INTO schema_meta(key, value)
VALUES ('schema_version', '32')
ON CONFLICT(key) DO UPDATE SET value = excluded.value;
