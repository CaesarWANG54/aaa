const fs = require("fs");
const path = require("path");
const { openDatabase, DEFAULT_DB_PATH } = require("../db");

const root = path.resolve(__dirname, "..");
const dataDir = process.env.ZHUA_DATA_DIR ? path.resolve(process.env.ZHUA_DATA_DIR) : path.dirname(DEFAULT_DB_PATH);
const gitRoot = process.env.ZHUA_GIT_DIR ? path.resolve(process.env.ZHUA_GIT_DIR) : path.join(dataDir, "git");
const uploadRoot = path.join(root, "public", "uploads");
const reportDir = path.join(root, "artifacts", "cleanup");

const command = process.argv[2] || "plan";
const apply = command === "apply";

const testUserPattern = /^(browser|debug|probe)\d+|^smoke-(collab|outsider|suspend)-\d+$/i;
const testSlugPattern = /^(skill-smoke|owner-only-skill|member-skill|delete-pending-skill|asset-smoke|subscription-check|inline-pr)-\d+/i;
const smokeCredentialPattern = /(api smoke|smoke|conflict-pr|mini-pr|restricted repo smoke|pr ui screenshot|webhook debug)/i;
const protectedUsers = new Set(["caesarwang54", "001", "caesar", "linhai"]);

function timestamp() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function isInside(parent, target) {
  const relative = path.relative(path.resolve(parent), path.resolve(target));
  return Boolean(relative) && !relative.startsWith("..") && !path.isAbsolute(relative);
}

function maybeRemoveDir(target, parent) {
  if (!isInside(parent, target)) {
    throw new Error(`Refuse to remove path outside ${parent}: ${target}`);
  }
  fs.rmSync(target, { recursive: true, force: true });
}

function listUploadFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const output = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) output.push(...listUploadFiles(fullPath));
    else output.push(fullPath);
  }
  return output;
}

function buildPlan(db) {
  const now = new Date().toISOString();
  const users = db.db.prepare("SELECT username, role, avatar FROM users").all();
  const testUsers = users
    .filter((user) => testUserPattern.test(user.username) && !protectedUsers.has(String(user.username).toLowerCase()))
    .map((user) => user.username);
  const testUserSet = new Set(testUsers.map((username) => username.toLowerCase()));
  const testRepos = db.db
    .prepare("SELECT id, owner, name FROM repositories")
    .all()
    .filter((repo) => testUserSet.has(String(repo.owner).toLowerCase()) || testSlugPattern.test(repo.name));
  const testAssets = db.db
    .prepare("SELECT id, slug, title FROM marketplace_assets")
    .all()
    .filter((asset) => testSlugPattern.test(asset.slug));
  const testGroups = db.db
    .prepare("SELECT id, slug, name FROM asset_groups")
    .all()
    .filter((group) => testSlugPattern.test(group.slug));
  const testModerationRecords = db.db
    .prepare("SELECT id, subject_type AS subjectType, subject_id AS subjectId, author, status FROM content_moderation")
    .all()
    .filter(
      (record) =>
        testUserSet.has(String(record.author || "").toLowerCase()) ||
        testSlugPattern.test(String(record.subjectId || ""))
    );
  const testGitTokens = db.db
    .prepare("SELECT id, username, name, revoked_at AS revokedAt FROM git_tokens")
    .all()
    .filter(
      (token) =>
        testUserPattern.test(String(token.username || "")) ||
        (token.revokedAt && smokeCredentialPattern.test(String(token.name || "")))
    );
  const testSshKeys = db.db
    .prepare("SELECT id, username, name, revoked_at AS revokedAt FROM ssh_keys")
    .all()
    .filter(
      (key) =>
        testUserPattern.test(String(key.username || "")) ||
        (key.revokedAt && smokeCredentialPattern.test(String(key.name || "")))
    );
  const testSmsAttempts = db.db
    .prepare("SELECT id, phone, purpose, reason, created_at AS createdAt FROM sms_send_attempts")
    .all()
    .filter((attempt) => ["local_dry_run", "test_budget_bypass"].includes(String(attempt.reason || "")));
  const orphanActivities = db.db
    .prepare(
      `SELECT id, actor, repo_id AS repoId, target, event_type AS eventType
       FROM activities
       WHERE (repo_id IS NOT NULL AND repo_id NOT IN (SELECT id FROM repositories))
          OR actor GLOB 'browser*'
          OR actor GLOB 'debug*'
          OR actor GLOB 'probe*'
          OR actor GLOB 'smoke-*'`
    )
    .all();
  const referencedUploads = new Set(
    users
      .map((user) => String(user.avatar || ""))
      .filter((avatar) => avatar.startsWith("/uploads/"))
      .map((avatar) => path.normalize(path.join(root, "public", avatar)))
  );
  const testUserUploads = users
    .filter((user) => testUserSet.has(String(user.username).toLowerCase()))
    .map((user) => String(user.avatar || ""))
    .filter((avatar) => avatar.startsWith("/uploads/"))
    .map((avatar) => path.relative(root, path.join(root, "public", avatar)));
  const orphanUploads = [
    ...new Set([
      ...listUploadFiles(uploadRoot)
        .filter((filePath) => !referencedUploads.has(path.normalize(filePath)))
        .filter((filePath) => testUserPattern.test(path.basename(filePath)))
        .map((filePath) => path.relative(root, filePath)),
      ...testUserUploads,
    ]),
  ];
  return {
    generatedAt: now,
    mode: apply ? "apply" : "plan",
    database: DEFAULT_DB_PATH,
    targets: {
      testUsers,
      testRepos,
      testAssets,
      testGroups,
      testModerationRecords,
      testGitTokens,
      testSshKeys,
      testSmsAttempts,
      orphanActivities,
      expiredCaptchaChallenges: db.db
        .prepare("SELECT COUNT(*) AS total FROM captcha_challenges WHERE expires_at <= ? OR used_at IS NOT NULL")
        .get(now).total,
      expiredSmsCodes: db.db.prepare("SELECT COUNT(*) AS total FROM sms_codes WHERE expires_at <= ? OR used_at IS NOT NULL").get(now).total,
      expiredSessions: db.db.prepare("SELECT COUNT(*) AS total FROM sessions WHERE expires_at <= ?").get(now).total,
      testUserSessions: testUsers.length
        ? db.db
            .prepare(`SELECT COUNT(*) AS total FROM sessions WHERE lower(username) IN (${testUsers.map(() => "lower(?)").join(", ")})`)
            .get(...testUsers).total
        : 0,
      orphanUploads,
    },
  };
}

