const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const { DatabaseSync } = require("node:sqlite");
const { DEFAULT_DB_PATH } = require("../db");

const root = path.resolve(__dirname, "..");
const dataDir = process.env.ZHUA_DATA_DIR ? path.resolve(process.env.ZHUA_DATA_DIR) : path.dirname(DEFAULT_DB_PATH);
const gitRoot = process.env.ZHUA_GIT_DIR ? path.resolve(process.env.ZHUA_GIT_DIR) : path.join(dataDir, "git");
const expectedSchemaVersion = "39";

const requiredTables = [
  "schema_meta",
  "users",
  "sessions",
  "captcha_challenges",
  "sms_send_attempts",
  "sms_codes",
  "git_tokens",
  "repositories",
  "projects",
  "project_columns",
  "project_cards",
  "discussions",
  "discussion_comments",
  "repository_stars",
  "repository_watchers",
  "branch_protections",
  "repository_collaborators",
  "repository_collaborator_invitations",
  "repository_issue_labels",
  "repository_issue_templates",
  "repository_topics",
  "repository_webhooks",
  "webhook_deliveries",
  "organizations",
  "organization_members",
  "organization_invitations",
  "teams",
  "team_members",
  "team_repositories",
  "issues",
  "issue_comments",
  "issue_labels",
  "issue_assignees",
  "pull_requests",
  "pull_request_comments",
  "pull_request_issue_links",
  "pull_request_reviews",
  "pull_request_line_comments",
  "activities",
  "commit_activities",
  "ref_activities",
  "audit_logs",
  "notifications",
  "issue_subscriptions",
  "pull_request_subscriptions",
  "notification_preferences",
  "repository_notification_mutes",
  "content_moderation",
  "legal_documents",
  "user_legal_consents",
  "moderation_reports",
  "takedowns",
  "asset_groups",
  "asset_group_members",
  "marketplace_assets",
  "marketplace_asset_comments",
  "marketplace_asset_versions",
  "marketplace_asset_favorites",
  "marketplace_asset_ratings",
  "ssh_keys",
  "release_records",
  "search_index",
  "search_index_meta",
  "search_terms",
];

const requiredIndexes = [
  "idx_sessions_username_last_seen",
  "idx_users_status",
  "idx_captcha_expires",
  "idx_sms_phone_created",
  "idx_sms_ip_created",
  "idx_sms_codes_phone_purpose_created",
  "idx_sms_codes_expires",
  "idx_git_tokens_username_revoked_created",
  "idx_repositories_updated",
  "idx_repositories_visibility_updated",
  "idx_projects_owner_updated",
  "idx_projects_repo_updated",
  "idx_project_columns_project_position",
  "idx_project_cards_column_position",
  "idx_project_cards_subject",
  "idx_discussions_repo_status_updated",
  "idx_discussions_author_updated",
  "idx_discussion_comments_discussion_position",
  "idx_repository_stars_username",
  "idx_repository_watchers_username",
  "idx_branch_protections_repo",
  "idx_issues_repo_status_updated",
  "idx_pull_requests_repo_status_updated",
  "idx_repository_collaborators_user_permission",
  "idx_repository_collaborator_invitations_repo_status",
  "idx_repository_collaborator_invitations_user_status",
  "idx_repository_issue_labels_repo",
  "idx_repository_issue_templates_repo",
  "idx_repository_topics_topic_repo",
  "idx_issue_labels_repo_label",
  "idx_issue_assignees_repo_username",
  "idx_commit_activities_repo_branch_pushed",
  "idx_ref_activities_repo_branch_created",
  "idx_activities_repo_created",
  "idx_activities_event_created",
  "idx_activities_actor_created",
  "idx_audit_logs_actor_created",
  "idx_audit_logs_repo_created",
  "idx_notifications_recipient_read_created",
  "idx_notifications_recipient_created",
  "idx_notifications_recipient_archived_created",
  "idx_notifications_recipient_archived_read_created",
  "idx_notifications_repo_created",
  "idx_notifications_subject",
  "idx_notifications_recipient_dedupe",
  "idx_issue_subscriptions_username_created",
  "idx_pull_request_subscriptions_username_created",
  "idx_notification_preferences_username",
  "idx_repository_notification_mutes_user",
  "idx_repository_notification_mutes_repo",
  "idx_content_moderation_status_created",
  "idx_legal_documents_type_version",
  "idx_user_legal_consents_username",
  "idx_user_legal_consents_document",
  "idx_moderation_reports_status_created",
  "idx_moderation_reports_target",
  "idx_takedowns_target_status",
  "idx_takedowns_status_created",
  "idx_asset_groups_leader",
  "idx_asset_group_members_username",
  "idx_marketplace_assets_type_status",
  "idx_marketplace_assets_owner",
  "idx_marketplace_assets_security_status",
  "idx_marketplace_asset_comments_asset_status",
  "idx_marketplace_asset_versions_asset_number",
  "idx_marketplace_asset_versions_submitter",
  "idx_marketplace_asset_favorites_username",
  "idx_marketplace_asset_ratings_username",
  "idx_ssh_keys_username",
  "idx_release_records_repo_created",
  "idx_repository_webhooks_repo_active",
  "idx_webhook_deliveries_webhook_created",
  "idx_webhook_deliveries_repo_created",
  "idx_organizations_slug",
  "idx_organization_members_user_role",
  "idx_organization_members_org_role",
  "idx_organization_invitations_org_status",
  "idx_organization_invitations_user_status",
  "idx_teams_org_slug",
  "idx_team_members_user",
  "idx_team_repositories_repo_permission",
  "idx_team_repositories_team",
  "idx_search_index_meta_updated",
  "idx_search_terms_term_repo",
  "idx_search_terms_repo_type",
];

