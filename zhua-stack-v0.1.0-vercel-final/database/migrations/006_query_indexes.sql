CREATE INDEX IF NOT EXISTS idx_sessions_username_last_seen
  ON sessions(username, last_seen_at DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_expires
  ON sessions(expires_at);

CREATE INDEX IF NOT EXISTS idx_git_tokens_username_revoked_created
  ON git_tokens(username, revoked_at, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_repositories_updated
  ON repositories(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_repositories_owner_updated
  ON repositories(owner, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_repositories_visibility_updated
  ON repositories(visibility, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_issues_repo_updated
  ON issues(repo_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_issues_repo_status_updated
  ON issues(repo_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_issues_author_updated
  ON issues(author, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_issues_type_updated
  ON issues(type, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_issue_comments_issue_created
  ON issue_comments(issue_id, created_at);

CREATE INDEX IF NOT EXISTS idx_pull_requests_repo_updated
  ON pull_requests(repo_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_pull_requests_repo_status_updated
  ON pull_requests(repo_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_pull_requests_author_updated
  ON pull_requests(author, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_pull_requests_branches
  ON pull_requests(repo_id, base_branch, head_branch);
CREATE INDEX IF NOT EXISTS idx_pull_request_comments_pr_created
  ON pull_request_comments(pull_request_id, created_at);

CREATE INDEX IF NOT EXISTS idx_commit_activities_repo_branch_pushed
  ON commit_activities(repo_id, branch, pushed_at DESC);
CREATE INDEX IF NOT EXISTS idx_commit_activities_author_pushed
  ON commit_activities(author, pushed_at DESC);

CREATE INDEX IF NOT EXISTS idx_ref_activities_repo_branch_created
  ON ref_activities(repo_id, branch, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ref_activities_repo_type_created
  ON ref_activities(repo_id, change_type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_repository_collaborators_user_permission
  ON repository_collaborators(username, permission);

INSERT INTO schema_meta(key, value)
VALUES ('schema_version', '6')
ON CONFLICT(key) DO UPDATE SET value = excluded.value;
