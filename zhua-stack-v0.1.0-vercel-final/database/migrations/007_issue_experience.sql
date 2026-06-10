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

CREATE INDEX IF NOT EXISTS idx_repository_issue_labels_repo
  ON repository_issue_labels(repo_id, name);
CREATE INDEX IF NOT EXISTS idx_repository_issue_templates_repo
  ON repository_issue_templates(repo_id, updated_at DESC);

INSERT OR IGNORE INTO repository_issue_labels(id, repo_id, name, color, description, created_at, updated_at)
SELECT
  'il_' || lower(hex(randomblob(6))),
  repositories.id,
  default_labels.name,
  default_labels.color,
  default_labels.description,
  COALESCE(repositories.created_at, datetime('now')),
  COALESCE(repositories.updated_at, datetime('now'))
FROM repositories
CROSS JOIN (
  SELECT '缺陷' AS name, '#d92d20' AS color, '功能错误、异常行为、回归问题。' AS description
  UNION ALL SELECT '需求', '#2563eb', '新的能力、流程优化或使用场景。'
  UNION ALL SELECT '文档', '#7c3aed', '说明、教程、示例或文案调整。'
  UNION ALL SELECT '讨论', '#64748b', '还需要确认方向的问题。'
  UNION ALL SELECT '安全', '#b42318', '安全风险、权限和隐私问题。'
  UNION ALL SELECT '体验', '#0f766e', '界面、交互和中文化体验。'
) AS default_labels;

INSERT OR IGNORE INTO repository_issue_labels(id, repo_id, name, color, description, created_at, updated_at)
SELECT
  'il_' || lower(hex(randomblob(6))),
  issues.repo_id,
  trim(json_each.value),
  '#64748b',
  '从历史 Issue 中发现的标签。',
  COALESCE(MIN(issues.created_at), datetime('now')),
  COALESCE(MAX(issues.updated_at), datetime('now'))
FROM issues, json_each(issues.labels_json)
WHERE trim(json_each.value) <> ''
GROUP BY issues.repo_id, trim(json_each.value);

INSERT OR IGNORE INTO repository_issue_templates(id, repo_id, title, type, body, labels_json, assignees_json, created_at, updated_at)
SELECT
  'it_' || lower(hex(randomblob(6))),
  repositories.id,
  default_templates.title,
  default_templates.type,
  default_templates.body,
  default_templates.labels_json,
  '[]',
  COALESCE(repositories.created_at, datetime('now')),
  COALESCE(repositories.updated_at, datetime('now'))
FROM repositories
CROSS JOIN (
  SELECT
    '缺陷反馈' AS title,
    '缺陷' AS type,
    '## 发生了什么\n\n\n## 复现步骤\n\n1. \n2. \n\n## 期望结果\n\n\n## 相关截图或日志\n\n' AS body,
    '["缺陷"]' AS labels_json
  UNION ALL SELECT
    '功能需求',
    '需求',
    '## 使用场景\n\n\n## 希望增加什么\n\n\n## 为什么现在需要\n\n',
    '["需求"]'
  UNION ALL SELECT
    '文档建议',
    '文档',
    '## 哪段说明不清楚\n\n\n## 建议怎样改\n\n\n## 相关页面或文件\n\n',
    '["文档"]'
) AS default_templates;

INSERT INTO schema_meta(key, value)
VALUES ('schema_version', '7')
ON CONFLICT(key) DO UPDATE SET value = excluded.value;
