CREATE TABLE IF NOT EXISTS issue_subscriptions (
  issue_id TEXT NOT NULL,
  username TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT 'manual',
  created_at TEXT NOT NULL,
  PRIMARY KEY (issue_id, username),
  FOREIGN KEY (issue_id) REFERENCES issues(id) ON DELETE CASCADE,
  FOREIGN KEY (username) REFERENCES users(username) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS pull_request_subscriptions (
  pull_request_id TEXT NOT NULL,
  username TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT 'manual',
  created_at TEXT NOT NULL,
  PRIMARY KEY (pull_request_id, username),
  FOREIGN KEY (pull_request_id) REFERENCES pull_requests(id) ON DELETE CASCADE,
  FOREIGN KEY (username) REFERENCES users(username) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_issue_subscriptions_username_created
  ON issue_subscriptions(username, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pull_request_subscriptions_username_created
  ON pull_request_subscriptions(username, created_at DESC);

INSERT INTO issue_subscriptions(issue_id, username, reason, created_at)
SELECT id, author, 'author', created_at
FROM issues
WHERE author <> ''
ON CONFLICT(issue_id, username) DO NOTHING;

INSERT INTO issue_subscriptions(issue_id, username, reason, created_at)
SELECT issues.id, users.username, 'participant', MIN(issue_comments.created_at)
FROM issue_comments
INNER JOIN issues ON issues.id = issue_comments.issue_id
INNER JOIN users ON lower(users.username) = lower(issue_comments.author)
WHERE issue_comments.author <> ''
GROUP BY issues.id, users.username
ON CONFLICT(issue_id, username) DO NOTHING;

INSERT INTO issue_subscriptions(issue_id, username, reason, created_at)
SELECT issues.id, users.username, 'assignee', issues.created_at
FROM issues
INNER JOIN json_each(issues.assignees_json) AS assignee
INNER JOIN users ON lower(users.username) = lower(assignee.value)
WHERE assignee.value <> ''
ON CONFLICT(issue_id, username) DO NOTHING;

INSERT INTO issue_subscriptions(issue_id, username, reason, created_at)
SELECT issues.id, repositories.owner, 'owner', issues.created_at
FROM issues
INNER JOIN repositories ON repositories.id = issues.repo_id
WHERE repositories.owner <> ''
ON CONFLICT(issue_id, username) DO NOTHING;

INSERT INTO pull_request_subscriptions(pull_request_id, username, reason, created_at)
SELECT id, author, 'author', created_at
FROM pull_requests
WHERE author <> ''
ON CONFLICT(pull_request_id, username) DO NOTHING;

INSERT INTO pull_request_subscriptions(pull_request_id, username, reason, created_at)
SELECT pull_requests.id, users.username, 'participant', MIN(pull_request_comments.created_at)
FROM pull_request_comments
INNER JOIN pull_requests ON pull_requests.id = pull_request_comments.pull_request_id
INNER JOIN users ON lower(users.username) = lower(pull_request_comments.author)
WHERE pull_request_comments.author <> ''
GROUP BY pull_requests.id, users.username
ON CONFLICT(pull_request_id, username) DO NOTHING;

INSERT INTO pull_request_subscriptions(pull_request_id, username, reason, created_at)
SELECT pull_requests.id, users.username, 'reviewer', MIN(pull_request_reviews.created_at)
FROM pull_request_reviews
INNER JOIN pull_requests ON pull_requests.id = pull_request_reviews.pull_request_id
INNER JOIN users ON lower(users.username) = lower(pull_request_reviews.author)
WHERE pull_request_reviews.author <> ''
GROUP BY pull_requests.id, users.username
ON CONFLICT(pull_request_id, username) DO NOTHING;

INSERT INTO pull_request_subscriptions(pull_request_id, username, reason, created_at)
SELECT pull_requests.id, users.username, 'participant', MIN(pull_request_line_comments.created_at)
FROM pull_request_line_comments
INNER JOIN pull_requests ON pull_requests.id = pull_request_line_comments.pull_request_id
INNER JOIN users ON lower(users.username) = lower(pull_request_line_comments.author)
WHERE pull_request_line_comments.author <> ''
GROUP BY pull_requests.id, users.username
ON CONFLICT(pull_request_id, username) DO NOTHING;

INSERT INTO pull_request_subscriptions(pull_request_id, username, reason, created_at)
SELECT pull_requests.id, repositories.owner, 'owner', pull_requests.created_at
FROM pull_requests
INNER JOIN repositories ON repositories.id = pull_requests.repo_id
WHERE repositories.owner <> ''
ON CONFLICT(pull_request_id, username) DO NOTHING;

INSERT INTO schema_meta(key, value)
VALUES ('schema_version', '11')
ON CONFLICT(key) DO UPDATE SET value = excluded.value;
