PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT '',
  bio TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  joined_at TEXT NOT NULL DEFAULT '',
  avatar TEXT NOT NULL DEFAULT '',
  followers INTEGER NOT NULL DEFAULT 0,
  following INTEGER NOT NULL DEFAULT 0,
  password_hash TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  suspended_reason TEXT NOT NULL DEFAULT '',
  suspended_by TEXT NOT NULL DEFAULT '',
  suspended_at TEXT
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  token TEXT NOT NULL UNIQUE,
  username TEXT NOT NULL,
  user_agent TEXT NOT NULL DEFAULT '',
  ip TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  last_seen_at TEXT,
  expires_at TEXT NOT NULL,
  FOREIGN KEY (username) REFERENCES users(username) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS captcha_challenges (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL DEFAULT 'login',
  question TEXT NOT NULL,
  answer_hash TEXT NOT NULL,
  ip TEXT NOT NULL DEFAULT '',
  username TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT
);

CREATE TABLE IF NOT EXISTS sms_send_attempts (
  id TEXT PRIMARY KEY,
  phone TEXT NOT NULL,
  ip TEXT NOT NULL DEFAULT '',
  purpose TEXT NOT NULL DEFAULT 'login',
  status TEXT NOT NULL DEFAULT 'accepted' CHECK (status IN ('accepted', 'limited', 'blocked')),
  reason TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sms_codes (
  id TEXT PRIMARY KEY,
  phone TEXT NOT NULL,
  purpose TEXT NOT NULL DEFAULT 'login',
  code_hash TEXT NOT NULL,
  ip TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT
);

CREATE TABLE IF NOT EXISTS git_tokens (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  name TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  scope TEXT NOT NULL DEFAULT 'write' CHECK (scope IN ('read', 'write')),
  repository_ids_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  last_used_at TEXT,
  expires_at TEXT,
  revoked_at TEXT,
  FOREIGN KEY (username) REFERENCES users(username) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS repositories (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'private')),
  topics_json TEXT NOT NULL DEFAULT '[]',
  language TEXT NOT NULL DEFAULT '',
  stars INTEGER NOT NULL DEFAULT 0,
  forks INTEGER NOT NULL DEFAULT 0,
  watchers INTEGER NOT NULL DEFAULT 0,
  default_branch TEXT NOT NULL DEFAULT 'main',
  license TEXT NOT NULL DEFAULT '',
  initial_commit TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(owner, name),
  FOREIGN KEY (owner) REFERENCES users(username) ON DELETE CASCADE
);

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

