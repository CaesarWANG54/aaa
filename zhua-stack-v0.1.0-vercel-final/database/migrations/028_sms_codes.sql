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

CREATE INDEX IF NOT EXISTS idx_sms_codes_phone_purpose_created
  ON sms_codes(phone, purpose, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sms_codes_expires
  ON sms_codes(expires_at, used_at);

UPDATE schema_meta
SET value = '28'
WHERE key = 'schema_version';
