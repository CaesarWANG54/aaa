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

CREATE TABLE IF NOT EXISTS content_moderation (
  id TEXT PRIMARY KEY,
  subject_type TEXT NOT NULL,
  subject_id TEXT NOT NULL,
  field_name TEXT NOT NULL DEFAULT '',
  author TEXT NOT NULL DEFAULT '',
  content_text TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by TEXT NOT NULL DEFAULT '',
  reviewed_at TEXT,
  reject_reason TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS repository_stars (
  repo_id TEXT NOT NULL,
  username TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (repo_id, username),
  FOREIGN KEY (repo_id) REFERENCES repositories(id) ON DELETE CASCADE,
  FOREIGN KEY (username) REFERENCES users(username) ON DELETE CASCADE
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
  owner_type TEXT NOT NULL DEFAULT 'user' CHECK (owner_type IN ('user', 'group')),
  owner_username TEXT NOT NULL DEFAULT '',
  group_id TEXT,
  author TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by TEXT NOT NULL DEFAULT '',
  reviewed_at TEXT,
  reject_reason TEXT NOT NULL DEFAULT '',
  stars INTEGER NOT NULL DEFAULT 0,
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
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by TEXT NOT NULL DEFAULT '',
  reviewed_at TEXT,
  reject_reason TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  FOREIGN KEY (asset_id) REFERENCES marketplace_assets(id) ON DELETE CASCADE,
  FOREIGN KEY (author) REFERENCES users(username) ON DELETE SET DEFAULT
);

CREATE TABLE IF NOT EXISTS marketplace_asset_favorites (
  asset_id TEXT NOT NULL,
  username TEXT NOT NULL,
  created_at TEXT NOT NULL,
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

UPDATE repositories
SET stars = (
  SELECT COUNT(*)
  FROM repository_stars
  WHERE repository_stars.repo_id = repositories.id
);

CREATE INDEX IF NOT EXISTS idx_captcha_expires
  ON captcha_challenges(expires_at, used_at);
CREATE INDEX IF NOT EXISTS idx_sms_phone_created
  ON sms_send_attempts(phone, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sms_ip_created
  ON sms_send_attempts(ip, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_content_moderation_status_created
  ON content_moderation(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_repository_stars_username
  ON repository_stars(username, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_asset_groups_leader
  ON asset_groups(leader, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_asset_group_members_username
  ON asset_group_members(username, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_marketplace_assets_type_status
  ON marketplace_assets(type, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_marketplace_assets_owner
  ON marketplace_assets(owner_type, owner_username, group_id);
CREATE INDEX IF NOT EXISTS idx_marketplace_asset_comments_asset_status
  ON marketplace_asset_comments(asset_id, status, created_at);
CREATE INDEX IF NOT EXISTS idx_marketplace_asset_favorites_username
  ON marketplace_asset_favorites(username, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ssh_keys_username
  ON ssh_keys(username, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_release_records_repo_created
  ON release_records(repo_id, created_at DESC);

INSERT INTO schema_meta(key, value)
VALUES ('schema_version', '26')
ON CONFLICT(key) DO UPDATE SET value = excluded.value;
