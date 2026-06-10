CREATE TABLE IF NOT EXISTS pull_request_issue_links (
  pull_request_id TEXT NOT NULL,
  issue_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (pull_request_id, issue_id),
  FOREIGN KEY (pull_request_id) REFERENCES pull_requests(id) ON DELETE CASCADE,
  FOREIGN KEY (issue_id) REFERENCES issues(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_pull_request_issue_links_issue
  ON pull_request_issue_links(issue_id);

CREATE TABLE IF NOT EXISTS pull_request_reviews (
  id TEXT PRIMARY KEY,
  pull_request_id TEXT NOT NULL,
  author TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('approved', 'changes_requested', 'commented')),
  body TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  FOREIGN KEY (pull_request_id) REFERENCES pull_requests(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_pull_request_reviews_pr
  ON pull_request_reviews(pull_request_id, created_at);

CREATE TABLE IF NOT EXISTS pull_request_line_comments (
  id TEXT PRIMARY KEY,
  pull_request_id TEXT NOT NULL,
  author TEXT NOT NULL,
  file_path TEXT NOT NULL,
  old_line INTEGER,
  new_line INTEGER,
  side TEXT NOT NULL DEFAULT 'right' CHECK (side IN ('left', 'right')),
  body TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (pull_request_id) REFERENCES pull_requests(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_pull_request_line_comments_pr
  ON pull_request_line_comments(pull_request_id, created_at);

ALTER TABLE pull_requests ADD COLUMN merge_commit TEXT;

INSERT INTO schema_meta(key, value)
VALUES ('schema_version', '4')
ON CONFLICT(key) DO UPDATE SET value = excluded.value;