const jsonArrayFields = [
  { table: "repositories", column: "topics_json" },
  { table: "issues", column: "labels_json" },
  { table: "issues", column: "assignees_json" },
  { table: "repository_issue_templates", column: "labels_json" },
  { table: "repository_issue_templates", column: "assignees_json" },
  { table: "repository_webhooks", column: "events_json" },
];

function quoteIdentifier(identifier) {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(identifier)) {
    throw new Error(`Unsafe SQLite identifier: ${identifier}`);
  }
  return `"${identifier}"`;
}

function normalize(value) {
  return String(value || "").trim().toLowerCase();
}

function safeSegment(value) {
  return /^[A-Za-z0-9._-]+$/.test(String(value || ""));
}

function record(result, name, ok, detail = {}, level = "failure") {
  const entry = { name, ok, ...detail };
  result.checks.push(entry);
  if (!ok) {
    if (level === "warning") result.warnings.push(entry);
    else result.failures.push(entry);
  }
  return entry;
}

function tableExists(db, table) {
  return Boolean(db.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = ?").get(table));
}

function columnExists(db, table, column) {
  return db.prepare(`PRAGMA table_info(${quoteIdentifier(table)})`).all().some((row) => row.name === column);
}

function countRows(db, table) {
  return db.prepare(`SELECT COUNT(*) AS total FROM ${quoteIdentifier(table)}`).get().total;
}

function parseArray(value) {
  try {
    const parsed = JSON.parse(value || "[]");
    if (!Array.isArray(parsed)) return { ok: false, items: [], reason: "not_array" };
    const invalid = parsed.filter((item) => typeof item !== "string" || !item.trim());
    if (invalid.length) return { ok: false, items: parsed, reason: "non_string_or_empty_item" };
    return { ok: true, items: parsed.map((item) => item.trim()) };
  } catch (error) {
    return { ok: false, items: [], reason: "invalid_json" };
  }
}

function normalizedItems(items) {
  const seen = new Set();
  const output = [];
  for (const item of items || []) {
    const normalized = String(item || "").trim();
    const key = normalized.toLowerCase();
    if (!normalized || seen.has(key)) continue;
    seen.add(key);
    output.push(normalized);
  }
  return output.sort((left, right) => left.localeCompare(right));
}

function sameItems(left, right) {
  if (left.length !== right.length) return false;
  return left.every((item, index) => item === right[index]);
}

function runGit(args) {
  const result = spawnSync("git", args, {
    cwd: root,
    encoding: "utf8",
    windowsHide: true,
  });
  return {
    ok: result.status === 0,
    stdout: String(result.stdout || "").trim(),
    stderr: String(result.stderr || "").trim(),
    status: result.status,
  };
}

function findBareGitRepos() {
  if (!fs.existsSync(gitRoot)) return [];
  const repos = [];
  for (const ownerEntry of fs.readdirSync(gitRoot, { withFileTypes: true })) {
    if (!ownerEntry.isDirectory()) continue;
    const ownerDir = path.join(gitRoot, ownerEntry.name);
    for (const repoEntry of fs.readdirSync(ownerDir, { withFileTypes: true })) {
      if (!repoEntry.isDirectory() || !repoEntry.name.endsWith(".git")) continue;
      const repoPath = path.join(ownerDir, repoEntry.name);
      if (!fs.existsSync(path.join(repoPath, "HEAD"))) continue;
      repos.push({
        owner: ownerEntry.name,
        name: repoEntry.name.slice(0, -".git".length),
        path: repoPath,
      });
    }
  }
  return repos;
}

function checkSqliteBasics(db, result) {
  const quickRows = db.prepare("PRAGMA quick_check").all();
  const quickProblems = quickRows
    .map((row) => Object.values(row)[0])
    .filter((value) => value !== "ok");
  record(result, "sqlite.quick_check", quickProblems.length === 0, {
    result: quickProblems.length ? quickProblems : "ok",
  });

  const foreignKeyRows = db.prepare("PRAGMA foreign_key_check").all();
  record(result, "sqlite.foreign_key_check", foreignKeyRows.length === 0, {
    violations: foreignKeyRows.length,
    samples: foreignKeyRows.slice(0, 10),
  });
}

function checkSchema(db, result) {
  const tableRows = db
    .prepare("SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
    .all();
  const tables = new Set(tableRows.map((row) => row.name));
  const missingTables = requiredTables.filter((table) => !tables.has(table));
  record(result, "schema.required_tables", missingTables.length === 0, {
    required: requiredTables.length,
    missing: missingTables,
  });

  const indexRows = db.prepare("SELECT name FROM sqlite_schema WHERE type = 'index'").all();
  const indexes = new Set(indexRows.map((row) => row.name));
  const missingIndexes = requiredIndexes.filter((index) => !indexes.has(index));
  record(result, "schema.required_indexes", missingIndexes.length === 0, {
    required: requiredIndexes.length,
    missing: missingIndexes,
  });

  const schemaVersion = tableExists(db, "schema_meta")
    ? db.prepare("SELECT value FROM schema_meta WHERE key = ?").get("schema_version")?.value || ""
    : "";
  result.schemaVersion = schemaVersion;
  record(result, "schema.version", schemaVersion === expectedSchemaVersion, {
    expected: expectedSchemaVersion,
    actual: schemaVersion,
  });

  for (const table of requiredTables) {
    if (tables.has(table)) result.counts[table] = countRows(db, table);
  }

  return tables;
}

function checkJsonArrays(db, result, tables) {
  const invalidRows = [];
  for (const field of jsonArrayFields) {
    if (!tables.has(field.table) || !columnExists(db, field.table, field.column)) continue;
    const rows = db
      .prepare(`SELECT id, ${quoteIdentifier(field.column)} AS value FROM ${quoteIdentifier(field.table)}`)
      .all();
    for (const row of rows) {
      const parsed = parseArray(row.value);
      if (!parsed.ok) {
        invalidRows.push({
          table: field.table,
          column: field.column,
          id: row.id,
          reason: parsed.reason,
        });
      }
    }
  }
  record(result, "data.json_array_fields", invalidRows.length === 0, {
    invalidRows: invalidRows.length,
    samples: invalidRows.slice(0, 10),
  });
}

function checkRelationMirrors(db, result, tables) {
  if (tables.has("repositories") && tables.has("repository_topics")) {
    const mismatches = [];
    const repos = db.prepare("SELECT id, topics_json FROM repositories").all();
    for (const repo of repos) {
      const parsed = parseArray(repo.topics_json);
      if (!parsed.ok) continue;
      const expected = normalizedItems(parsed.items);
      const actual = normalizedItems(
        db.prepare("SELECT topic FROM repository_topics WHERE repo_id = ?").all(repo.id).map((row) => row.topic)
      );
      if (!sameItems(expected, actual)) {
        mismatches.push({ id: repo.id, expected, actual });
      }
    }
    record(result, "relations.repository_topics_match_json", mismatches.length === 0, {
      mismatches: mismatches.length,
      samples: mismatches.slice(0, 10),
    });
  }

  if (tables.has("issues") && tables.has("issue_labels")) {
    const mismatches = [];
    const issues = db.prepare("SELECT id, labels_json FROM issues").all();
    for (const issue of issues) {
      const parsed = parseArray(issue.labels_json);
      if (!parsed.ok) continue;
      const expected = normalizedItems(parsed.items);
      const actual = normalizedItems(
        db.prepare("SELECT label FROM issue_labels WHERE issue_id = ?").all(issue.id).map((row) => row.label)
      );
      if (!sameItems(expected, actual)) {
        mismatches.push({ id: issue.id, expected, actual });
      }
    }
    record(result, "relations.issue_labels_match_json", mismatches.length === 0, {
      mismatches: mismatches.length,
      samples: mismatches.slice(0, 10),
    });
  }

  if (tables.has("issues") && tables.has("issue_assignees")) {
    const mismatches = [];
    const issues = db.prepare("SELECT id, assignees_json FROM issues").all();
    for (const issue of issues) {
      const parsed = parseArray(issue.assignees_json);
      if (!parsed.ok) continue;
      const expected = normalizedItems(parsed.items);
      const actual = normalizedItems(
        db.prepare("SELECT username FROM issue_assignees WHERE issue_id = ?").all(issue.id).map((row) => row.username)
      );
      if (!sameItems(expected, actual)) {
        mismatches.push({ id: issue.id, expected, actual });
      }
    }
    record(result, "relations.issue_assignees_match_json", mismatches.length === 0, {
      mismatches: mismatches.length,
      samples: mismatches.slice(0, 10),
    });
  }
}

function checkRepositories(db, result, tables) {
  if (!tables.has("repositories")) return;

  const unsafeRows = db
    .prepare("SELECT id, owner, name FROM repositories")
    .all()
    .filter((repo) => !safeSegment(repo.owner) || !safeSegment(repo.name));
  record(result, "repos.safe_git_path_segments", unsafeRows.length === 0, {
    invalidRows: unsafeRows.length,
    samples: unsafeRows.slice(0, 10),
  });

  const duplicateRows = db
    .prepare(
      `SELECT lower(owner) AS owner, lower(name) AS name, COUNT(*) AS total
       FROM repositories
       GROUP BY lower(owner), lower(name)
       HAVING COUNT(*) > 1`
    )
    .all();
  record(result, "repos.case_insensitive_duplicates", duplicateRows.length === 0, {
    duplicates: duplicateRows,
  });

  if (tables.has("repository_watchers")) {
    const watcherMismatches = db
      .prepare(
        `SELECT repositories.id, repositories.owner, repositories.name, repositories.watchers AS stored, COUNT(repository_watchers.username) AS actual
         FROM repositories
         LEFT JOIN repository_watchers ON repository_watchers.repo_id = repositories.id
         GROUP BY repositories.id
         HAVING repositories.watchers <> COUNT(repository_watchers.username)`
      )
      .all();
    record(result, "repos.watchers_match_relation", watcherMismatches.length === 0, {
      mismatches: watcherMismatches.length,
      samples: watcherMismatches.slice(0, 10),
    });
  }
}

function checkPeopleReferences(db, result, tables) {
  if (!tables.has("users")) return;
  const users = new Set(db.prepare("SELECT lower(username) AS username FROM users").all().map((row) => row.username));
  const missingAuthors = [];
  const authorFields = [
    { table: "issues", column: "author" },
    { table: "issue_comments", column: "author" },
    { table: "pull_requests", column: "author" },
    { table: "pull_request_comments", column: "author" },
    { table: "pull_request_reviews", column: "author" },
    { table: "pull_request_line_comments", column: "author" },
  ];

  for (const field of authorFields) {
    if (!tables.has(field.table) || !columnExists(db, field.table, field.column)) continue;
    const rows = db
      .prepare(`SELECT id, ${quoteIdentifier(field.column)} AS username FROM ${quoteIdentifier(field.table)}`)
      .all();
    for (const row of rows) {
      const username = normalize(row.username);
      if (username && !users.has(username)) {
        missingAuthors.push({ table: field.table, id: row.id, username: row.username });
      }
    }
  }
  record(result, "people.authors_exist", missingAuthors.length === 0, {
    invalidRows: missingAuthors.length,
    samples: missingAuthors.slice(0, 10),
  });

  if (!tables.has("issues") || !tables.has("repositories")) return;
  const collaboratorRows = tables.has("repository_collaborators")
    ? db.prepare("SELECT repo_id, lower(username) AS username FROM repository_collaborators").all()
    : [];
  const allowedByRepo = new Map();
  for (const repo of db.prepare("SELECT id, lower(owner) AS owner FROM repositories").all()) {
    allowedByRepo.set(repo.id, new Set([repo.owner]));
  }
  for (const collaborator of collaboratorRows) {
    if (!allowedByRepo.has(collaborator.repo_id)) continue;
    allowedByRepo.get(collaborator.repo_id).add(collaborator.username);
  }

  const invalidAssignees = [];
  const issues = db.prepare("SELECT id, repo_id, number, assignees_json FROM issues").all();
  for (const issue of issues) {
    const parsed = parseArray(issue.assignees_json);
    if (!parsed.ok) continue;
    const allowed = allowedByRepo.get(issue.repo_id) || new Set();
    for (const assignee of parsed.items) {
      if (!allowed.has(normalize(assignee))) {
        invalidAssignees.push({
          issueId: issue.id,
          number: issue.number,
          assignee,
        });
      }
    }
  }
  record(result, "people.issue_assignees_are_repo_members", invalidAssignees.length === 0, {
    invalidRows: invalidAssignees.length,
    samples: invalidAssignees.slice(0, 10),
  });
}

function checkGitRepositories(db, result, tables) {
  if (!tables.has("repositories")) return;
  const repos = db.prepare("SELECT id, owner, name, default_branch, initial_commit FROM repositories").all();
  const bareRepos = findBareGitRepos();
  const dbKeys = new Set(repos.map((repo) => `${normalize(repo.owner)}/${normalize(repo.name)}`));

  const missingBareRepos = [];
  const invalidBareRepos = [];
  const missingDefaultBranches = [];

  for (const repo of repos) {
    const gitPath = path.join(gitRoot, repo.owner, `${repo.name}.git`);
    if (!fs.existsSync(path.join(gitPath, "HEAD"))) {
      missingBareRepos.push({ repoId: repo.id, owner: repo.owner, name: repo.name, path: gitPath });
      continue;
    }

    const bareCheck = runGit(["--git-dir", gitPath, "rev-parse", "--is-bare-repository"]);
    if (!bareCheck.ok || bareCheck.stdout !== "true") {
      invalidBareRepos.push({ repoId: repo.id, owner: repo.owner, name: repo.name, path: gitPath });
      continue;
    }

    const branch = repo.default_branch || "main";
    const branchCheck = runGit(["--git-dir", gitPath, "rev-parse", "--verify", `refs/heads/${branch}`]);
    if (!branchCheck.ok && repo.initial_commit) {
      missingDefaultBranches.push({
        repoId: repo.id,
        owner: repo.owner,
        name: repo.name,
        defaultBranch: branch,
      });
    }
  }

  const extraBareRepos = bareRepos.filter((repo) => !dbKeys.has(`${normalize(repo.owner)}/${normalize(repo.name)}`));
  record(result, "git.bare_repos_exist", missingBareRepos.length === 0, {
    missing: missingBareRepos.length,
    samples: missingBareRepos.slice(0, 10),
  });
  record(result, "git.bare_repos_are_valid", invalidBareRepos.length === 0, {
    invalid: invalidBareRepos.length,
    samples: invalidBareRepos.slice(0, 10),
  });
  record(result, "git.default_branches_exist", missingDefaultBranches.length === 0, {
    missing: missingDefaultBranches.length,
    samples: missingDefaultBranches.slice(0, 10),
  }, "warning");
  record(result, "git.no_orphan_bare_repos", extraBareRepos.length === 0, {
    extra: extraBareRepos.length,
    samples: extraBareRepos.slice(0, 10),
  }, "warning");

  if (!fs.existsSync(gitRoot) && repos.length) {
    record(result, "git.root_directory", false, { path: gitRoot }, "failure");
  } else {
    record(result, "git.root_directory", true, { path: gitRoot });
  }

}

function checkSearchIndex(db, result, tables) {
  if (!tables.has("repositories") || !tables.has("search_index") || !tables.has("search_index_meta")) return;

  const repoIds = new Set(db.prepare("SELECT id FROM repositories").all().map((row) => row.id));
  const searchCounts = db
    .prepare("SELECT repo_id, COUNT(*) AS total FROM search_index GROUP BY repo_id")
    .all();
  const orphanSearchRows = searchCounts.filter((row) => !repoIds.has(row.repo_id));
  record(result, "search.no_orphan_documents", orphanSearchRows.length === 0, {
    orphans: orphanSearchRows,
  });

  const metaRows = db.prepare("SELECT repo_id, document_count FROM search_index_meta").all();
  const countsByRepo = new Map(searchCounts.map((row) => [row.repo_id, row.total]));
  const staleMetaRows = metaRows.filter((row) => (countsByRepo.get(row.repo_id) || 0) !== row.document_count);
  record(result, "search.meta_document_counts", staleMetaRows.length === 0, {
    stale: staleMetaRows.length,
    samples: staleMetaRows.slice(0, 10),
  });

  const missingMeta = [...repoIds].filter((repoId) => !metaRows.some((row) => row.repo_id === repoId));
  record(result, "search.repo_meta_exists", missingMeta.length === 0, {
    missing: missingMeta.length,
    samples: missingMeta.slice(0, 10),
  }, "warning");

  if (!tables.has("search_terms")) return;
  const termRepoRows = db
    .prepare("SELECT repo_id, COUNT(*) AS total FROM search_terms GROUP BY repo_id")
    .all();
  const orphanTermRepos = termRepoRows.filter((row) => !repoIds.has(row.repo_id));
  record(result, "search.no_orphan_terms_by_repo", orphanTermRepos.length === 0, {
    orphans: orphanTermRepos,
  });
  const orphanTermRows = db
    .prepare(
      `SELECT search_terms.search_rowid, search_terms.repo_id, search_terms.term
       FROM search_terms
       LEFT JOIN search_index ON search_index.rowid = search_terms.search_rowid
       WHERE search_index.rowid IS NULL
       LIMIT 10`
    )
    .all();
  record(result, "search.no_orphan_terms_by_rowid", orphanTermRows.length === 0, {
    samples: orphanTermRows,
  });
}

function main() {
  const argument = process.argv[2];
  if (argument === "--help" || argument === "-h") {
    console.log("Usage: node tools/check-integrity.cjs [sqlite-db-path]");
    return;
  }

  const databasePath = path.resolve(argument || DEFAULT_DB_PATH);
  const result = {
    ok: false,
    database: databasePath,
    schemaVersion: "",
    checkedAt: new Date().toISOString(),
    counts: {},
    checks: [],
    warnings: [],
    failures: [],
  };

  if (!fs.existsSync(databasePath)) {
    record(result, "database.file_exists", false, { path: databasePath });
    console.log(JSON.stringify(result, null, 2));
    process.exit(1);
  }
  record(result, "database.file_exists", true, { path: databasePath });

  const db = new DatabaseSync(databasePath);
  try {
    db.exec("PRAGMA foreign_keys = ON");
    checkSqliteBasics(db, result);
    const tables = checkSchema(db, result);
    checkJsonArrays(db, result, tables);
    checkRelationMirrors(db, result, tables);
    checkRepositories(db, result, tables);
    checkPeopleReferences(db, result, tables);
    checkGitRepositories(db, result, tables);
    checkSearchIndex(db, result, tables);
  } finally {
    db.close();
  }

  result.ok = result.failures.length === 0;
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) process.exit(1);
}

try {
  main();
} catch (error) {
  console.error(error.stack || error.message);
  process.exit(1);
}
