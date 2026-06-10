CREATE TABLE IF NOT EXISTS discussions (
  id TEXT PRIMARY KEY,
  repo_id TEXT NOT NULL,
  number INTEGER NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '讨论',
  author TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  pinned INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0, 1)),
  locked INTEGER NOT NULL DEFAULT 0 CHECK (locked IN (0, 1)),
  answer_comment_id TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(repo_id, number),
  FOREIGN KEY (repo_id) REFERENCES repositories(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS discussion_comments (
  id TEXT PRIMARY KEY,
  discussion_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  author TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT,
  deleted_at TEXT,
  FOREIGN KEY (discussion_id) REFERENCES discussions(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_discussions_repo_status_updated
  ON discussions(repo_id, status, updated_at);
CREATE INDEX IF NOT EXISTS idx_discussions_author_updated
  ON discussions(author, updated_at);
CREATE INDEX IF NOT EXISTS idx_discussion_comments_discussion_position
  ON discussion_comments(discussion_id, position);

INSERT INTO schema_meta(key, value)
VALUES ('schema_version', '33')
ON CONFLICT(key) DO UPDATE SET value = excluded.value;
