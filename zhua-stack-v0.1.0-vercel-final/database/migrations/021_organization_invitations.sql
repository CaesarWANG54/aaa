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

CREATE INDEX IF NOT EXISTS idx_organization_invitations_org_status
  ON organization_invitations(org_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_organization_invitations_user_status
  ON organization_invitations(username, status, updated_at DESC);

INSERT INTO schema_meta(key, value)
VALUES ('schema_version', '21')
ON CONFLICT(key) DO UPDATE SET value = excluded.value;
