CREATE VIRTUAL TABLE IF NOT EXISTS search_index USING fts5(
  type UNINDEXED,
  repo_id UNINDEXED,
  owner UNINDEXED,
  repo_name UNINDEXED,
  path UNINDEXED,
  title,
  body,
  url UNINDEXED,
  ref UNINDEXED,
  updated_at UNINDEXED,
  tokenize='unicode61'
);

CREATE TABLE IF NOT EXISTS search_index_meta (
  repo_id TEXT PRIMARY KEY,
  repo_updated_at TEXT NOT NULL DEFAULT '',
  indexed_at TEXT NOT NULL,
  document_count INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (repo_id) REFERENCES repositories(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_search_index_meta_updated
  ON search_index_meta(repo_updated_at);

INSERT INTO schema_meta(key, value)
VALUES ('schema_version', '8')
ON CONFLICT(key) DO UPDATE SET value = excluded.value;
