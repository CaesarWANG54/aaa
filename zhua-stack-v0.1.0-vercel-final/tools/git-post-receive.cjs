const { spawnSync } = require("child_process");
const crypto = require("crypto");
const path = require("path");
const { openDatabase, DEFAULT_DB_PATH } = require("../db");

const ZERO_HASH = /^0{40}$/;
const root = process.env.ZHUA_ROOT || path.resolve(__dirname, "..");
const repoId = process.env.ZHUA_REPO_ID || "";
const gitDir = process.env.ZHUA_REPO_GIT_DIR || process.env.GIT_DIR || "";
const actor = process.env.ZHUA_ACTOR || process.env.REMOTE_USER || "git";
const dbPath = process.env.ZHUA_DB_PATH || DEFAULT_DB_PATH;
const WEBHOOK_TIMEOUT_MS = Number(process.env.ZHUA_WEBHOOK_TIMEOUT_MS || 5000);

function now() {
  return new Date().toISOString();
}

function runGit(args, options = {}) {
  const result = spawnSync("git", args, {
    cwd: options.cwd || root,
    encoding: "utf8",
    windowsHide: true,
  });
  if (result.status !== 0) {
    const message = (result.stderr || result.stdout || "").trim();
    throw new Error(message || `git ${args.join(" ")} failed`);
  }
  return (result.stdout || "").trim();
}

function git(args) {
  return runGit(["--git-dir", gitDir, ...args]);
}

function stdin() {
  return require("fs").readFileSync(0, "utf8");
}

function shortHash(hash) {
  return String(hash || "").slice(0, 12);
}

function branchFromRef(refName) {
  return refName.startsWith("refs/heads/") ? refName.slice("refs/heads/".length) : refName;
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
    .filter((update) => update.oldHash && update.newHash && update.refName);
}

function headRefs() {
  const output = git(["for-each-ref", "--format=%(refname)%09%(objectname)", "refs/heads"]);
  if (!output) return [];
  return output
    .split(/\r?\n/)
    .map((line) => {
      const [refName, hash] = line.split("\t");
      return { refName, hash };
    })
    .filter((ref) => ref.refName && ref.hash);
}

function isAncestor(oldHash, newHash) {
  const result = spawnSync("git", ["--git-dir", gitDir, "merge-base", "--is-ancestor", oldHash, newHash], {
    cwd: root,
    encoding: "utf8",
    windowsHide: true,
  });
  return result.status === 0;
}

function changeType(update) {
  if (ZERO_HASH.test(update.newHash)) return "delete";
  if (ZERO_HASH.test(update.oldHash)) return "create";
  return isAncestor(update.oldHash, update.newHash) ? "update" : "force";
}

function revisionCommits(revisionArgs) {
  if (!revisionArgs.length) return [];
  const output = git(["log", "--pretty=format:%H%x09%an%x09%cI%x09%s", "--reverse", ...revisionArgs]);
  if (!output) return [];
  return output.split(/\r?\n/).map((line) => {
    const [hash, author, date, ...messageParts] = line.split("\t");
    return { hash, author, date, message: messageParts.join("\t") };
  });
}

function commitsForUpdate(update, allUpdates, allHeads) {
  if (ZERO_HASH.test(update.newHash)) return [];
  const otherNewHashes = new Set(
    allUpdates
      .filter((item) => item.refName !== update.refName && !ZERO_HASH.test(item.newHash))
      .map((item) => item.newHash)
  );
  const otherHeads = allHeads
    .filter((head) => head.refName !== update.refName && !otherNewHashes.has(head.hash))
    .map((head) => head.hash);

  const revisionArgs = ZERO_HASH.test(update.oldHash)
    ? [update.newHash, "--not", ...otherHeads]
    : [`${update.oldHash}..${update.newHash}`];
  return revisionCommits(revisionArgs).map((commit) => ({ ...commit, branch: update.branch }));
}

function refDetail(update, type, commitCount) {
  const branch = update.branch || update.refName;
  if (type === "delete") return `${branch}: 删除分支 ${shortHash(update.oldHash)}`;
  if (type === "create") return `${branch}: 创建分支 ${shortHash(update.newHash)}${commitCount ? `，${commitCount} 个提交` : ""}`;
  if (type === "force") return `${branch}: force push ${shortHash(update.oldHash)} -> ${shortHash(update.newHash)}`;
  return `${branch}: 更新 ${shortHash(update.oldHash)} -> ${shortHash(update.newHash)}${commitCount ? `，${commitCount} 个提交` : ""}`;
}

function refreshSearchIndex(repo) {
  const scriptPath = path.join(root, "tools", "rebuild-search-index.cjs");
  const result = spawnSync(process.execPath, [scriptPath, "--repo", `${repo.owner}/${repo.name}`], {
    cwd: root,
    encoding: "utf8",
    windowsHide: true,
    env: { ...process.env, ZHUA_DB_PATH: dbPath },
  });
  if (result.status !== 0) {
    const message = (result.stderr || result.stdout || "").trim();
    console.error(`[zhua post-receive] search index refresh failed: ${message || "unknown error"}`);
  }
}

function truncate(value, limit = 1000) {
  const text = String(value || "");
  return text.length > limit ? text.slice(0, limit) : text;
}

function webhookSignature(secret, body) {
  if (!secret) return "";
  return `sha256=${crypto.createHmac("sha256", secret).update(body).digest("hex")}`;
}