function applyPlan(db, plan) {
  const now = new Date().toISOString();
  const removed = {
    gitRepositories: [],
    users: 0,
    assets: 0,
    groups: 0,
    moderationRecords: 0,
    gitTokens: 0,
    sshKeys: 0,
    smsAttempts: 0,
    activities: 0,
    captchaChallenges: 0,
    smsCodes: 0,
    sessions: 0,
    uploads: [],
  };

  for (const repo of plan.targets.testRepos) {
    const barePath = path.join(gitRoot, repo.owner, `${repo.name}.git`);
    if (fs.existsSync(barePath)) {
      maybeRemoveDir(barePath, gitRoot);
      removed.gitRepositories.push(path.relative(root, barePath));
    }
  }

  db.transaction(() => {
    for (const asset of plan.targets.testAssets) {
      removed.assets += db.deleteMarketplaceAsset(asset.id);
    }
    for (const group of plan.targets.testGroups) {
      removed.groups += db.deleteAssetGroup(group.id);
    }
    for (const repo of plan.targets.testRepos) {
      db.db.prepare("DELETE FROM search_terms WHERE repo_id = ?").run(repo.id);
      db.db.prepare("DELETE FROM search_index WHERE repo_id = ?").run(repo.id);
      db.db.prepare("DELETE FROM search_index_meta WHERE repo_id = ?").run(repo.id);
    }
    for (const record of plan.targets.testModerationRecords) {
      removed.moderationRecords += db.db.prepare("DELETE FROM content_moderation WHERE id = ?").run(record.id).changes;
    }
    for (const token of plan.targets.testGitTokens) {
      removed.gitTokens += db.db.prepare("DELETE FROM git_tokens WHERE id = ?").run(token.id).changes;
    }
    for (const key of plan.targets.testSshKeys) {
      removed.sshKeys += db.db.prepare("DELETE FROM ssh_keys WHERE id = ?").run(key.id).changes;
    }
    for (const attempt of plan.targets.testSmsAttempts) {
      removed.smsAttempts += db.db.prepare("DELETE FROM sms_send_attempts WHERE id = ?").run(attempt.id).changes;
    }
    for (const activity of plan.targets.orphanActivities) {
      removed.activities += db.db.prepare("DELETE FROM activities WHERE id = ?").run(activity.id).changes;
    }
    for (const username of plan.targets.testUsers) {
      removed.users += db.db.prepare("DELETE FROM users WHERE lower(username) = lower(?)").run(username).changes;
    }
    removed.captchaChallenges = db.pruneCaptchaChallenges(now);
    removed.smsCodes = db.pruneSmsCodes(now);
    removed.sessions += db.pruneExpiredSessions(now);
    for (const username of plan.targets.testUsers) {
      removed.sessions += db.deleteSessionsByUsername(username);
    }
  });

  for (const relativeUpload of plan.targets.orphanUploads) {
    const fullPath = path.join(root, relativeUpload);
    if (fs.existsSync(fullPath) && isInside(uploadRoot, fullPath)) {
      fs.unlinkSync(fullPath);
      removed.uploads.push(relativeUpload);
    }
  }

  for (const repo of plan.targets.testRepos) {
    const ownerDir = path.join(gitRoot, repo.owner);
    if (fs.existsSync(ownerDir) && isInside(gitRoot, ownerDir) && fs.readdirSync(ownerDir).length === 0) {
      fs.rmdirSync(ownerDir);
    }
  }

  return removed;
}

if (!["plan", "apply"].includes(command)) {
  console.error("Usage: node tools/content-cleanup.cjs [plan|apply]");
  process.exit(1);
}

ensureDir(reportDir);
const db = openDatabase(DEFAULT_DB_PATH);
try {
  const plan = buildPlan(db);
  const result = { ok: true, ...plan };
  if (apply) result.removed = applyPlan(db, plan);
  const reportPath = path.join(reportDir, `content-cleanup-${command}-${timestamp()}.json`);
  fs.writeFileSync(reportPath, `${JSON.stringify(result, null, 2)}\n`, "utf8");
  console.log(JSON.stringify({ ...result, reportPath }, null, 2));
} finally {
  db.close();
}
