ALTER TABLE marketplace_assets ADD COLUMN rating_average REAL NOT NULL DEFAULT 0;
ALTER TABLE marketplace_assets ADD COLUMN rating_count INTEGER NOT NULL DEFAULT 0;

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

CREATE INDEX IF NOT EXISTS idx_marketplace_asset_ratings_username
  ON marketplace_asset_ratings(username, updated_at DESC);

INSERT INTO schema_meta(key, value)
VALUES ('schema_version', '37')
ON CONFLICT(key) DO UPDATE SET value = excluded.value;
