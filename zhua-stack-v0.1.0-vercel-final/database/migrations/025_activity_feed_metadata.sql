ALTER TABLE activities
ADD COLUMN event_type TEXT NOT NULL DEFAULT 'general';

ALTER TABLE activities
ADD COLUMN repo_id TEXT;

ALTER TABLE activities
ADD COLUMN subject_type TEXT NOT NULL DEFAULT '';

ALTER TABLE activities
ADD COLUMN subject_id TEXT NOT NULL DEFAULT '';

ALTER TABLE activities
ADD COLUMN subject_number INTEGER;

ALTER TABLE activities
ADD COLUMN url TEXT NOT NULL DEFAULT '';

UPDATE activities
SET repo_id = (
  SELECT repositories.id
  FROM repositories
  WHERE activities.target = repositories.owner || '/' || repositories.name
     OR activities.target = repositories.name
  ORDER BY repositories.created_at DESC
  LIMIT 1
)
WHERE repo_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_activities_repo_created
  ON activities(repo_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_activities_event_created
  ON activities(event_type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_activities_actor_created
  ON activities(actor, created_at DESC);

INSERT INTO schema_meta(key, value)
VALUES ('schema_version', '25')
ON CONFLICT(key) DO UPDATE SET value = excluded.value;
