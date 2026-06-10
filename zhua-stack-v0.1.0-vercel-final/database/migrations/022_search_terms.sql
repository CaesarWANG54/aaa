CREATE TABLE IF NOT EXISTS search_terms (
  search_rowid INTEGER NOT NULL,
  repo_id TEXT NOT NULL,
  type TEXT NOT NULL,
  term TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (search_rowid, term),
  FOREIGN KEY (repo_id) REFERENCES repositories(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_search_terms_term_repo
  ON search_terms(term, repo_id, type);
CREATE INDEX IF NOT EXISTS idx_search_terms_repo_type
  ON search_terms(repo_id, type);

UPDATE search_index_meta
SET repo_updated_at = ''
WHERE repo_updated_at <> '';

INSERT INTO schema_meta(key, value)
VALUES ('schema_version', '22')
ON CONFLICT(key) DO UPDATE SET value = excluded.value;