CREATE TABLE IF NOT EXISTS repository_stars (
  repo_id TEXT NOT NULL,
  username TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (repo_id, username),
  FOREIGN KEY (repo_id) REFERENCES repositories(id) ON DELETE CASCADE,
  FOREIGN KEY (username) REFERENCES users(username) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS repository_watchers (
  repo_id TEXT NOT NULL,
  username TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (repo_id, username),
  FOREIGN KEY (repo_id) REFERENCES repositories(id) ON DELETE CASCADE,
  FOREIGN KEY (username) REFERENCES users(username) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS branch_protections (
  repo_id TEXT NOT NULL,
  branch TEXT NOT NULL,
  block_direct_push INTEGER NOT NULL DEFAULT 1 CHECK (block_direct_push IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (repo_id, branch),
  FOREIGN KEY (repo_id) REFERENCES repositories(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS repository_topics (
  repo_id TEXT NOT NULL,
  topic TEXT NOT NULL COLLATE NOCASE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (repo_id, topic),
  FOREIGN KEY (repo_id) REFERENCES repositories(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS issues (
  id TEXT PRIMARY KEY,
  repo_id TEXT NOT NULL,
  number INTEGER NOT NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  type TEXT NOT NULL DEFAULT '',
  author TEXT NOT NULL DEFAULT '',
  labels_json TEXT NOT NULL DEFAULT '[]',
  assignees_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(repo_id, number),
  FOREIGN KEY (repo_id) REFERENCES repositories(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS issue_comments (
  id TEXT PRIMARY KEY,
  issue_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  author TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT,
  deleted_at TEXT,
  UNIQUE(issue_id, position),
  FOREIGN KEY (issue_id) REFERENCES issues(id) ON DELETE CASCADE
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

CREATE TABLE IF NOT EXISTS pull_requests (
  id TEXT PRIMARY KEY,
  repo_id TEXT NOT NULL,
  number INTEGER NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  author TEXT NOT NULL DEFAULT '',
  base_branch TEXT NOT NULL,
  head_branch TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed', 'merged')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  merged_at TEXT,
  merged_by TEXT,
  merge_commit TEXT,
  merge_strategy TEXT NOT NULL DEFAULT '',
  UNIQUE(repo_id, number),
  FOREIGN KEY (repo_id) REFERENCES repositories(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS pull_request_comments (
  id TEXT PRIMARY KEY,
  pull_request_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  author TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT,
  deleted_at TEXT,
  UNIQUE(pull_request_id, position),
  FOREIGN KEY (pull_request_id) REFERENCES pull_requests(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS pull_request_issue_links (
  pull_request_id TEXT NOT NULL,
  issue_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (pull_request_id, issue_id),
  FOREIGN KEY (pull_request_id) REFERENCES pull_requests(id) ON DELETE CASCADE,
  FOREIGN KEY (issue_id) REFERENCES issues(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS pull_request_reviews (
  id TEXT PRIMARY KEY,
  pull_request_id TEXT NOT NULL,
  author TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('approved', 'changes_requested', 'commented')),
  body TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  FOREIGN KEY (pull_request_id) REFERENCES pull_requests(id) ON DELETE CASCADE
);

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
  updated_at TEXT,
  deleted_at TEXT,
  FOREIGN KEY (pull_request_id) REFERENCES pull_requests(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS content_moderation (
  id TEXT PRIMARY KEY,
  subject_type TEXT NOT NULL,
  subject_id TEXT NOT NULL,
  field_name TEXT NOT NULL DEFAULT '',
  author TEXT NOT NULL DEFAULT '',
  content_text TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('draft', 'pending', 'approved', 'rejected', 'hidden', 'takedown', 'archived')),
  reviewed_by TEXT NOT NULL DEFAULT '',
  reviewed_at TEXT,
  reject_reason TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS legal_documents (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  version TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  effective_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(type, version)
);

CREATE TABLE IF NOT EXISTS user_legal_consents (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  document_type TEXT NOT NULL,
  document_version TEXT NOT NULL,
  consented_at TEXT NOT NULL,
  ip TEXT NOT NULL DEFAULT '',
  user_agent TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT '',
  UNIQUE(username, document_type, document_version),
  FOREIGN KEY (username) REFERENCES users(username) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS moderation_reports (
  id TEXT PRIMARY KEY,
  reporter TEXT NOT NULL DEFAULT '',
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'rejected', 'confirmed')),
  handled_by TEXT NOT NULL DEFAULT '',
  handled_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS takedowns (
  id TEXT PRIMARY KEY,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'lifted')),
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  lifted_by TEXT NOT NULL DEFAULT '',
  lifted_at TEXT
);

CREATE TABLE IF NOT EXISTS asset_groups (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  leader TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (leader) REFERENCES users(username) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS asset_group_members (
  group_id TEXT NOT NULL,
  username TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('leader', 'member')),
  created_at TEXT NOT NULL,
  PRIMARY KEY (group_id, username),
  FOREIGN KEY (group_id) REFERENCES asset_groups(id) ON DELETE CASCADE,
  FOREIGN KEY (username) REFERENCES users(username) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS marketplace_assets (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('skill', 'agent')),
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  summary TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  install_text TEXT NOT NULL DEFAULT '',
  run_example TEXT NOT NULL DEFAULT '',
  compatibility TEXT NOT NULL DEFAULT '',
  risk_flags_json TEXT NOT NULL DEFAULT '[]',
  manifest_json TEXT NOT NULL DEFAULT '{}',
  package_sha256 TEXT NOT NULL DEFAULT '',
  security_status TEXT NOT NULL DEFAULT 'pending' CHECK (security_status IN ('pending', 'passed', 'review', 'blocked')),
  security_score INTEGER NOT NULL DEFAULT 0,
  security_report_json TEXT NOT NULL DEFAULT '{}',
  owner_type TEXT NOT NULL DEFAULT 'user' CHECK (owner_type IN ('user', 'group')),
  owner_username TEXT NOT NULL DEFAULT '',
  group_id TEXT,
  author TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('draft', 'pending', 'approved', 'rejected', 'hidden', 'takedown', 'archived')),
  reviewed_by TEXT NOT NULL DEFAULT '',
  reviewed_at TEXT,
  reject_reason TEXT NOT NULL DEFAULT '',
  stars INTEGER NOT NULL DEFAULT 0,
  rating_average REAL NOT NULL DEFAULT 0,
  rating_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (owner_username) REFERENCES users(username) ON DELETE SET DEFAULT,
  FOREIGN KEY (group_id) REFERENCES asset_groups(id) ON DELETE SET NULL,
  FOREIGN KEY (author) REFERENCES users(username) ON DELETE SET DEFAULT
);

CREATE TABLE IF NOT EXISTS marketplace_asset_comments (
  id TEXT PRIMARY KEY,
  asset_id TEXT NOT NULL,
  author TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('draft', 'pending', 'approved', 'rejected', 'hidden', 'takedown', 'archived')),
  reviewed_by TEXT NOT NULL DEFAULT '',
  reviewed_at TEXT,
  reject_reason TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  FOREIGN KEY (asset_id) REFERENCES marketplace_assets(id) ON DELETE CASCADE,
  FOREIGN KEY (author) REFERENCES users(username) ON DELETE SET DEFAULT
);

CREATE TABLE IF NOT EXISTS marketplace_asset_versions (
  id TEXT PRIMARY KEY,
  asset_id TEXT NOT NULL,
  version_number INTEGER NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('draft', 'pending', 'approved', 'rejected', 'hidden', 'takedown', 'archived')),
  submitted_by TEXT NOT NULL DEFAULT '',
  submitted_at TEXT NOT NULL,
  reviewed_by TEXT NOT NULL DEFAULT '',
  reviewed_at TEXT,
  reject_reason TEXT NOT NULL DEFAULT '',
  UNIQUE(asset_id, version_number),
  FOREIGN KEY (asset_id) REFERENCES marketplace_assets(id) ON DELETE CASCADE,
  FOREIGN KEY (submitted_by) REFERENCES users(username) ON DELETE SET DEFAULT
);

CREATE TABLE IF NOT EXISTS marketplace_asset_favorites (
  asset_id TEXT NOT NULL,
  username TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (asset_id, username),
  FOREIGN KEY (asset_id) REFERENCES marketplace_assets(id) ON DELETE CASCADE,
  FOREIGN KEY (username) REFERENCES users(username) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS marketplace_asset_ratings (
  asset_id TEXT NOT NULL,
  username TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (asset_id, username),
  FOREIGN KEY (asset_id) REFERENCES marketplace_assets(id) ON DELETE CASCADE,
  FOREIGN KEY (username) REFERENCES users(username) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS ssh_keys (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  name TEXT NOT NULL,
  public_key TEXT NOT NULL,
  fingerprint TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  revoked_at TEXT,
  FOREIGN KEY (username) REFERENCES users(username) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS release_records (
  id TEXT PRIMARY KEY,
  repo_id TEXT NOT NULL,
  tag_name TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  author TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  UNIQUE(repo_id, tag_name),
  FOREIGN KEY (repo_id) REFERENCES repositories(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS activities (
  id TEXT PRIMARY KEY,
  actor TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL DEFAULT '',
  target TEXT NOT NULL DEFAULT '',
  detail TEXT NOT NULL DEFAULT '',
  event_type TEXT NOT NULL DEFAULT 'general',
  repo_id TEXT,
  subject_type TEXT NOT NULL DEFAULT '',
  subject_id TEXT NOT NULL DEFAULT '',
  subject_number INTEGER,
  url TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  FOREIGN KEY (repo_id) REFERENCES repositories(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS commit_activities (
  id TEXT PRIMARY KEY,
  repo_id TEXT NOT NULL,
  actor TEXT NOT NULL DEFAULT '',
  branch TEXT NOT NULL DEFAULT '',
  commit_hash TEXT NOT NULL,
  author TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL DEFAULT '',
  committed_at TEXT NOT NULL DEFAULT '',
  pushed_at TEXT NOT NULL,
  UNIQUE(repo_id, commit_hash),
  FOREIGN KEY (repo_id) REFERENCES repositories(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS ref_activities (
  id TEXT PRIMARY KEY,
  repo_id TEXT NOT NULL,
  actor TEXT NOT NULL DEFAULT '',
  ref_name TEXT NOT NULL DEFAULT '',
  branch TEXT NOT NULL DEFAULT '',
  old_hash TEXT NOT NULL DEFAULT '',
  new_hash TEXT NOT NULL DEFAULT '',
  change_type TEXT NOT NULL DEFAULT 'update' CHECK (change_type IN ('create', 'update', 'force', 'delete')),
  created_at TEXT NOT NULL,
  FOREIGN KEY (repo_id) REFERENCES repositories(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS audit_logs (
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

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  recipient TEXT NOT NULL,
  actor TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL,
  repo_id TEXT,
  subject_type TEXT NOT NULL DEFAULT '',
  subject_id TEXT NOT NULL DEFAULT '',
  subject_number INTEGER,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  metadata_json TEXT NOT NULL DEFAULT '{}',
  dedupe_key TEXT NOT NULL DEFAULT '',
  is_read INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0, 1)),
  created_at TEXT NOT NULL,
  read_at TEXT,
  archived_at TEXT,
  FOREIGN KEY (recipient) REFERENCES users(username) ON DELETE CASCADE,
  FOREIGN KEY (repo_id) REFERENCES repositories(id) ON DELETE SET NULL
);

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

CREATE TABLE IF NOT EXISTS notification_preferences (
  username TEXT NOT NULL,
  category TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  updated_at TEXT NOT NULL,
  PRIMARY KEY (username, category),
  FOREIGN KEY (username) REFERENCES users(username) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS repository_notification_mutes (
  username TEXT NOT NULL,
  repo_id TEXT NOT NULL,
  muted_at TEXT NOT NULL,
  PRIMARY KEY (username, repo_id),
  FOREIGN KEY (username) REFERENCES users(username) ON DELETE CASCADE,
  FOREIGN KEY (repo_id) REFERENCES repositories(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS repository_collaborators (
  id TEXT PRIMARY KEY,
  repo_id TEXT NOT NULL,
  username TEXT NOT NULL,
  permission TEXT NOT NULL DEFAULT 'read' CHECK (permission IN ('read', 'write')),
  added_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  UNIQUE(repo_id, username),
  FOREIGN KEY (repo_id) REFERENCES repositories(id) ON DELETE CASCADE,
  FOREIGN KEY (username) REFERENCES users(username) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS repository_collaborator_invitations (
  id TEXT PRIMARY KEY,
  repo_id TEXT NOT NULL,
  username TEXT NOT NULL,
  permission TEXT NOT NULL DEFAULT 'read' CHECK (permission IN ('read', 'write')),
  invited_by TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'canceled')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  responded_at TEXT NOT NULL DEFAULT '',
  UNIQUE(repo_id, username),
  FOREIGN KEY (repo_id) REFERENCES repositories(id) ON DELETE CASCADE,
  FOREIGN KEY (username) REFERENCES users(username) ON DELETE CASCADE,
  FOREIGN KEY (invited_by) REFERENCES users(username) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS repository_issue_labels (
  id TEXT PRIMARY KEY,
  repo_id TEXT NOT NULL,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#64748b',
  description TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(repo_id, name),
  FOREIGN KEY (repo_id) REFERENCES repositories(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS repository_issue_templates (
  id TEXT PRIMARY KEY,
  repo_id TEXT NOT NULL,
  title TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT '讨论',
  body TEXT NOT NULL DEFAULT '',
  labels_json TEXT NOT NULL DEFAULT '[]',
  assignees_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(repo_id, title),
  FOREIGN KEY (repo_id) REFERENCES repositories(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS repository_webhooks (
  id TEXT PRIMARY KEY,
  repo_id TEXT NOT NULL,
  url TEXT NOT NULL,
  secret TEXT NOT NULL DEFAULT '',
  events_json TEXT NOT NULL DEFAULT '["push"]',
  active INTEGER NOT NULL DEFAULT 1,
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  last_delivery_at TEXT NOT NULL DEFAULT '',
  FOREIGN KEY (repo_id) REFERENCES repositories(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS webhook_deliveries (
  id TEXT PRIMARY KEY,
  webhook_id TEXT NOT NULL,
  repo_id TEXT NOT NULL,
  event TEXT NOT NULL,
  payload_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'success', 'failed')),
  status_code INTEGER,
  response_body TEXT NOT NULL DEFAULT '',
  error TEXT NOT NULL DEFAULT '',
  duration_ms INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  completed_at TEXT NOT NULL DEFAULT '',
  FOREIGN KEY (webhook_id) REFERENCES repository_webhooks(id) ON DELETE CASCADE,
  FOREIGN KEY (repo_id) REFERENCES repositories(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS organizations (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (created_by) REFERENCES users(username) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS organization_members (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  username TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'member')),
  created_at TEXT NOT NULL,
  UNIQUE(org_id, username),
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (username) REFERENCES users(username) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS organization_invitations (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  username TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'member')),
  invited_by TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'canceled')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  responded_at TEXT,
  UNIQUE(org_id, username),
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (username) REFERENCES users(username) ON DELETE CASCADE,
  FOREIGN KEY (invited_by) REFERENCES users(username) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS teams (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(org_id, slug),
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (created_by) REFERENCES users(username) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS team_members (
  team_id TEXT NOT NULL,
  username TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (team_id, username),
  FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
  FOREIGN KEY (username) REFERENCES users(username) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS team_repositories (
  team_id TEXT NOT NULL,
  repo_id TEXT NOT NULL,
  permission TEXT NOT NULL DEFAULT 'read' CHECK (permission IN ('read', 'write')),
  added_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (team_id, repo_id),
  FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
  FOREIGN KEY (repo_id) REFERENCES repositories(id) ON DELETE CASCADE
);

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

CREATE TABLE IF NOT EXISTS search_terms (
  search_rowid INTEGER NOT NULL,
  repo_id TEXT NOT NULL,
  type TEXT NOT NULL,
  term TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (search_rowid, term),
  FOREIGN KEY (repo_id) REFERENCES repositories(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sessions_username ON sessions(username);
CREATE INDEX IF NOT EXISTS idx_sessions_username_last_seen ON sessions(username, last_seen_at DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_captcha_expires
  ON captcha_challenges(expires_at, used_at);
CREATE INDEX IF NOT EXISTS idx_sms_phone_created
  ON sms_send_attempts(phone, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sms_ip_created
  ON sms_send_attempts(ip, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sms_codes_phone_purpose_created
  ON sms_codes(phone, purpose, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sms_codes_expires
  ON sms_codes(expires_at, used_at);
CREATE INDEX IF NOT EXISTS idx_users_status
  ON users(status, username);

CREATE INDEX IF NOT EXISTS idx_git_tokens_username ON git_tokens(username);
CREATE INDEX IF NOT EXISTS idx_git_tokens_username_revoked_created ON git_tokens(username, revoked_at, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_repositories_owner ON repositories(owner);
CREATE INDEX IF NOT EXISTS idx_repositories_updated ON repositories(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_repositories_owner_updated ON repositories(owner, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_repositories_visibility_updated ON repositories(visibility, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_repository_stars_username
  ON repository_stars(username, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_repository_watchers_username
  ON repository_watchers(username, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_branch_protections_repo ON branch_protections(repo_id, branch);

CREATE INDEX IF NOT EXISTS idx_issues_repo_status ON issues(repo_id, status);
CREATE INDEX IF NOT EXISTS idx_issues_repo_updated ON issues(repo_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_issues_repo_status_updated ON issues(repo_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_issues_author_updated ON issues(author, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_issues_type_updated ON issues(type, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_issue_comments_issue ON issue_comments(issue_id, position);
CREATE INDEX IF NOT EXISTS idx_issue_comments_issue_created ON issue_comments(issue_id, created_at);

CREATE INDEX IF NOT EXISTS idx_pull_requests_repo_status ON pull_requests(repo_id, status);
CREATE INDEX IF NOT EXISTS idx_pull_requests_repo_updated ON pull_requests(repo_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_pull_requests_repo_status_updated ON pull_requests(repo_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_pull_requests_author_updated ON pull_requests(author, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_pull_requests_branches ON pull_requests(repo_id, base_branch, head_branch);

CREATE INDEX IF NOT EXISTS idx_pull_request_comments_pr ON pull_request_comments(pull_request_id, position);
CREATE INDEX IF NOT EXISTS idx_pull_request_comments_pr_created ON pull_request_comments(pull_request_id, created_at);
CREATE INDEX IF NOT EXISTS idx_pull_request_issue_links_issue ON pull_request_issue_links(issue_id);
CREATE INDEX IF NOT EXISTS idx_pull_request_reviews_pr ON pull_request_reviews(pull_request_id, created_at);
CREATE INDEX IF NOT EXISTS idx_pull_request_line_comments_pr ON pull_request_line_comments(pull_request_id, created_at);
CREATE INDEX IF NOT EXISTS idx_content_moderation_status_created
  ON content_moderation(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_legal_documents_type_version
  ON legal_documents(type, version);
CREATE INDEX IF NOT EXISTS idx_user_legal_consents_username
  ON user_legal_consents(username, consented_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_legal_consents_document
  ON user_legal_consents(document_type, document_version);
CREATE INDEX IF NOT EXISTS idx_moderation_reports_status_created
  ON moderation_reports(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_moderation_reports_target
  ON moderation_reports(target_type, target_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_takedowns_target_status
  ON takedowns(target_type, target_id, status);
CREATE INDEX IF NOT EXISTS idx_takedowns_status_created
  ON takedowns(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_asset_groups_leader
  ON asset_groups(leader, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_asset_group_members_username
  ON asset_group_members(username, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_marketplace_assets_type_status
  ON marketplace_assets(type, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_marketplace_assets_owner
  ON marketplace_assets(owner_type, owner_username, group_id);
CREATE INDEX IF NOT EXISTS idx_marketplace_assets_security_status
  ON marketplace_assets(security_status, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_marketplace_asset_comments_asset_status
  ON marketplace_asset_comments(asset_id, status, created_at);
CREATE INDEX IF NOT EXISTS idx_marketplace_asset_versions_asset_number
  ON marketplace_asset_versions(asset_id, version_number DESC);
CREATE INDEX IF NOT EXISTS idx_marketplace_asset_versions_submitter
  ON marketplace_asset_versions(submitted_by, submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_marketplace_asset_favorites_username
  ON marketplace_asset_favorites(username, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_marketplace_asset_ratings_username
  ON marketplace_asset_ratings(username, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_ssh_keys_username
  ON ssh_keys(username, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_release_records_repo_created
  ON release_records(repo_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_activities_created_at ON activities(created_at);
CREATE INDEX IF NOT EXISTS idx_activities_repo_created
  ON activities(repo_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activities_event_created
  ON activities(event_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activities_actor_created
  ON activities(actor, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_commit_activities_repo_pushed ON commit_activities(repo_id, pushed_at DESC);
CREATE INDEX IF NOT EXISTS idx_commit_activities_pushed ON commit_activities(pushed_at DESC);
CREATE INDEX IF NOT EXISTS idx_commit_activities_repo_branch_pushed ON commit_activities(repo_id, branch, pushed_at DESC);
CREATE INDEX IF NOT EXISTS idx_commit_activities_author_pushed ON commit_activities(author, pushed_at DESC);

CREATE INDEX IF NOT EXISTS idx_ref_activities_repo_created ON ref_activities(repo_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ref_activities_created ON ref_activities(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ref_activities_repo_branch_created ON ref_activities(repo_id, branch, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ref_activities_repo_type_created ON ref_activities(repo_id, change_type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_created ON audit_logs(actor, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_repo_created ON audit_logs(repo_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_scope_created ON audit_logs(scope, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_read_created
  ON notifications(recipient, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_recipient_created
  ON notifications(recipient, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_recipient_archived_created
  ON notifications(recipient, archived_at, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_recipient_archived_read_created
  ON notifications(recipient, archived_at, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_repo_created
  ON notifications(repo_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_subject
  ON notifications(subject_type, subject_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_recipient_dedupe
  ON notifications(recipient, dedupe_key)
  WHERE dedupe_key <> '';

CREATE INDEX IF NOT EXISTS idx_issue_subscriptions_username_created
  ON issue_subscriptions(username, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pull_request_subscriptions_username_created
  ON pull_request_subscriptions(username, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notification_preferences_username
  ON notification_preferences(username);
CREATE INDEX IF NOT EXISTS idx_repository_notification_mutes_user
  ON repository_notification_mutes(username, muted_at DESC);
CREATE INDEX IF NOT EXISTS idx_repository_notification_mutes_repo
  ON repository_notification_mutes(repo_id);

CREATE INDEX IF NOT EXISTS idx_repository_collaborators_repo ON repository_collaborators(repo_id);
CREATE INDEX IF NOT EXISTS idx_repository_collaborators_user ON repository_collaborators(username);
CREATE INDEX IF NOT EXISTS idx_repository_collaborators_user_permission ON repository_collaborators(username, permission);
CREATE INDEX IF NOT EXISTS idx_repository_collaborator_invitations_repo_status
  ON repository_collaborator_invitations(repo_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_repository_collaborator_invitations_user_status
  ON repository_collaborator_invitations(username, status, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_repository_issue_labels_repo
  ON repository_issue_labels(repo_id, name);
CREATE INDEX IF NOT EXISTS idx_repository_issue_templates_repo
  ON repository_issue_templates(repo_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_repository_topics_topic_repo
  ON repository_topics(topic, repo_id);

CREATE INDEX IF NOT EXISTS idx_repository_webhooks_repo_active
  ON repository_webhooks(repo_id, active, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_webhook_created
  ON webhook_deliveries(webhook_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_repo_created
  ON webhook_deliveries(repo_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_organizations_slug
  ON organizations(slug);
CREATE INDEX IF NOT EXISTS idx_organization_members_user_role
  ON organization_members(username, role);
CREATE INDEX IF NOT EXISTS idx_organization_members_org_role
  ON organization_members(org_id, role);
CREATE INDEX IF NOT EXISTS idx_organization_invitations_org_status
  ON organization_invitations(org_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_organization_invitations_user_status
  ON organization_invitations(username, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_teams_org_slug
  ON teams(org_id, slug);
CREATE INDEX IF NOT EXISTS idx_team_members_user
  ON team_members(username);
CREATE INDEX IF NOT EXISTS idx_team_repositories_repo_permission
  ON team_repositories(repo_id, permission);
CREATE INDEX IF NOT EXISTS idx_team_repositories_team
  ON team_repositories(team_id);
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
CREATE INDEX IF NOT EXISTS idx_discussions_repo_status_updated
  ON discussions(repo_id, status, updated_at);
CREATE INDEX IF NOT EXISTS idx_discussions_author_updated
  ON discussions(author, updated_at);
CREATE INDEX IF NOT EXISTS idx_discussion_comments_discussion_position
  ON discussion_comments(discussion_id, position);
CREATE INDEX IF NOT EXISTS idx_issue_labels_repo_label
  ON issue_labels(repo_id, label);
CREATE INDEX IF NOT EXISTS idx_issue_assignees_repo_username
  ON issue_assignees(repo_id, username);

CREATE INDEX IF NOT EXISTS idx_search_index_meta_updated
  ON search_index_meta(repo_updated_at);
CREATE INDEX IF NOT EXISTS idx_search_terms_term_repo
  ON search_terms(term, repo_id, type);
CREATE INDEX IF NOT EXISTS idx_search_terms_repo_type
  ON search_terms(repo_id, type);

INSERT INTO schema_meta(key, value)
VALUES ('schema_version', '39')
ON CONFLICT(key) DO UPDATE SET value = excluded.value;
