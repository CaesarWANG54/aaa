const fs = require("fs");
const path = require("path");
const { openDatabase, DEFAULT_DB_PATH } = require("../db");

const root = process.env.ZHUA_ROOT || path.resolve(__dirname, "..");
const repoId = process.env.ZHUA_REPO_ID || "";
const actor = process.env.ZHUA_ACTOR || process.env.REMOTE_USER || "git";
const dbPath = process.env.ZHUA_DB_PATH || DEFAULT_DB_PATH;
const ZERO_HASH = /^0{40}$/;

function stdin() {
  return fs.readFileSync(0, "utf8");
}

function now() {
  return new Date().toISOString();
}

function branchFromRef(refName) {
  return refName.startsWith("refs/heads/") ? refName.slice("refs/heads/".length) : "";
}

function parseUpdates(input) {
  return input
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [oldHash, newHash, refName] = line.split(/\s+/);
      return { oldHash, newHash, refName, branch: branchFromRef(refName || "") };
    })
    .filter((update) => update.oldHash && update.newHash && update.branch);
}

function updateAction(update) {
  if (ZERO_HASH.test(update.newHash)) return "delete";
  if (ZERO_HASH.test(update.oldHash)) return "create";
  return "update";
}

function auditDenied(db, repo, update, timestamp) {
  db.createAuditLog({
    actor,
    action: "git.protected_branch_denied",
    scope: "git",
    repoId: repo.id,
    targetType: "git_ref",
    targetId: update.refName,
    targetName: `${repo.owner}/${repo.name}:${update.branch}`,
    detail: `拒绝直接 push 到受保护分支 ${update.branch}`,
    metadata: {
      branch: update.branch,
      refName: update.refName,
      oldHash: update.oldHash,
      newHash: update.newHash,
      changeType: updateAction(update),
      reason: "protected_branch",
    },
    createdAt: timestamp,
  });
}

function main() {
  if (process.env.ZHUA_BYPASS_PROTECTION === "1") return;
  if (!repoId) return;

  const updates = parseUpdates(stdin());
  if (!updates.length) return;

  const db = openDatabase(dbPath);
  try {
    const repo = db.getRepositoryById(repoId);
    if (!repo) return;
    const denied = updates.filter((update) => db.branchBlocksDirectPush(repo.id, update.branch));
    if (!denied.length) return;

    const timestamp = now();
    for (const update of denied) {
      auditDenied(db, repo, update, timestamp);
    }
    const branches = denied.map((update) => update.branch).join(", ");
    console.error(`爪栈拒绝直接 push 到受保护分支：${branches}`);
    console.error("请通过 Pull Request 合并，或由仓库 owner 在设置页关闭分支保护。");
    process.exitCode = 1;
  } finally {
    db.close();
  }
}

try {
  main();
} catch (error) {
  console.error(`[zhua pre-receive] ${error.message}`);
  process.exitCode = 1;
}
