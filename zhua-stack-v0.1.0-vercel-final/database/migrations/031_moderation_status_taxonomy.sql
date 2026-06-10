-- zhua:disable-foreign-keys

CREATE TABLE content_moderation_new (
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

INSERT INTO content_moderation_new(
  id, subject_type, subject_id, field_name, author, content_text, status,
  reviewed_by, reviewed_at, reject_reason, created_at, updated_at
)
SELECT
  id, subject_type, subject_id, field_name, author, content_text,
  CASE
    WHEN status IN ('draft', 'pending', 'approved', 'rejected', 'hidden', 'takedown', 'archived') THEN status
    ELSE 'pending'
  END,
  reviewed_by, reviewed_at, reject_reason, created_at, updated_at
FROM content_moderation;

DROP TABLE content_moderation;
ALTER TABLE content_moderation_new RENAME TO content_moderation;

CREATE TABLE marketplace_assets_new (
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
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('draft', 'pending', 'approved', 'rejected', 'hidden', 'takedown', 'archived')),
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

INSERT INTO marketplace_assets_new(
  id, type, title, slug, summary, body, owner_type, owner_username, group_id, author,
  status, reviewed_by, reviewed_at, reject_reason, stars, created_at, updated_at
)
SELECT
  id, type, title, slug, summary, body, owner_type, owner_username, group_id, author,
  CASE
    WHEN status IN ('draft', 'pending', 'approved', 'rejected', 'hidden', 'takedown', 'archived') THEN status
    ELSE 'pending'
  END,
  reviewed_by, reviewed_at, reject_reason, stars, created_at, updated_at
FROM marketplace_assets;

DROP TABLE marketplace_assets;
ALTER TABLE marketplace_assets_new RENAME TO marketplace_assets;

CREATE TABLE marketplace_asset_comments_new (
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

INSERT INTO marketplace_asset_comments_new(
  id, asset_id, author, body, status, reviewed_by, reviewed_at, reject_reason, created_at, updated_at, deleted_at
)
SELECT
  id, asset_id, author, body,
  CASE
    WHEN status IN ('draft', 'pending', 'approved', 'rejected', 'hidden', 'takedown', 'archived') THEN status
    ELSE 'pending'
  END,
  reviewed_by, reviewed_at, reject_reason, created_at, updated_at, deleted_at
FROM marketplace_asset_comments;

DROP TABLE marketplace_asset_comments;
ALTER TABLE marketplace_asset_comments_new RENAME TO marketplace_asset_comments;

CREATE INDEX IF NOT EXISTS idx_content_moderation_status_created
  ON content_moderation(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_marketplace_assets_type_status
  ON marketplace_assets(type, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_marketplace_assets_owner
  ON marketplace_assets(owner_type, owner_username, group_id);
CREATE INDEX IF NOT EXISTS idx_marketplace_asset_comments_asset_status
  ON marketplace_asset_comments(asset_id, status, created_at);

INSERT INTO schema_meta(key, value)
VALUES ('schema_version', '31')
ON CONFLICT(key) DO UPDATE SET value = excluded.value;
