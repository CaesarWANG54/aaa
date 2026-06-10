CREATE TABLE IF NOT EXISTS repository_topics (
  repo_id TEXT NOT NULL,
  topic TEXT NOT NULL COLLATE NOCASE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (repo_id, topic),
  FOREIGN KEY (repo_id) REFERENCES repositories(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS issue_labels (
  issue_id TEXT NOT NULL,
  repo_id TEXT NOT NULL,
  label TEXT NOT NULL COLLATE NOCASE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (issue_id, label),
  FOREIGN KEY (issue_id) REFERENCES issues(id) ON DELETE CASCADE,
  FOREIGN KEY (repo_id) REFERENCES repositories(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS issue_assignees (
  issue_id TEXT NOT NULL,
  repo_id TEXT NOT NULL,
  username TEXT NOT NULL COLLATE NOCASE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (issue_id, username),
  FOREIGN KEY (issue_id) REFERENCES issues(id) ON DELETE CASCADE,
  FOREIGN KEY (repo_id) REFERENCES repositories(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_repository_topics_topic_repo
  ON repository_topics(topic, repo_id);
CREATE INDEX IF NOT EXISTS idx_issue_labels_repo_label
  ON issue_labels(repo_id, label);
CREATE INDEX IF NOT EXISTS idx_issue_assignees_repo_username
  ON issue_assignees(repo_id, username);

INSERT OR IGNORE INTO repository_topics(repo_id, topic, created_at)
SELECT repositories.id, trim(json_each.value), repositories.created_at
FROM repositories, json_each(CASE WHEN json_valid(repositories.topics_json) THEN repositories.topics_json ELSE '[]' END)
WHERE trim(json_each.value) <> '';

INSERT OR IGNORE INTO issue_labels(issue_id, repo_id, label, created_at)
SELECT issues.id, issues.repo_id, trim(json_each.value), issues.created_at
FROM issues, json_each(CASE WHEN json_valid(issues.labels_json) THEN issues.labels_json ELSE '[]' END)
WHERE trim(json_each.value) <> '';

INSERT OR IGNORE INTO issue_assignees(issue_id, repo_id, username, created_at)
SELECT issues.id, issues.repo_id, trim(json_each.value), issues.created_at
FROM issues, json_each(CASE WHEN json_valid(issues.assignees_json) THEN issues.assignees_json ELSE '[]' END)
WHERE trim(json_each.value) <> '';

INSERT INTO schema_meta(key, value)
VALUES ('schema_version', '23')
ON CONFLICT(key) DO UPDATE SET value = excluded.value;
