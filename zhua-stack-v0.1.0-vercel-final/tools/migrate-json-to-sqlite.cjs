const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const { DEFAULT_DB_PATH } = require("../db");

const root = path.resolve(__dirname, "..");
const dataDir = process.env.ZHUA_DATA_DIR ? path.resolve(process.env.ZHUA_DATA_DIR) : path.dirname(DEFAULT_DB_PATH);
const jsonPath = process.env.ZHUA_JSON_DB_PATH ? path.resolve(process.env.ZHUA_JSON_DB_PATH) : path.join(dataDir, "db.json");
const sqlitePath = DEFAULT_DB_PATH;
const schemaPath = path.join(root, "database", "schema.sql");
const schemaSql = fs.readFileSync(schemaPath, "utf8");
const force = process.argv.includes("--force");

const pythonSource = String.raw`
import json
import pathlib
import sqlite3
import sys

json_path = pathlib.Path(sys.argv[1])
db_path = pathlib.Path(sys.argv[2])
force = sys.argv[3] == "1"

if not json_path.exists():
    raise SystemExit(f"JSON data file not found: {json_path}")
if db_path.exists():
    if force:
        db_path.unlink()
    else:
        raise SystemExit(f"SQLite database already exists: {db_path}. Re-run with --force to replace it.")

db_path.parent.mkdir(parents=True, exist_ok=True)
db = json.loads(json_path.read_text(encoding="utf-8"))

def text(value, default=""):
    if value is None:
        return default
    return str(value)

def int_value(value, default=0):
    try:
        return int(value)
    except (TypeError, ValueError):
        return default

def json_text(value):
    return json.dumps(value if value is not None else [], ensure_ascii=False)

def unique_values(value):
    seen = set()
    output = []
    for item in value or []:
        normalized = text(item).strip()
        key = normalized.lower()
        if not normalized or key in seen:
            continue
        seen.add(key)
        output.append(normalized)
    return output

schema = ${JSON.stringify(schemaSql)}

conn = sqlite3.connect(db_path)
try:
    conn.execute("PRAGMA foreign_keys = ON")
    conn.executescript(schema)
    conn.execute(
        "INSERT INTO schema_meta(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        ("schema_version", "39"),
    )
    conn.execute("INSERT INTO schema_meta(key, value) VALUES (?, ?)", ("source_json", str(json_path)))
    for key, value in (db.get("meta") or {}).items():
        conn.execute("INSERT INTO schema_meta(key, value) VALUES (?, ?)", (f"meta.{key}", text(value)))

    for user in db.get("users", []):
        conn.execute(
            """INSERT INTO users(id, username, display_name, role, bio, location, joined_at, avatar, followers, following, password_hash, status, suspended_reason, suspended_by, suspended_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                text(user.get("id")),
                text(user.get("username")),
                text(user.get("displayName"), user.get("username", "")),
                text(user.get("role")),
                text(user.get("bio")),
                text(user.get("location")),
                text(user.get("joinedAt")),
                text(user.get("avatar")),
                int_value(user.get("followers")),
                int_value(user.get("following")),
                text(user.get("passwordHash")),
                text(user.get("status"), "active") if text(user.get("status"), "active") in {"active", "suspended"} else "active",
                text(user.get("suspendedReason")),
                text(user.get("suspendedBy")),
                text(user.get("suspendedAt")) or None,
            ),
        )

    for session in db.get("sessions", []):
        conn.execute(
            """INSERT INTO sessions(id, token, username, user_agent, ip, created_at, last_seen_at, expires_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                text(session.get("id")),
                text(session.get("token")),
                text(session.get("username")),
                text(session.get("userAgent")),
                text(session.get("ip")),
                text(session.get("createdAt")),
                text(session.get("lastSeenAt") or session.get("createdAt")),
                text(session.get("expiresAt")),
            ),
        )

    for token in db.get("gitTokens", []):
        conn.execute(
            """INSERT INTO git_tokens(id, username, name, token_hash, scope, created_at, last_used_at, expires_at, revoked_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                text(token.get("id")),
                text(token.get("username")),
                text(token.get("name")),
                text(token.get("tokenHash")),
                text(token.get("scope"), "write"),
                text(token.get("createdAt")),
                token.get("lastUsedAt"),
                token.get("expiresAt"),
                token.get("revokedAt"),
            ),
        )

    for repo in db.get("repositories", []):
        conn.execute(
            """INSERT INTO repositories(id, owner, name, description, visibility, topics_json, language, stars, forks, watchers, default_branch, license, initial_commit, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                text(repo.get("id")),
                text(repo.get("owner")),
                text(repo.get("name")),
                text(repo.get("description")),
                text(repo.get("visibility"), "public"),
                json_text(repo.get("topics")),
                text(repo.get("language")),
                0,
                int_value(repo.get("forks")),
                int_value(repo.get("watchers")),
                text(repo.get("defaultBranch"), "main"),
                text(repo.get("license")),
                text(repo.get("initialCommit")),
                text(repo.get("createdAt")),
                text(repo.get("updatedAt")),
            ),
        )
        for topic in unique_values(repo.get("topics")):
            conn.execute(
                "INSERT OR IGNORE INTO repository_topics(repo_id, topic, created_at) VALUES (?, ?, ?)",
                (text(repo.get("id")), topic, text(repo.get("createdAt"))),
            )
        if text(repo.get("owner")):
            conn.execute(
                "INSERT OR IGNORE INTO repository_watchers(repo_id, username, created_at) VALUES (?, ?, ?)",
                (text(repo.get("id")), text(repo.get("owner")), text(repo.get("createdAt"))),
            )
        conn.execute(
            "UPDATE repositories SET watchers = (SELECT COUNT(*) FROM repository_watchers WHERE repo_id = ?) WHERE id = ?",
            (text(repo.get("id")), text(repo.get("id"))),
        )

    for issue in db.get("issues", []):
        issue_id = text(issue.get("id"))
        repo_id = text(issue.get("repoId"))
        conn.execute(
            """INSERT INTO issues(id, repo_id, number, title, status, type, author, labels_json, assignees_json, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                issue_id,
                repo_id,
                int_value(issue.get("number")),
                text(issue.get("title")),
                text(issue.get("status"), "open"),
                text(issue.get("type")),
                text(issue.get("author")),
                json_text(issue.get("labels")),
                json_text(issue.get("assignees")),
                text(issue.get("createdAt")),
                text(issue.get("updatedAt")),
            ),
        )
        for label in unique_values(issue.get("labels")):
            conn.execute(
                "INSERT OR IGNORE INTO issue_labels(issue_id, repo_id, label, created_at) VALUES (?, ?, ?, ?)",
                (issue_id, repo_id, label, text(issue.get("createdAt"))),
            )
        for username in unique_values(issue.get("assignees")):
            conn.execute(
                "INSERT OR IGNORE INTO issue_assignees(issue_id, repo_id, username, created_at) VALUES (?, ?, ?, ?)",
                (issue_id, repo_id, username, text(issue.get("createdAt"))),
            )
        for index, comment in enumerate(issue.get("comments", []), start=1):
            conn.execute(
                """INSERT INTO issue_comments(id, issue_id, position, author, body, created_at)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (
                    f"ic_{issue_id}_{index}",
                    issue_id,
                    index,
                    text(comment.get("author")),
                    text(comment.get("body")),
                    text(comment.get("createdAt")),
                ),
            )

    for pull in db.get("pullRequests", []):
        pull_id = text(pull.get("id"))
        conn.execute(
            """INSERT INTO pull_requests(id, repo_id, number, title, body, author, base_branch, head_branch, status, created_at, updated_at, merged_at, merged_by, merge_commit)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                pull_id,
                text(pull.get("repoId")),
                int_value(pull.get("number")),
                text(pull.get("title")),
                text(pull.get("body")),
                text(pull.get("author")),
                text(pull.get("baseBranch")),
                text(pull.get("headBranch")),
                text(pull.get("status"), "open"),
                text(pull.get("createdAt")),
                text(pull.get("updatedAt")),
                pull.get("mergedAt"),
                pull.get("mergedBy"),
                pull.get("mergeCommit"),
            ),
        )
        for index, comment in enumerate(pull.get("comments", []), start=1):
            conn.execute(
                """INSERT INTO pull_request_comments(id, pull_request_id, position, author, body, created_at)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (
                    f"prc_{pull_id}_{index}",
                    pull_id,
                    index,
                    text(comment.get("author")),
                    text(comment.get("body")),
                    text(comment.get("createdAt")),
                ),
            )

    for activity in db.get("activities", []):
        conn.execute(
            """INSERT INTO activities(
                   id, actor, action, target, detail, event_type, repo_id,
                   subject_type, subject_id, subject_number, url, created_at
               )
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                text(activity.get("id")),
                text(activity.get("actor")),
                text(activity.get("action")),
                text(activity.get("target")),
                text(activity.get("detail")),
                text(activity.get("eventType"), "general"),
                text(activity.get("repoId")) or None,
                text(activity.get("subjectType")),
                text(activity.get("subjectId")),
                int_value(activity.get("subjectNumber")),
                text(activity.get("url")),
                text(activity.get("createdAt")),
            ),
        )

    violations = conn.execute("PRAGMA foreign_key_check").fetchall()
    if violations:
        raise RuntimeError(f"Foreign key check failed: {violations}")

    conn.commit()
    tables = [
        "users",
        "repositories",
        "issues",
        "issue_comments",
        "pull_requests",
        "pull_request_comments",
        "pull_request_issue_links",
        "pull_request_reviews",
        "pull_request_line_comments",
        "repository_collaborators",
        "repository_issue_labels",
        "repository_issue_templates",
        "repository_topics",
        "issue_labels",
        "issue_assignees",
        "search_index",
        "search_index_meta",
        "search_terms",
        "sessions",
        "git_tokens",
        "activities",
        "commit_activities",
        "ref_activities",
        "audit_logs",
    ]
    counts = {table: conn.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0] for table in tables}
    print(json.dumps({"database": str(db_path), "counts": counts}, ensure_ascii=False, indent=2))
finally:
    conn.close()
`;

function findPython() {
  const candidates = [
    { command: "python", args: [] },
    { command: "python3", args: [] },
    { command: "py", args: ["-3"] },
  ];
  for (const candidate of candidates) {
    const probe = spawnSync(candidate.command, [...candidate.args, "--version"], { encoding: "utf8", windowsHide: true });
    if (probe.status === 0) return candidate;
  }
  return null;
}

if (!fs.existsSync(jsonPath)) {
  console.error(`Missing JSON data file: ${jsonPath}`);
  process.exit(1);
}

const python = findPython();
if (!python) {
  console.error("Python 3 is required for this migration because it uses the standard sqlite3 module.");
  process.exit(1);
}

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "zhua-sqlite-migrate-"));
const tempScript = path.join(tempDir, "migrate.py");

try {
  fs.writeFileSync(tempScript, pythonSource, "utf8");
  const result = spawnSync(
    python.command,
    [...python.args, tempScript, jsonPath, sqlitePath, force ? "1" : "0"],
    {
      cwd: root,
      encoding: "utf8",
      windowsHide: true,
    }
  );

  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.status !== 0) {
    process.exit(result.status || 1);
  }
} finally {
  fs.rmSync(tempDir, { recursive: true, force: true });
}