async function deliverWebhook(webhook, event, payload) {
  const body = JSON.stringify(payload);
  const createdAt = now();
  let delivery = null;
  let status = "failed";
  let statusCode = null;
  let responseBody = "";
  let errorMessage = "";
  const startedAt = Date.now();

  const db = openDatabase(dbPath);
  try {
    delivery = db.createWebhookDelivery({
      webhookId: webhook.id,
      repoId: webhook.repoId,
      event,
      payload,
      status: "pending",
      createdAt,
    });
  } finally {
    db.close();
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), WEBHOOK_TIMEOUT_MS);
  try {
    if (typeof fetch !== "function") {
      throw new Error("global fetch is not available");
    }
    const headers = {
      "Content-Type": "application/json",
      "X-Zhua-Event": event,
      "X-Zhua-Delivery": delivery.id,
    };
    const signature = webhookSignature(webhook.secret, body);
    if (signature) headers["X-Zhua-Signature-256"] = signature;
    const response = await fetch(webhook.url, {
      method: "POST",
      headers,
      body,
      signal: controller.signal,
    });
    statusCode = response.status;
    responseBody = truncate(await response.text());
    status = response.ok ? "success" : "failed";
  } catch (error) {
    errorMessage = truncate(error.name === "AbortError" ? `timeout after ${WEBHOOK_TIMEOUT_MS}ms` : error.message);
  } finally {
    clearTimeout(timeout);
  }

  const completedAt = now();
  const updateDb = openDatabase(dbPath);
  try {
    updateDb.updateWebhookDelivery(delivery.id, {
      status,
      statusCode,
      responseBody,
      error: errorMessage,
      durationMs: Date.now() - startedAt,
      completedAt,
    });
    updateDb.updateRepositoryWebhook(webhook.repoId, webhook.id, { lastDeliveryAt: completedAt, updatedAt: webhook.updatedAt });
  } finally {
    updateDb.close();
  }
}

async function dispatchWebhooks(webhooks, event, payload) {
  for (const webhook of webhooks) {
    try {
      await deliverWebhook(webhook, event, payload);
    } catch (error) {
      console.error(`[zhua post-receive] webhook delivery failed: ${error.message}`);
    }
  }
}

async function main() {
  if (!repoId || !gitDir) return;
  const updates = parseUpdates(stdin()).filter((update) => update.refName.startsWith("refs/heads/"));
  if (!updates.length) return;

  const pushedAt = now();
  const db = openDatabase(dbPath);
  let repoForSearch = null;
  let webhookJobs = [];
  let webhookPayload = null;
  try {
    const repo = db.getRepositoryById(repoId);
    if (!repo) return;

    const heads = headRefs();
    const refActivities = [];
    const commitActivities = [];
    const seenCommits = new Set();

    for (const update of updates) {
      const type = changeType(update);
      const commits = commitsForUpdate(update, updates, heads);
      for (const commit of commits) {
        const commitKey = `${update.branch}:${commit.hash}`;
        if (seenCommits.has(commitKey)) continue;
        seenCommits.add(commitKey);
        commitActivities.push({
          repoId: repo.id,
          actor,
          branch: update.branch,
          commitHash: commit.hash,
          author: commit.author,
          message: commit.message,
          committedAt: commit.date,
          pushedAt,
        });
      }
      refActivities.push({
        repoId: repo.id,
        actor,
        refName: update.refName,
        branch: update.branch,
        oldHash: update.oldHash,
        newHash: update.newHash,
        changeType: type,
        createdAt: pushedAt,
      });
      db.createActivity({
        actor,
        action: "通过 Git HTTP 推送了引用变更",
        target: `${repo.owner}/${repo.name}`,
        detail: refDetail(update, type, commits.length),
        eventType: `git.${type}`,
        repoId: repo.id,
        subjectType: "git_ref",
        subjectId: update.refName,
        url: `/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.name)}/pushes?branch=${encodeURIComponent(update.branch)}`,
        createdAt: pushedAt,
      });
      db.createAuditLog({
        actor,
        action: "git.ref_updated",
        scope: "git",
        repoId: repo.id,
        targetType: "git_ref",
        targetId: update.refName,
        targetName: `${repo.owner}/${repo.name}:${update.branch}`,
        detail: refDetail(update, type, commits.length),
        metadata: {
          branch: update.branch,
          refName: update.refName,
          oldHash: update.oldHash,
          newHash: update.newHash,
          changeType: type,
          commitCount: commits.length,
        },
        createdAt: pushedAt,
      });
    }

    if (commitActivities.length) {
      db.upsertCommitActivities(commitActivities);
    }
    db.createRefActivities(refActivities);
    db.updateRepository(repo.id, { updatedAt: pushedAt });
    repoForSearch = { owner: repo.owner, name: repo.name };
    webhookJobs = db.listRepositoryWebhooks(repo.id, { active: true, event: "push" });
    webhookPayload = {
      event: "push",
      repository: {
        id: repo.id,
        owner: repo.owner,
        name: repo.name,
        fullName: `${repo.owner}/${repo.name}`,
        visibility: repo.visibility,
        defaultBranch: repo.defaultBranch || "main",
      },
      actor,
      pushedAt,
      refs: refActivities.map((item) => ({
        refName: item.refName,
        branch: item.branch,
        oldHash: item.oldHash,
        newHash: item.newHash,
        changeType: item.changeType,
      })),
      commits: commitActivities.map((item) => ({
        branch: item.branch,
        commitHash: item.commitHash,
        author: item.author,
        message: item.message,
        committedAt: item.committedAt,
        pushedAt: item.pushedAt,
      })),
    };
  } finally {
    db.close();
  }
  if (repoForSearch) refreshSearchIndex(repoForSearch);
  if (webhookJobs.length && webhookPayload) {
    await dispatchWebhooks(webhookJobs, "push", webhookPayload);
  }
}

try {
  main().catch((error) => {
    console.error(`[zhua post-receive] ${error.message}`);
    process.exitCode = 1;
  });
} catch (error) {
  console.error(`[zhua post-receive] ${error.message}`);
  process.exitCode = 1;
}
