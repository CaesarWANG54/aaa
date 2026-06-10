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

CREATE INDEX IF NOT EXISTS idx_legal_documents_type_version
  ON legal_documents(type, version);
CREATE INDEX IF NOT EXISTS idx_user_legal_consents_username
  ON user_legal_consents(username, consented_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_legal_consents_document
  ON user_legal_consents(document_type, document_version);

INSERT INTO schema_meta(key, value)
VALUES ('schema_version', '29')
ON CONFLICT(key) DO UPDATE SET value = excluded.value;
