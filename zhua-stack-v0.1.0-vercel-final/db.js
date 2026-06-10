const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");

const DEFAULT_DATA_DIR = process.env.ZHUA_DATA_DIR ? path.resolve(process.env.ZHUA_DATA_DIR) : path.join(__dirname, "data");
const DEFAULT_DB_PATH = process.env.ZHUA_DB_PATH ? path.resolve(process.env.ZHUA_DB_PATH) : path.join(DEFAULT_DATA_DIR, "app.db");
const DATABASE_DIR = path.join(__dirname, "database");
const SCHEMA_PATH = path.join(DATABASE_DIR, "schema.sql");
const MIGRATIONS_DIR = path.join(DATABASE_DIR, "migrations");

function randomId(prefix) {
  return `${prefix}_${crypto.randomBytes(6).toString("hex")}`;
}

function jsonArray(value) {
  return JSON.stringify(Array.isArray(value) ? value : [], null, 0);
}

function jsonObject(value) {
  return JSON.stringify(value && typeof value === "object" && !Array.isArray(value) ? value : {}, null, 0);
}

function parseJsonArray(value) {
  try {
    const parsed = JSON.parse(value || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    return [];
  }
}

function relationValues(value) {
  const source = Array.isArray(value) ? value : parseJsonArray(value);
  const seen = new Set();
  const output = [];
  for (const item of source) {
    const normalized = String(item || "").trim();
    const key = normalized.toLowerCase();
    if (!normalized || seen.has(key)) continue;
    seen.add(key);
    output.push(normalized);
  }
  return output;
}

function parseJsonObject(value) {
  try {
    const parsed = JSON.parse(value || "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch (error) {
    return {};
  }
}

function rowUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    role: row.role,
    bio: row.bio,
    location: row.location,
    joinedAt: row.joined_at,
    avatar: row.avatar,
    followers: row.followers,
    following: row.following,
    passwordHash: row.password_hash,
    status: row.status || "active",
    suspendedReason: row.suspended_reason || "",
    suspendedBy: row.suspended_by || "",
    suspendedAt: row.suspended_at || null,
  };
}

function rowSession(row) {
  if (!row) return null;
  return {
    id: row.id,
    token: row.token,
    username: row.username,
    userAgent: row.user_agent,
    ip: row.ip,
    createdAt: row.created_at,
    lastSeenAt: row.last_seen_at || row.created_at,
    expiresAt: row.expires_at,
  };
}

function rowGitToken(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    name: row.name,
    tokenHash: row.token_hash,
    scope: row.scope || "write",
    repositoryIds: parseJsonArray(row.repository_ids_json),
    createdAt: row.created_at,
    lastUsedAt: row.last_used_at,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
  };
}

function rowRepository(row) {
  if (!row) return null;
  return {
    id: row.id,
    owner: row.owner,
    name: row.name,
    description: row.description,
    visibility: row.visibility,
    topics: parseJsonArray(row.topics_json),
    language: row.language,
    stars: row.stars,
    forks: row.forks,
    watchers: row.watchers,
    defaultBranch: row.default_branch,
    license: row.license,
    initialCommit: row.initial_commit,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function rowProjectCard(row) {
  if (!row) return null;
  return {
    id: row.id,
    projectId: row.project_id,
    columnId: row.column_id,
    subjectType: row.subject_type,
    subjectId: row.subject_id,
    title: row.title,
    url: row.url,
    note: row.note,
    position: row.position,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function rowProjectColumn(row, cards = []) {
  if (!row) return null;
  return {
    id: row.id,
    projectId: row.project_id,
    title: row.title,
    position: row.position,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    cards,
  };
}

function rowProject(row, columns = []) {
  if (!row) return null;
  return {
    id: row.id,
    owner: row.owner,
    repoId: row.repo_id || "",
    title: row.title,
    description: row.description,
    visibility: row.visibility,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    columns,
  };
}

function rowDiscussionComment(row) {
  if (!row) return null;
  const deletedAt = row.deleted_at || null;
  return {
    id: row.id,
    discussionId: row.discussion_id,
    position: row.position,
    author: row.author,
    body: deletedAt ? "" : row.body,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt,
  };
}

function rowDiscussion(row, comments = []) {
  if (!row) return null;
  return {
    id: row.id,
    repoId: row.repo_id,
    number: row.number,
    title: row.title,
    category: row.category,
    author: row.author,
    body: row.body,
    status: row.status,
    pinned: Boolean(row.pinned),
    locked: Boolean(row.locked),
    answerCommentId: row.answer_comment_id || "",
    comments,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function rowIssue(row, comments = []) {
  if (!row) return null;
  return {
    id: row.id,
    repoId: row.repo_id,
    number: row.number,
    title: row.title,
    status: row.status,
    type: row.type,
    author: row.author,
    labels: parseJsonArray(row.labels_json),
    assignees: parseJsonArray(row.assignees_json),
    comments,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function rowIssueComment(row) {
  if (!row) return null;
  const deletedAt = row.deleted_at || null;
  return {
    id: row.id,
    position: row.position,
    author: row.author,
    body: deletedAt ? "" : row.body,
    createdAt: row.created_at,
    updatedAt: row.updated_at || row.created_at,
    deletedAt,
  };
}

function rowPullRequest(row, comments = [], linkedIssues = [], reviews = [], lineComments = []) {
  if (!row) return null;
  return {
    id: row.id,
    repoId: row.repo_id,
    number: row.number,
    title: row.title,
    body: row.body,
    author: row.author,
    baseBranch: row.base_branch,
    headBranch: row.head_branch,
    status: row.status,
    comments,
    linkedIssues,
    reviews,
    lineComments,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    mergedAt: row.merged_at,
    mergedBy: row.merged_by,
    mergeCommit: row.merge_commit || "",
    mergeStrategy: row.merge_strategy || "",
  };
}

function rowPullRequestComment(row) {
  if (!row) return null;
  const deletedAt = row.deleted_at || null;
  return {
    id: row.id,
    position: row.position,
    author: row.author,
    body: deletedAt ? "" : row.body,
    createdAt: row.created_at,
    updatedAt: row.updated_at || row.created_at,
    deletedAt,
  };
}

function rowPullRequestReview(row) {
  if (!row) return null;
  return {
    id: row.id,
    author: row.author,
    state: row.state,
    body: row.body,
    createdAt: row.created_at,
  };
}

function rowPullRequestLineComment(row) {
  if (!row) return null;
  const deletedAt = row.deleted_at || null;
  return {
    id: row.id,
    author: row.author,
    filePath: row.file_path,
    oldLine: row.old_line,
    newLine: row.new_line,
    side: row.side,
    body: deletedAt ? "" : row.body,
    createdAt: row.created_at,
    updatedAt: row.updated_at || row.created_at,
    deletedAt,
  };
}

function positiveInt(value, fallback, max = 100) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 1) return fallback;
  return Math.min(Math.floor(number), max);
}

function pagination(options = {}) {
  const page = positiveInt(options.page, 1, 10_000);
  const pageSize = positiveInt(options.pageSize, 20, 100);
  return { page, pageSize, offset: (page - 1) * pageSize };
}

function likeValue(value) {
  return `%${String(value || "").trim().toLowerCase()}%`;
}

function jsonToken(value) {
  return `"${String(value || "").trim()}"`;
}

function rowActivity(row) {
  if (!row) return null;
  return {
    id: row.id,
    actor: row.actor,
    action: row.action,
    target: row.target,
    detail: row.detail,
    eventType: row.event_type || "general",
    repoId: row.repo_id || "",
    subjectType: row.subject_type || "",
    subjectId: row.subject_id || "",
    subjectNumber: Number.isInteger(row.subject_number) ? row.subject_number : null,
    url: row.url || "",
    createdAt: row.created_at,
  };
}

function rowCommitActivity(row) {
  if (!row) return null;
  return {
    id: row.id,
    repoId: row.repo_id,
    actor: row.actor,
    branch: row.branch,
    commitHash: row.commit_hash,
    author: row.author,
    message: row.message,
    committedAt: row.committed_at,
    pushedAt: row.pushed_at,
  };
}

function rowRefActivity(row) {
  if (!row) return null;
  return {
    id: row.id,
    repoId: row.repo_id,
    actor: row.actor,
    refName: row.ref_name,
    branch: row.branch,
    oldHash: row.old_hash,
    newHash: row.new_hash,
    changeType: row.change_type,
    createdAt: row.created_at,
  };
}

function rowAssetGroup(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    leader: row.leader,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function rowAssetGroupMember(row) {
  if (!row) return null;
  return {
    groupId: row.group_id,
    username: row.username,
    role: row.role,
    createdAt: row.created_at,
  };
}

function rowMarketplaceAsset(row) {
  if (!row) return null;
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    slug: row.slug,
    summary: row.summary,
    body: row.body,
    installText: row.install_text || "",
    runExample: row.run_example || "",
    compatibility: row.compatibility || "",
    riskFlags: parseJsonArray(row.risk_flags_json),
    manifest: parseJsonObject(row.manifest_json),
    packageSha256: row.package_sha256 || "",
    securityStatus: row.security_status || "pending",
    securityScore: Number(row.security_score || 0),
    securityReport: parseJsonObject(row.security_report_json),
    ownerType: row.owner_type,
    ownerUsername: row.owner_username,
    groupId: row.group_id || "",
    author: row.author,
    status: row.status,
    reviewedBy: row.reviewed_by || "",
    reviewedAt: row.reviewed_at || "",
    rejectReason: row.reject_reason || "",
    stars: row.stars || 0,
    ratingAverage: Number(row.rating_average || 0),
    ratingCount: row.rating_count || 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function rowMarketplaceAssetVersion(row) {
  if (!row) return null;
  return {
    id: row.id,
    assetId: row.asset_id,
    versionNumber: row.version_number,
    title: row.title,
    summary: row.summary,
    body: row.body,
    status: row.status,
    submittedBy: row.submitted_by,
    submittedAt: row.submitted_at,
    reviewedBy: row.reviewed_by || "",
    reviewedAt: row.reviewed_at || "",
    rejectReason: row.reject_reason || "",
  };
}

function rowMarketplaceComment(row) {
  if (!row) return null;
  const deletedAt = row.deleted_at || "";
  return {
    id: row.id,
    assetId: row.asset_id,
    author: row.author,
    body: deletedAt ? "" : row.body,
    status: row.status,
    reviewedBy: row.reviewed_by || "",
    reviewedAt: row.reviewed_at || "",
    rejectReason: row.reject_reason || "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt,
  };
}

function rowModeration(row) {
  if (!row) return null;
  return {
    id: row.id,
    subjectType: row.subject_type,
    subjectId: row.subject_id,
    fieldName: row.field_name,
    author: row.author,
    contentText: row.content_text,
    status: row.status,
    reviewedBy: row.reviewed_by || "",
    reviewedAt: row.reviewed_at || "",
    rejectReason: row.reject_reason || "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function rowLegalDocument(row) {
  if (!row) return null;
  return {
    id: row.id,
    type: row.type,
    version: row.version,
    title: row.title,
    content: row.content,
    effectiveAt: row.effective_at,
    createdAt: row.created_at,
  };
}

function rowLegalConsent(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    documentType: row.document_type,
    documentVersion: row.document_version,
    consentedAt: row.consented_at,
    ip: row.ip || "",
    userAgent: row.user_agent || "",
    source: row.source || "",
  };
}

function rowModerationReport(row) {
  if (!row) return null;
  return {
    id: row.id,
    reporter: row.reporter || "",
    targetType: row.target_type,
    targetId: row.target_id,
    reason: row.reason,
    detail: row.detail || "",
    status: row.status,
    handledBy: row.handled_by || "",
    handledAt: row.handled_at || "",
    createdAt: row.created_at,
  };
}

function rowTakedown(row) {
  if (!row) return null;
  return {
    id: row.id,
    targetType: row.target_type,
    targetId: row.target_id,
    reason: row.reason,
    status: row.status,
    createdBy: row.created_by,
    createdAt: row.created_at,
    liftedBy: row.lifted_by || "",
    liftedAt: row.lifted_at || "",
  };
}

function rowSshKey(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    name: row.name,
    publicKey: row.public_key,
    fingerprint: row.fingerprint,
    createdAt: row.created_at,
    revokedAt: row.revoked_at || "",
  };
}

function rowReleaseRecord(row) {
  if (!row) return null;
  return {
    id: row.id,
    repoId: row.repo_id,
    tagName: row.tag_name,
    title: row.title,
    body: row.body,
    author: row.author,
    createdAt: row.created_at,
  };
}

function rowAuditLog(row) {
  if (!row) return null;
  return {
    id: row.id,
    actor: row.actor,
    action: row.action,
    scope: row.scope,
    repoId: row.repo_id,
    targetType: row.target_type,
    targetId: row.target_id,
    targetName: row.target_name,
    detail: row.detail,
    metadata: parseJsonObject(row.metadata_json),
    ip: row.ip,
    userAgent: row.user_agent,
    createdAt: row.created_at,
  };
}

function rowRepositoryWebhook(row) {
  if (!row) return null;
  return {
    id: row.id,
    repoId: row.repo_id,
    url: row.url,
    secret: row.secret || "",
    hasSecret: Boolean(row.secret),
    events: parseJsonArray(row.events_json),
    active: Boolean(row.active),
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastDeliveryAt: row.last_delivery_at || "",
  };
}

function rowOrganization(row) {
  if (!row) return null;
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description || "",
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function rowOrganizationMember(row) {
  if (!row) return null;
  return {
    id: row.id,
    orgId: row.org_id,
    username: row.username,
    role: row.role,
    createdAt: row.created_at,
  };
}

function rowOrganizationInvitation(row) {
  if (!row) return null;
  return {
    id: row.id,
    orgId: row.org_id,
    username: row.username,
    role: row.role,
    invitedBy: row.invited_by,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    respondedAt: row.responded_at || "",
  };
}

function rowTeam(row) {
  if (!row) return null;
  return {
    id: row.id,
    orgId: row.org_id,
    slug: row.slug,
    name: row.name,
    description: row.description || "",
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function rowTeamMember(row) {
  if (!row) return null;
  return {
    teamId: row.team_id,
    username: row.username,
    createdAt: row.created_at,
  };
}

function rowTeamRepository(row) {
  if (!row) return null;
  return {
    teamId: row.team_id,
    repoId: row.repo_id,
    permission: row.permission,
    addedBy: row.added_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    repo: row.owner
      ? {
          id: row.repo_id,
          owner: row.owner,
          name: row.repo_name,
          visibility: row.visibility,
          description: row.description || "",
        }
      : null,
  };
}

function rowWebhookDelivery(row) {
  if (!row) return null;
  return {
    id: row.id,
    webhookId: row.webhook_id,
    repoId: row.repo_id,
    event: row.event,
    payload: parseJsonObject(row.payload_json),
    status: row.status,
    statusCode: Number.isInteger(row.status_code) ? row.status_code : null,
    responseBody: row.response_body || "",
    error: row.error || "",
    durationMs: row.duration_ms || 0,
    createdAt: row.created_at,
    completedAt: row.completed_at || "",
  };
}

function rowNotification(row) {
  if (!row) return null;
  return {
    id: row.id,
    recipient: row.recipient,
    actor: row.actor,
    type: row.type,
    repoId: row.repo_id,
    subjectType: row.subject_type,
    subjectId: row.subject_id,
    subjectNumber: row.subject_number,
    title: row.title,
    body: row.body,
    url: row.url,
    metadata: parseJsonObject(row.metadata_json),
    dedupeKey: row.dedupe_key,
    isRead: Boolean(row.is_read),
    createdAt: row.created_at,
    readAt: row.read_at,
    archivedAt: row.archived_at || "",
  };
}

function rowNotificationPreference(row) {
  if (!row) return null;
  return {
    username: row.username,
    category: row.category,
    enabled: Boolean(row.enabled),
    updatedAt: row.updated_at,
  };
}

function rowRepositoryNotificationMute(row) {
  if (!row) return null;
  return {
    username: row.username,
    repoId: row.repo_id,
    mutedAt: row.muted_at,
    repo: row.owner
      ? {
          id: row.repo_id,
          owner: row.owner,
          name: row.repo_name,
          visibility: row.visibility,
          description: row.description || "",
        }
      : null,
  };
}

function rowIssueSubscription(row) {
  if (!row) return null;
  return {
    issueId: row.issue_id,
    username: row.username,
    reason: row.reason,
    createdAt: row.created_at,
  };
}

function rowPullRequestSubscription(row) {
  if (!row) return null;
  return {
    pullRequestId: row.pull_request_id,
    username: row.username,
    reason: row.reason,
    createdAt: row.created_at,
  };
}

function rowBranchProtection(row) {
  if (!row) return null;
  return {
    repoId: row.repo_id,
    branch: row.branch,
    blockDirectPush: Boolean(row.block_direct_push),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function rowRepositoryCollaborator(row) {
  if (!row) return null;
  return {
    id: row.id,
    repoId: row.repo_id,
    username: row.username,
    permission: row.permission,
    addedBy: row.added_by,
    createdAt: row.created_at,
  };
}

function rowRepositoryCollaboratorInvitation(row) {
  if (!row) return null;
  return {
    id: row.id,
    repoId: row.repo_id,
    username: row.username,
    permission: row.permission,
    invitedBy: row.invited_by,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    respondedAt: row.responded_at || "",
  };
}

function rowRepositoryIssueLabel(row) {
  if (!row) return null;
  return {
    id: row.id,
    repoId: row.repo_id,
    name: row.name,
    color: row.color,
    description: row.description,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function rowRepositoryIssueTemplate(row) {
  if (!row) return null;
  return {
    id: row.id,
    repoId: row.repo_id,
    title: row.title,
    type: row.type,
    body: row.body,
    labels: parseJsonArray(row.labels_json),
    assignees: parseJsonArray(row.assignees_json),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function rowSearchDocument(row) {
  if (!row) return null;
  return {
    id: row.rowid,
    type: row.type,
    repoId: row.repo_id,
    owner: row.owner,
    repoName: row.repo_name,
    path: row.path,
    title: row.title,
    body: row.body,
    url: row.url,
    ref: row.ref,
    updatedAt: row.updated_at,
  };
}

function readSql(filePath) {
  return fs.readFileSync(filePath, "utf8");
}

function migrationVersion(fileName) {
  const match = /^(\d+)_.*\.sql$/i.exec(fileName);
  return match ? Number.parseInt(match[1], 10) : null;
}

function normalizeSearchTerm(value) {
  return String(value || "")
    .normalize("NFKC")
    .trim()
    .toLowerCase();
}

function searchTermNeedles(query) {
  const terms = new Set();
  const normalized = normalizeSearchTerm(query);
  const matches = normalized.matchAll(/[\p{Script=Han}]+/gu);
  for (const match of matches) {
    const sequence = match[0];
    if (sequence.length < 2) continue;
    if (sequence.length === 2) {
      terms.add(sequence);
      continue;
    }
    for (let index = 0; index <= sequence.length - 2; index += 1) {
      terms.add(sequence.slice(index, index + 2));
      if (terms.size >= 12) break;
    }
    if (terms.size >= 12) break;
  }
  return {
    terms: [...terms],
    minimum: terms.size,
  };
}

function searchDocumentTerms(document) {
  const source = normalizeSearchTerm(
    [
      document.owner,
      document.repoName,
      document.path,
      document.title,
      document.body,
      document.ref,
    ].join("\n")
  );
  const terms = new Set();
  const maxTerms = Number.parseInt(process.env.ZHUA_SEARCH_TERM_LIMIT || "400", 10);
  const termLimit = Number.isFinite(maxTerms) && maxTerms > 0 ? maxTerms : 400;

  for (const match of source.matchAll(/[\p{Script=Han}]+/gu)) {
    const sequence = match[0];
    if (sequence.length < 2) continue;
    if (sequence.length <= 6) terms.add(sequence);
    const maxGram = Math.min(4, sequence.length);
    for (let size = 2; size <= maxGram; size += 1) {
      for (let index = 0; index <= sequence.length - size; index += 1) {
        terms.add(sequence.slice(index, index + size));
        if (terms.size >= termLimit) return [...terms];
      }
    }
  }

  return [...terms];
}

function searchMatchQuery(query) {
  const terms = String(query || "")
    .trim()
    .split(/\s+/)
    .map((term) => term.replace(/"/g, '""'))
    .filter(Boolean)
    .slice(0, 8);
  return terms.map((term) => `"${term}"`).join(" ");
}

function searchCondition(query) {
  const match = searchMatchQuery(query);
  const needles = searchTermNeedles(query);
  if (!match && !needles.terms.length) {
    return { sql: "", values: [], directMatch: false };
  }
  if (!needles.terms.length) {
    return { sql: "search_index MATCH ?", values: [match], directMatch: true };
  }

  const parts = [];
  const values = [];
  if (match) {
    parts.push("rowid IN (SELECT rowid FROM search_index WHERE search_index MATCH ?)");
    values.push(match);
  }
  parts.push(
    `rowid IN (
      SELECT search_rowid
      FROM search_terms
      WHERE term IN (${needles.terms.map(() => "?").join(", ")})
      GROUP BY search_rowid
      HAVING COUNT(DISTINCT term) >= ?
    )`
  );
  values.push(...needles.terms, needles.minimum);
  return {
    sql: `(${parts.join(" OR ")})`,
    values,
    directMatch: false,
  };
}

class ZhuaDatabase {
  constructor(dbPath = DEFAULT_DB_PATH) {
    this.path = dbPath;
    this.db = new DatabaseSync(dbPath);
    this.db.exec("PRAGMA foreign_keys = ON");
    this.db.exec("PRAGMA busy_timeout = 5000");
    this.migrateSchema();
  }

  close() {
    this.db.close();
  }

  transaction(callback) {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = callback();
      this.db.exec("COMMIT");
      return result;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  getSchemaVersion() {
    if (!this.tableExists("schema_meta")) return "";
    return this.db.prepare("SELECT value FROM schema_meta WHERE key = ?").get("schema_version")?.value || "";
  }

  tableExists(name) {
    return Boolean(this.db.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = ?").get(name));
  }

  migrateSchema() {
    if (!fs.existsSync(SCHEMA_PATH)) {
      throw new Error(`Missing SQLite schema file: ${SCHEMA_PATH}`);
    }

    if (!this.tableExists("schema_meta")) {
      const existingTables = this.db
        .prepare("SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
        .all();
      if (existingTables.length) {
        throw new Error("SQLite database has application tables but no schema_meta. Back it up and migrate it explicitly.");
      }
      this.db.exec(readSql(SCHEMA_PATH));
    }

    let currentVersion = Number.parseInt(this.getSchemaVersion(), 10);
    if (!Number.isFinite(currentVersion)) {
      throw new Error("SQLite schema_meta is missing schema_version.");
    }

    const migrations = fs.existsSync(MIGRATIONS_DIR)
      ? fs
          .readdirSync(MIGRATIONS_DIR)
          .map((fileName) => ({
            fileName,
            filePath: path.join(MIGRATIONS_DIR, fileName),
            version: migrationVersion(fileName),
          }))
          .filter((migration) => Number.isInteger(migration.version))
          .sort((left, right) => left.version - right.version)
      : [];

    for (const migration of migrations) {
      if (migration.version <= currentVersion) continue;
      const sql = readSql(migration.filePath);
      const disableForeignKeys = sql.includes("-- zhua:disable-foreign-keys");
      if (disableForeignKeys) this.db.exec("PRAGMA foreign_keys = OFF");
      try {
        this.transaction(() => {
          this.db.exec(sql);
        });
      } finally {
        if (disableForeignKeys) this.db.exec("PRAGMA foreign_keys = ON");
      }
      currentVersion = Number.parseInt(this.getSchemaVersion(), 10);
      if (!Number.isFinite(currentVersion) || currentVersion < migration.version) {
        throw new Error(`Migration ${migration.fileName} did not advance schema_version.`);
      }
    }
  }

  createCaptchaChallenge(challenge) {
    const id = challenge.id || randomId("cap");
    this.db
      .prepare(
        `INSERT INTO captcha_challenges(id, kind, question, answer_hash, ip, username, created_at, expires_at, used_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        challenge.kind || "login",
        challenge.question,
        challenge.answerHash,
        challenge.ip || "",
        challenge.username || "",
        challenge.createdAt,
        challenge.expiresAt,
        challenge.usedAt || null
      );
    return this.db.prepare("SELECT * FROM captcha_challenges WHERE id = ?").get(id);
  }

  getCaptchaChallenge(id) {
    return this.db.prepare("SELECT * FROM captcha_challenges WHERE id = ?").get(id);
  }

  markCaptchaUsed(id, usedAt) {
    return this.db.prepare("UPDATE captcha_challenges SET used_at = ? WHERE id = ? AND used_at IS NULL").run(usedAt, id).changes;
  }

  pruneCaptchaChallenges(nowIso) {
    return this.db.prepare("DELETE FROM captcha_challenges WHERE expires_at <= ? OR used_at IS NOT NULL").run(nowIso).changes;
  }

  createSmsAttempt(attempt) {
    const id = attempt.id || randomId("sms");
    this.db
      .prepare(
        `INSERT INTO sms_send_attempts(id, phone, ip, purpose, status, reason, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(id, attempt.phone, attempt.ip || "", attempt.purpose || "login", attempt.status || "accepted", attempt.reason || "", attempt.createdAt);
    return this.db.prepare("SELECT * FROM sms_send_attempts WHERE id = ?").get(id);
  }

  countSmsAttempts(options = {}) {
    const where = [];
    const values = [];
    if (options.phone) {
      where.push("phone = ?");
      values.push(options.phone);
    }
    if (options.ip) {
      where.push("ip = ?");
      values.push(options.ip);
    }
    if (options.status) {
      where.push("status = ?");
      values.push(options.status);
    }
    if (options.excludeReason) {
      where.push("(reason IS NULL OR reason != ?)");
      values.push(options.excludeReason);
    }
    if (options.since) {
      where.push("created_at >= ?");
      values.push(options.since);
    }
    const clause = where.length ? ` WHERE ${where.join(" AND ")}` : "";
    return this.db.prepare(`SELECT COUNT(*) AS total FROM sms_send_attempts${clause}`).get(...values)?.total || 0;
  }

  createSmsCode(code) {
    const id = code.id || randomId("smsc");
    this.db
      .prepare(
        `INSERT INTO sms_codes(id, phone, purpose, code_hash, ip, created_at, expires_at, used_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        code.phone,
        code.purpose || "login",
        code.codeHash,
        code.ip || "",
        code.createdAt,
        code.expiresAt,
        code.usedAt || null
      );
    return this.db.prepare("SELECT * FROM sms_codes WHERE id = ?").get(id);
  }

  getLatestSmsCode(phone, purpose = "login") {
    return this.db
      .prepare(
        `SELECT *
         FROM sms_codes
         WHERE phone = ? AND purpose = ? AND used_at IS NULL
         ORDER BY created_at DESC
         LIMIT 1`
      )
      .get(phone, purpose || "login");
  }

  markSmsCodeUsed(id, usedAt) {
    return this.db.prepare("UPDATE sms_codes SET used_at = ? WHERE id = ? AND used_at IS NULL").run(usedAt, id).changes;
  }

  expireSmsCodes(phone, purpose, usedAt) {
    return this.db
      .prepare("UPDATE sms_codes SET used_at = ? WHERE phone = ? AND purpose = ? AND used_at IS NULL")
      .run(usedAt, phone, purpose || "login").changes;
  }

  pruneSmsCodes(nowIso) {
    return this.db.prepare("DELETE FROM sms_codes WHERE expires_at <= ? OR used_at IS NOT NULL").run(nowIso).changes;
  }

  createModerationRecord(record) {
    const id = record.id || randomId("mod");
    const timestamp = record.updatedAt || record.createdAt;
    this.db
      .prepare(
        `INSERT INTO content_moderation(
          id, subject_type, subject_id, field_name, author, content_text, status,
          reviewed_by, reviewed_at, reject_reason, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        record.subjectType,
        record.subjectId,
        record.fieldName || "",
        record.author || "",
        record.contentText || "",
        record.status || "pending",
        record.reviewedBy || "",
        record.reviewedAt || null,
        record.rejectReason || "",
        record.createdAt,
        timestamp
      );
    return rowModeration(this.db.prepare("SELECT * FROM content_moderation WHERE id = ?").get(id));
  }

  updateModerationRecord(id, changes) {
    const sets = [];
    const values = [];
    const add = (key, column, value = changes[key]) => {
      if (Object.hasOwn(changes, key)) {
        sets.push(`${column} = ?`);
        values.push(value);
      }
    };
    add("status", "status");
    add("reviewedBy", "reviewed_by");
    add("reviewedAt", "reviewed_at");
    add("rejectReason", "reject_reason");
    add("updatedAt", "updated_at");
    if (!sets.length) return rowModeration(this.db.prepare("SELECT * FROM content_moderation WHERE id = ?").get(id));
    values.push(id);
    this.db.prepare(`UPDATE content_moderation SET ${sets.join(", ")} WHERE id = ?`).run(...values);
    return rowModeration(this.db.prepare("SELECT * FROM content_moderation WHERE id = ?").get(id));
  }

  getModerationRecord(id) {
    return rowModeration(this.db.prepare("SELECT * FROM content_moderation WHERE id = ?").get(id));
  }

  queryModerationRecords(options = {}) {
    const { page, pageSize, offset } = pagination(options);
    const where = [];
    const values = [];
    if (options.status) {
      where.push("status = ?");
      values.push(options.status);
    }
    if (options.subjectType) {
      where.push("subject_type = ?");
      values.push(options.subjectType);
    }
    const clause = where.length ? ` WHERE ${where.join(" AND ")}` : "";
    const total = this.db.prepare(`SELECT COUNT(*) AS total FROM content_moderation${clause}`).get(...values)?.total || 0;
    return {
      moderation: this.db
        .prepare(`SELECT * FROM content_moderation${clause} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
        .all(...values, pageSize, offset)
        .map(rowModeration),
      pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
    };
  }

  getModerationSummary() {
    const groupedCounts = (table, column, where = "") => {
      const rows = this.db.prepare(`SELECT ${column} AS key, COUNT(*) AS total FROM ${table}${where} GROUP BY ${column}`).all();
      return Object.fromEntries(rows.map((row) => [row.key || "", row.total || 0]));
    };
    return {
      moderationByStatus: groupedCounts("content_moderation", "status"),
      moderationBySubject: groupedCounts("content_moderation", "subject_type"),
      reportsByStatus: groupedCounts("moderation_reports", "status"),
      takedownsByStatus: groupedCounts("takedowns", "status"),
    };
  }

  upsertLegalDocument(document) {
    const id = document.id || `legal_${document.type}_${document.version}`.replace(/[^a-zA-Z0-9_-]/g, "_");
    this.db
      .prepare(
        `INSERT INTO legal_documents(id, type, version, title, content, effective_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(type, version) DO UPDATE SET
           title = excluded.title,
           content = excluded.content,
           effective_at = excluded.effective_at`
      )
      .run(
        id,
        document.type,
        document.version,
        document.title || "",
        document.content || "",
        document.effectiveAt || document.createdAt,
        document.createdAt
      );
    return this.getLegalDocument(document.type, document.version);
  }

  getLegalDocument(type, version = "") {
    if (version) {
      return rowLegalDocument(this.db.prepare("SELECT * FROM legal_documents WHERE type = ? AND version = ?").get(type, version));
    }
    return rowLegalDocument(
      this.db
        .prepare("SELECT * FROM legal_documents WHERE type = ? ORDER BY effective_at DESC, created_at DESC LIMIT 1")
        .get(type)
    );
  }

  listLegalDocuments(options = {}) {
    const where = [];
    const values = [];
    if (options.type) {
      where.push("type = ?");
      values.push(options.type);
    }
    const clause = where.length ? ` WHERE ${where.join(" AND ")}` : "";
    return this.db
      .prepare(`SELECT * FROM legal_documents${clause} ORDER BY type, effective_at DESC, created_at DESC`)
      .all(...values)
      .map(rowLegalDocument);
  }

  createLegalConsent(consent) {
    const id = consent.id || randomId("lc");
    this.db
      .prepare(
        `INSERT OR IGNORE INTO user_legal_consents(
          id, username, document_type, document_version, consented_at, ip, user_agent, source
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        consent.username,
        consent.documentType,
        consent.documentVersion,
        consent.consentedAt,
        consent.ip || "",
        consent.userAgent || "",
        consent.source || ""
      );
    return this.getLegalConsent(consent.username, consent.documentType, consent.documentVersion);
  }

  getLegalConsent(username, documentType, documentVersion) {
    return rowLegalConsent(
      this.db
        .prepare(
          `SELECT *
           FROM user_legal_consents
           WHERE lower(username) = lower(?) AND document_type = ? AND document_version = ?
           LIMIT 1`
        )
        .get(username, documentType, documentVersion)
    );
  }

  hasLegalConsent(username, documentType, documentVersion) {
    return Boolean(this.getLegalConsent(username, documentType, documentVersion));
  }

  listUserLegalConsents(username) {
    return this.db
      .prepare("SELECT * FROM user_legal_consents WHERE lower(username) = lower(?) ORDER BY consented_at DESC")
      .all(username)
      .map(rowLegalConsent);
  }

  createModerationReport(report) {
    const id = report.id || randomId("mr");
    this.db
      .prepare(
        `INSERT INTO moderation_reports(
          id, reporter, target_type, target_id, reason, detail, status, handled_by, handled_at, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        report.reporter || "",
        report.targetType,
        report.targetId,
        report.reason,
        report.detail || "",
        report.status || "pending",
        report.handledBy || "",
        report.handledAt || null,
        report.createdAt
      );
    return this.getModerationReport(id);
  }

  getModerationReport(id) {
    return rowModerationReport(this.db.prepare("SELECT * FROM moderation_reports WHERE id = ?").get(id));
  }

  queryModerationReports(options = {}) {
    const { page, pageSize, offset } = pagination(options);
    const where = [];
    const values = [];
    if (options.status && options.status !== "all") {
      where.push("status = ?");
      values.push(options.status);
    }
    if (options.targetType) {
      where.push("target_type = ?");
      values.push(options.targetType);
    }
    if (options.targetId) {
      where.push("target_id = ?");
      values.push(options.targetId);
    }
    const clause = where.length ? ` WHERE ${where.join(" AND ")}` : "";
    const total = this.db.prepare(`SELECT COUNT(*) AS total FROM moderation_reports${clause}`).get(...values)?.total || 0;
    return {
      reports: this.db
        .prepare(`SELECT * FROM moderation_reports${clause} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
        .all(...values, pageSize, offset)
        .map(rowModerationReport),
      pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
    };
  }

  updateModerationReport(id, changes = {}) {
    const sets = [];
    const values = [];
    const add = (key, column, value = changes[key]) => {
      if (Object.hasOwn(changes, key)) {
        sets.push(`${column} = ?`);
        values.push(value);
      }
    };
    add("status", "status");
    add("handledBy", "handled_by");
    add("handledAt", "handled_at");
    if (!sets.length) return this.getModerationReport(id);
    values.push(id);
    this.db.prepare(`UPDATE moderation_reports SET ${sets.join(", ")} WHERE id = ?`).run(...values);
    return this.getModerationReport(id);
  }

  createTakedown(takedown) {
    const id = takedown.id || randomId("td");
    this.db
      .prepare(
        `INSERT INTO takedowns(
          id, target_type, target_id, reason, status, created_by, created_at, lifted_by, lifted_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        takedown.targetType,
        takedown.targetId,
        takedown.reason,
        takedown.status || "active",
        takedown.createdBy || "",
        takedown.createdAt,
        takedown.liftedBy || "",
        takedown.liftedAt || null
      );
    return this.getTakedown(id);
  }

  getTakedown(id) {
    return rowTakedown(this.db.prepare("SELECT * FROM takedowns WHERE id = ?").get(id));
  }

  getActiveTakedown(targetType, targetId) {
    return rowTakedown(
      this.db
        .prepare(
          `SELECT *
           FROM takedowns
           WHERE target_type = ? AND target_id = ? AND status = 'active'
           ORDER BY created_at DESC
           LIMIT 1`
        )
        .get(targetType, targetId)
    );
  }

  queryTakedowns(options = {}) {
    const { page, pageSize, offset } = pagination(options);
    const where = [];
    const values = [];
    if (options.status && options.status !== "all") {
      where.push("status = ?");
      values.push(options.status);
    }
    if (options.targetType) {
      where.push("target_type = ?");
      values.push(options.targetType);
    }
    if (options.targetId) {
      where.push("target_id = ?");
      values.push(options.targetId);
    }
    const clause = where.length ? ` WHERE ${where.join(" AND ")}` : "";
    const total = this.db.prepare(`SELECT COUNT(*) AS total FROM takedowns${clause}`).get(...values)?.total || 0;
    return {
      takedowns: this.db
        .prepare(`SELECT * FROM takedowns${clause} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
        .all(...values, pageSize, offset)
        .map(rowTakedown),
      pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
    };
  }

  liftTakedown(id, liftedBy, liftedAt) {
    this.db
      .prepare("UPDATE takedowns SET status = 'lifted', lifted_by = ?, lifted_at = ? WHERE id = ? AND status = 'active'")
      .run(liftedBy || "", liftedAt, id);
    return this.getTakedown(id);
  }

  getMeta() {
    const meta = {};
    const rows = this.db.prepare("SELECT key, value FROM schema_meta WHERE key LIKE 'meta.%'").all();
    for (const row of rows) {
      meta[row.key.slice("meta.".length)] = row.value;
    }
    return meta;
  }

  getSearchIndexMeta(repoId) {
    return this.db.prepare("SELECT * FROM search_index_meta WHERE repo_id = ?").get(repoId) || null;
  }

  replaceSearchDocuments(repoId, repoUpdatedAt, documents = []) {
    return this.transaction(() => {
      this.db.prepare("DELETE FROM search_index WHERE repo_id = ?").run(repoId);
      this.db.prepare("DELETE FROM search_terms WHERE repo_id = ?").run(repoId);
      const statement = this.db.prepare(
        `INSERT INTO search_index(type, repo_id, owner, repo_name, path, title, body, url, ref, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const termStatement = this.db.prepare(
        `INSERT OR IGNORE INTO search_terms(search_rowid, repo_id, type, term, created_at)
         VALUES (?, ?, ?, ?, ?)`
      );
      const indexedAt = new Date().toISOString();
      for (const document of documents) {
        const result = statement.run(
          document.type,
          document.repoId,
          document.owner,
          document.repoName,
          document.path || "",
          document.title || "",
          document.body || "",
          document.url || "",
          document.ref || "",
          document.updatedAt || repoUpdatedAt || ""
        );
        const searchRowId = Number(result.lastInsertRowid || this.db.prepare("SELECT last_insert_rowid() AS id").get().id);
        for (const term of searchDocumentTerms(document)) {
          termStatement.run(searchRowId, document.repoId, document.type, term, indexedAt);
        }
      }
      this.db
        .prepare(
          `INSERT INTO search_index_meta(repo_id, repo_updated_at, indexed_at, document_count)
           VALUES (?, ?, ?, ?)
           ON CONFLICT(repo_id) DO UPDATE SET
             repo_updated_at = excluded.repo_updated_at,
             indexed_at = excluded.indexed_at,
             document_count = excluded.document_count`
        )
        .run(repoId, repoUpdatedAt || "", indexedAt, documents.length);
      return documents.length;
    });
  }

  deleteSearchDocumentsForRepo(repoId) {
    return this.transaction(() => {
      this.db.prepare("DELETE FROM search_index WHERE repo_id = ?").run(repoId);
      this.db.prepare("DELETE FROM search_terms WHERE repo_id = ?").run(repoId);
      this.db.prepare("DELETE FROM search_index_meta WHERE repo_id = ?").run(repoId);
    });
  }

  searchDocuments(options = {}) {
    const { page, pageSize, offset } = pagination(options);
    const query = String(options.query || "").trim();
    const condition = searchCondition(query);
    const repoIds = Array.isArray(options.repoIds) ? options.repoIds.filter(Boolean) : [];
    if (!repoIds.length) {
      return {
        results: [],
        pagination: { page, pageSize, total: 0, totalPages: 1 },
        counts: { all: 0, repository: 0, code: 0, issue: 0, pull: 0 },
      };
    }

    const where = [];
    const values = [];
    if (condition.sql) {
      where.push(condition.sql);
      values.push(...condition.values);
    }
    if (options.type && options.type !== "all") {
      where.push("type = ?");
      values.push(options.type);
    }
    where.push(`repo_id IN (${repoIds.map(() => "?").join(", ")})`);
    values.push(...repoIds);

    const whereSql = `WHERE ${where.join(" AND ")}`;
    const orderSql = condition.directMatch ? "ORDER BY bm25(search_index), updated_at DESC" : "ORDER BY updated_at DESC";
    const total = this.db.prepare(`SELECT COUNT(*) AS total FROM search_index ${whereSql}`).get(...values)?.total || 0;
    const rows = this.db
      .prepare(`SELECT rowid, * FROM search_index ${whereSql} ${orderSql} LIMIT ? OFFSET ?`)
      .all(...values, pageSize, offset)
      .map(rowSearchDocument);

    const countWhere = [];
    const countValues = [];
    if (condition.sql) {
      countWhere.push(condition.sql);
      countValues.push(...condition.values);
    }
    countWhere.push(`repo_id IN (${repoIds.map(() => "?").join(", ")})`);
    countValues.push(...repoIds);
    const countRows = this.db
      .prepare(`SELECT type, COUNT(*) AS total FROM search_index WHERE ${countWhere.join(" AND ")} GROUP BY type`)
      .all(...countValues);
    const counts = { all: 0, repository: 0, code: 0, issue: 0, pull: 0 };
    for (const row of countRows) {
      counts[row.type] = row.total || 0;
      counts.all += row.total || 0;
    }

    return {
      results: rows,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
      counts,
    };
  }

  activityWhere(options = {}) {
    const where = [];
    const values = [];
    const repoIds = Array.isArray(options.repoIds) ? options.repoIds.filter(Boolean) : [];
    if (repoIds.length) {
      where.push(`repo_id IN (${repoIds.map(() => "?").join(", ")})`);
      values.push(...repoIds);
    } else if (Object.hasOwn(options, "repoIds")) {
      where.push("1 = 0");
    }
    if (options.repoId) {
      where.push("repo_id = ?");
      values.push(options.repoId);
    }
    if (options.eventType) {
      where.push("event_type = ?");
      values.push(options.eventType);
    }
    if (options.actor) {
      where.push("lower(actor) = lower(?)");
      values.push(options.actor);
    }
    if (options.q) {
      const q = likeValue(options.q);
      where.push("(lower(actor) LIKE ? OR lower(action) LIKE ? OR lower(target) LIKE ? OR lower(detail) LIKE ? OR lower(event_type) LIKE ?)");
      values.push(q, q, q, q, q);
    }
    return { where: where.length ? ` WHERE ${where.join(" AND ")}` : "", values };
  }

  listActivities(options = {}) {
    const { where, values } = this.activityWhere(options);
    const limit = positiveInt(options.limit, 20, 100);
    values.push(limit);
    return this.db
      .prepare(`SELECT * FROM activities${where} ORDER BY created_at DESC LIMIT ?`)
      .all(...values)
      .map(rowActivity);
  }

  countActivities(options = {}) {
    const { where, values } = this.activityWhere(options);
    return this.db.prepare(`SELECT COUNT(*) AS total FROM activities${where}`).get(...values)?.total || 0;
  }

  queryActivities(options = {}) {
    const { page, pageSize, offset } = pagination(options);
    const { where, values } = this.activityWhere(options);
    const total = this.countActivities(options);
    return {
      activities: this.db
        .prepare(`SELECT * FROM activities${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
        .all(...values, pageSize, offset)
        .map(rowActivity),
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    };
  }

  createActivity(activity) {
    const id = activity.id || randomId("a");
    this.db
      .prepare(
        `INSERT INTO activities(
          id, actor, action, target, detail, event_type, repo_id,
          subject_type, subject_id, subject_number, url, created_at
        )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        activity.actor || "",
        activity.action || "",
        activity.target || "",
        activity.detail || "",
        activity.eventType || "general",
        activity.repoId || null,
        activity.subjectType || "",
        activity.subjectId || "",
        Number.isInteger(activity.subjectNumber) ? activity.subjectNumber : null,
        activity.url || "",
        activity.createdAt
      );
    return rowActivity(this.db.prepare("SELECT * FROM activities WHERE id = ?").get(id));
  }

  deleteActivitiesByTarget(target) {
    return this.db.prepare("DELETE FROM activities WHERE target = ?").run(target).changes;
  }

  commitActivityWhere(options = {}) {
    const where = [];
    const values = [];
    const repoIds = Array.isArray(options.repoIds) ? options.repoIds.filter(Boolean) : [];
    if (repoIds.length) {
      where.push(`repo_id IN (${repoIds.map(() => "?").join(", ")})`);
      values.push(...repoIds);
    } else if (Object.hasOwn(options, "repoIds")) {
      where.push("1 = 0");
    }
    if (options.repoId) {
      where.push("repo_id = ?");
      values.push(options.repoId);
    }
    if (options.branch) {
      where.push("branch = ?");
      values.push(options.branch);
    }
    if (options.author) {
      where.push("(lower(author) = lower(?) OR lower(actor) = lower(?))");
      values.push(options.author, options.author);
    }
    if (options.q) {
      const q = likeValue(options.q);
      where.push("(lower(message) LIKE ? OR lower(commit_hash) LIKE ? OR lower(branch) LIKE ?)");
      values.push(q, q, q);
    }
    return { where: where.length ? ` WHERE ${where.join(" AND ")}` : "", values };
  }

  listCommitActivities(options = {}) {
    const { where, values } = this.commitActivityWhere(options);
    const limit = positiveInt(options.limit, 20, 100);
    values.push(limit);
    return this.db
      .prepare(`SELECT * FROM commit_activities${where} ORDER BY pushed_at DESC, committed_at DESC LIMIT ?`)
      .all(...values)
      .map(rowCommitActivity);
  }

  countCommitActivities(options = {}) {
    const { where, values } = this.commitActivityWhere(options);
    return this.db.prepare(`SELECT COUNT(*) AS total FROM commit_activities${where}`).get(...values)?.total || 0;
  }

  queryCommitActivities(options = {}) {
    const { page, pageSize, offset } = pagination(options);
    const { where, values } = this.commitActivityWhere(options);
    const total = this.countCommitActivities(options);
    return {
      commitActivities: this.db
        .prepare(`SELECT * FROM commit_activities${where} ORDER BY pushed_at DESC, committed_at DESC LIMIT ? OFFSET ?`)
        .all(...values, pageSize, offset)
        .map(rowCommitActivity),
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    };
  }

  listCommitActivityBranches(options = {}) {
    const { where, values } = this.commitActivityWhere({ ...options, branch: "", author: "", q: "" });
    return this.db
      .prepare(`SELECT DISTINCT branch FROM commit_activities${where} ORDER BY branch`)
      .all(...values)
      .map((row) => row.branch)
      .filter(Boolean);
  }

  listCommitActivityAuthors(options = {}) {
    const { where, values } = this.commitActivityWhere({ ...options, branch: "", author: "", q: "" });
    return this.db
      .prepare(`SELECT DISTINCT author FROM commit_activities${where} ORDER BY author`)
      .all(...values)
      .map((row) => row.author)
      .filter(Boolean);
  }

  listRefActivityBranches(options = {}) {
    const { where, values } = this.refActivityWhere({ ...options, branch: "", author: "", q: "" });
    return this.db
      .prepare(`SELECT DISTINCT branch FROM ref_activities${where} ORDER BY branch`)
      .all(...values)
      .map((row) => row.branch)
      .filter(Boolean);
  }

  listRefActivityActors(options = {}) {
    const { where, values } = this.refActivityWhere({ ...options, branch: "", author: "", q: "" });
    return this.db
      .prepare(`SELECT DISTINCT actor FROM ref_activities${where} ORDER BY actor`)
      .all(...values)
      .map((row) => row.actor)
      .filter(Boolean);
  }

  upsertCommitActivity(commitActivity) {
    const id = commitActivity.id || randomId("ca");
    this.db
      .prepare(
        `INSERT INTO commit_activities(id, repo_id, actor, branch, commit_hash, author, message, committed_at, pushed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(repo_id, commit_hash) DO UPDATE SET
           actor = excluded.actor,
           branch = excluded.branch,
           author = excluded.author,
           message = excluded.message,
           committed_at = excluded.committed_at,
           pushed_at = excluded.pushed_at`
      )
      .run(
        id,
        commitActivity.repoId,
        commitActivity.actor || "",
        commitActivity.branch || "",
        commitActivity.commitHash,
        commitActivity.author || "",
        commitActivity.message || "",
        commitActivity.committedAt || "",
        commitActivity.pushedAt
      );
    return rowCommitActivity(
      this.db.prepare("SELECT * FROM commit_activities WHERE repo_id = ? AND commit_hash = ?").get(commitActivity.repoId, commitActivity.commitHash)
    );
  }

  upsertCommitActivities(commitActivities) {
    return this.transaction(() => commitActivities.map((commitActivity) => this.upsertCommitActivity(commitActivity)));
  }

  refActivityWhere(options = {}) {
    const where = [];
    const values = [];
    const repoIds = Array.isArray(options.repoIds) ? options.repoIds.filter(Boolean) : [];
    if (repoIds.length) {
      where.push(`repo_id IN (${repoIds.map(() => "?").join(", ")})`);
      values.push(...repoIds);
    } else if (Object.hasOwn(options, "repoIds")) {
      where.push("1 = 0");
    }
    if (options.repoId) {
      where.push("repo_id = ?");
      values.push(options.repoId);
    }
    if (options.branch) {
      where.push("branch = ?");
      values.push(options.branch);
    }
    if (options.author) {
      where.push("lower(actor) = lower(?)");
      values.push(options.author);
    }
    if (options.q) {
      const q = likeValue(options.q);
      where.push("(lower(ref_name) LIKE ? OR lower(branch) LIKE ? OR lower(old_hash) LIKE ? OR lower(new_hash) LIKE ? OR lower(change_type) LIKE ?)");
      values.push(q, q, q, q, q);
    }
    return { where: where.length ? ` WHERE ${where.join(" AND ")}` : "", values };
  }

  listRefActivities(options = {}) {
    const { where, values } = this.refActivityWhere(options);
    const limit = positiveInt(options.limit, 20, 100);
    values.push(limit);
    return this.db
      .prepare(`SELECT * FROM ref_activities${where} ORDER BY created_at DESC LIMIT ?`)
      .all(...values)
      .map(rowRefActivity);
  }

  createRefActivity(refActivity) {
    const id = refActivity.id || randomId("ra");
    this.db
      .prepare(
        `INSERT INTO ref_activities(id, repo_id, actor, ref_name, branch, old_hash, new_hash, change_type, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        refActivity.repoId,
        refActivity.actor || "",
        refActivity.refName || "",
        refActivity.branch || "",
        refActivity.oldHash || "",
        refActivity.newHash || "",
        refActivity.changeType || "update",
        refActivity.createdAt
      );
    return rowRefActivity(this.db.prepare("SELECT * FROM ref_activities WHERE id = ?").get(id));
  }

  createRefActivities(refActivities) {
    return this.transaction(() => refActivities.map((refActivity) => this.createRefActivity(refActivity)));
  }

  auditLogWhere(options = {}) {
    const where = [];
    const values = [];
    if (options.actor) {
      where.push("lower(actor) = lower(?)");
      values.push(options.actor);
    }
    if (options.repoId) {
      where.push("repo_id = ?");
      values.push(options.repoId);
    }
    if (options.scope && options.scope !== "all") {
      where.push("scope = ?");
      values.push(options.scope);
    }
    if (options.q) {
      const q = likeValue(options.q);
      where.push("(lower(action) LIKE ? OR lower(target_name) LIKE ? OR lower(detail) LIKE ?)");
      values.push(q, q, q);
    }
    return { where: where.length ? ` WHERE ${where.join(" AND ")}` : "", values };
  }

  createAuditLog(log) {
    const id = log.id || randomId("al");
    this.db
      .prepare(
        `INSERT INTO audit_logs(id, actor, action, scope, repo_id, target_type, target_id, target_name, detail, metadata_json, ip, user_agent, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        log.actor || "",
        log.action,
        log.scope || "system",
        log.repoId || null,
        log.targetType || "",
        log.targetId || "",
        log.targetName || "",
        log.detail || "",
        JSON.stringify(log.metadata && typeof log.metadata === "object" ? log.metadata : {}),
        log.ip || "",
        log.userAgent || "",
        log.createdAt
      );
    return rowAuditLog(this.db.prepare("SELECT * FROM audit_logs WHERE id = ?").get(id));
  }

  queryAuditLogs(options = {}) {
    const { page, pageSize, offset } = pagination(options);
    const { where, values } = this.auditLogWhere(options);
    const total = this.db.prepare(`SELECT COUNT(*) AS total FROM audit_logs${where}`).get(...values)?.total || 0;
    return {
      auditLogs: this.db
        .prepare(`SELECT * FROM audit_logs${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
        .all(...values, pageSize, offset)
        .map(rowAuditLog),
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    };
  }

  listRepositoryWebhooks(repoId, options = {}) {
    const where = ["repo_id = ?"];
    const values = [repoId];
    if (Object.hasOwn(options, "active")) {
      where.push("active = ?");
      values.push(options.active ? 1 : 0);
    }
    const rows = this.db
      .prepare(`SELECT * FROM repository_webhooks WHERE ${where.join(" AND ")} ORDER BY updated_at DESC`)
      .all(...values)
      .map(rowRepositoryWebhook);
    if (!options.event) return rows;
    return rows.filter((webhook) => webhook.events.includes(options.event));
  }

  getRepositoryWebhook(repoId, id) {
    return rowRepositoryWebhook(this.db.prepare("SELECT * FROM repository_webhooks WHERE repo_id = ? AND id = ?").get(repoId, id));
  }

  createRepositoryWebhook(webhook) {
    const id = webhook.id || randomId("wh");
    this.db
      .prepare(
        `INSERT INTO repository_webhooks(id, repo_id, url, secret, events_json, active, created_by, created_at, updated_at, last_delivery_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        webhook.repoId,
        webhook.url,
        webhook.secret || "",
        jsonArray(webhook.events || ["push"]),
        webhook.active === false ? 0 : 1,
        webhook.createdBy || "",
        webhook.createdAt,
        webhook.updatedAt || webhook.createdAt,
        webhook.lastDeliveryAt || ""
      );
    return this.getRepositoryWebhook(webhook.repoId, id);
  }

  updateRepositoryWebhook(repoId, id, changes = {}) {
    const sets = [];
    const values = [];
    const add = (key, column, value = changes[key]) => {
      if (Object.hasOwn(changes, key)) {
        sets.push(`${column} = ?`);
        values.push(value);
      }
    };
    add("url", "url");
    add("secret", "secret");
    add("events", "events_json", jsonArray(changes.events));
    add("active", "active", changes.active ? 1 : 0);
    add("updatedAt", "updated_at");
    add("lastDeliveryAt", "last_delivery_at");
    if (!sets.length) return this.getRepositoryWebhook(repoId, id);
    values.push(repoId, id);
    this.db.prepare(`UPDATE repository_webhooks SET ${sets.join(", ")} WHERE repo_id = ? AND id = ?`).run(...values);
    return this.getRepositoryWebhook(repoId, id);
  }

  deleteRepositoryWebhook(repoId, id) {
    return this.db.prepare("DELETE FROM repository_webhooks WHERE repo_id = ? AND id = ?").run(repoId, id).changes;
  }

  listWebhookDeliveries(repoId, options = {}) {
    const where = ["repo_id = ?"];
    const values = [repoId];
    if (options.webhookId) {
      where.push("webhook_id = ?");
      values.push(options.webhookId);
    }
    const limit = positiveInt(options.limit, 20, 100);
    values.push(limit);
    return this.db
      .prepare(`SELECT * FROM webhook_deliveries WHERE ${where.join(" AND ")} ORDER BY created_at DESC LIMIT ?`)
      .all(...values)
      .map(rowWebhookDelivery);
  }

  createWebhookDelivery(delivery) {
    const id = delivery.id || randomId("whd");
    this.db
      .prepare(
        `INSERT INTO webhook_deliveries(
          id, webhook_id, repo_id, event, payload_json, status, status_code,
          response_body, error, duration_ms, created_at, completed_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        delivery.webhookId,
        delivery.repoId,
        delivery.event,
        JSON.stringify(delivery.payload && typeof delivery.payload === "object" ? delivery.payload : {}),
        delivery.status || "pending",
        Number.isInteger(delivery.statusCode) ? delivery.statusCode : null,
        delivery.responseBody || "",
        delivery.error || "",
        delivery.durationMs || 0,
        delivery.createdAt,
        delivery.completedAt || ""
      );
    return rowWebhookDelivery(this.db.prepare("SELECT * FROM webhook_deliveries WHERE id = ?").get(id));
  }

  updateWebhookDelivery(id, changes = {}) {
    const sets = [];
    const values = [];
    const add = (key, column, value = changes[key]) => {
      if (Object.hasOwn(changes, key)) {
        sets.push(`${column} = ?`);
        values.push(value);
      }
    };
    add("status", "status");
    add("statusCode", "status_code", Number.isInteger(changes.statusCode) ? changes.statusCode : null);
    add("responseBody", "response_body");
    add("error", "error");
    add("durationMs", "duration_ms");
    add("completedAt", "completed_at");
    if (!sets.length) return rowWebhookDelivery(this.db.prepare("SELECT * FROM webhook_deliveries WHERE id = ?").get(id));
    values.push(id);
    this.db.prepare(`UPDATE webhook_deliveries SET ${sets.join(", ")} WHERE id = ?`).run(...values);
    return rowWebhookDelivery(this.db.prepare("SELECT * FROM webhook_deliveries WHERE id = ?").get(id));
  }

  notificationWhere(options = {}) {
    const where = [];
    const values = [];
    const archiveStatus = ["all", "archived"].includes(options.archiveStatus) ? options.archiveStatus : "inbox";
    if (options.recipient) {
      where.push("lower(recipient) = lower(?)");
      values.push(options.recipient);
    }
    if (archiveStatus === "archived") {
      where.push("archived_at IS NOT NULL");
    } else if (archiveStatus === "inbox") {
      where.push("archived_at IS NULL");
    }
    if (options.repoId) {
      where.push("repo_id = ?");
      values.push(options.repoId);
    }
    if (options.type) {
      where.push("type = ?");
      values.push(options.type);
    }
    if (options.subjectType) {
      where.push("subject_type = ?");
      values.push(options.subjectType);
    }
    if (options.subjectId) {
      where.push("subject_id = ?");
      values.push(options.subjectId);
    }
    if (options.readStatus === "read") {
      where.push("is_read = 1");
    } else if (options.readStatus === "unread") {
      where.push("is_read = 0");
    }
    if (options.q) {
      const q = likeValue(options.q);
      where.push("(lower(type) LIKE ? OR lower(title) LIKE ? OR lower(body) LIKE ?)");
      values.push(q, q, q);
    }
    return { where: where.length ? ` WHERE ${where.join(" AND ")}` : "", values };
  }

  getNotification(id, recipient = "") {
    if (recipient) {
      return rowNotification(this.db.prepare("SELECT * FROM notifications WHERE id = ? AND lower(recipient) = lower(?)").get(id, recipient));
    }
    return rowNotification(this.db.prepare("SELECT * FROM notifications WHERE id = ?").get(id));
  }

  getNotificationByDedupeKey(recipient, dedupeKey) {
    if (!recipient || !dedupeKey) return null;
    return rowNotification(
      this.db
        .prepare("SELECT * FROM notifications WHERE lower(recipient) = lower(?) AND dedupe_key = ?")
        .get(recipient, dedupeKey)
    );
  }

  createNotification(notification) {
    const recipient = String(notification.recipient || "").trim();
    const dedupeKey = String(notification.dedupeKey || "").trim();
    if (dedupeKey) {
      const existing = this.getNotificationByDedupeKey(recipient, dedupeKey);
      if (existing) return existing;
    }

    const id = notification.id || randomId("ntf");
    this.db
      .prepare(
        `INSERT INTO notifications(
          id, recipient, actor, type, repo_id, subject_type, subject_id, subject_number,
          title, body, url, metadata_json, dedupe_key, is_read, created_at, read_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        recipient,
        notification.actor || "",
        notification.type,
        notification.repoId || null,
        notification.subjectType || "",
        notification.subjectId || "",
        Number.isInteger(notification.subjectNumber) ? notification.subjectNumber : null,
        notification.title,
        notification.body || "",
        notification.url || "",
        JSON.stringify(notification.metadata && typeof notification.metadata === "object" ? notification.metadata : {}),
        dedupeKey,
        notification.isRead ? 1 : 0,
        notification.createdAt,
        notification.readAt || null
      );
    return this.getNotification(id, recipient);
  }

  countNotifications(options = {}) {
    const { where, values } = this.notificationWhere(options);
    return this.db.prepare(`SELECT COUNT(*) AS total FROM notifications${where}`).get(...values)?.total || 0;
  }

  getUnreadNotificationCount(recipient) {
    return (
      this.db
        .prepare("SELECT COUNT(*) AS total FROM notifications WHERE lower(recipient) = lower(?) AND archived_at IS NULL AND is_read = 0")
        .get(recipient)?.total || 0
    );
  }

  queryNotifications(options = {}) {
    const { page, pageSize, offset } = pagination(options);
    const { where, values } = this.notificationWhere(options);
    const total = this.countNotifications(options);
    const countBase = {
      recipient: options.recipient,
      repoId: options.repoId,
      type: options.type,
      subjectType: options.subjectType,
      subjectId: options.subjectId,
      q: options.q,
    };
    return {
      notifications: this.db
        .prepare(`SELECT * FROM notifications${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
        .all(...values, pageSize, offset)
        .map(rowNotification),
      unreadCount: options.recipient ? this.getUnreadNotificationCount(options.recipient) : 0,
      counts: options.recipient
        ? {
            inbox: this.countNotifications({ ...countBase, archiveStatus: "inbox" }),
            archived: this.countNotifications({ ...countBase, archiveStatus: "archived" }),
            all: this.countNotifications({ ...countBase, archiveStatus: "all" }),
          }
        : { inbox: total, archived: 0, all: total },
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    };
  }

  markNotificationRead(id, recipient, readAt) {
    this.db
      .prepare(
        `UPDATE notifications
         SET is_read = 1, read_at = COALESCE(read_at, ?)
         WHERE id = ? AND lower(recipient) = lower(?)`
      )
      .run(readAt, id, recipient);
    return this.getNotification(id, recipient);
  }

  markNotificationsRead(ids, recipient, readAt) {
    const notificationIds = [...new Set((Array.isArray(ids) ? ids : [ids]).map((id) => String(id || "").trim()).filter(Boolean))];
    if (!notificationIds.length) return 0;
    const placeholders = notificationIds.map(() => "?").join(", ");
    return this.db
      .prepare(
        `UPDATE notifications
         SET is_read = 1, read_at = COALESCE(read_at, ?)
         WHERE lower(recipient) = lower(?) AND id IN (${placeholders})`
      )
      .run(readAt, recipient, ...notificationIds).changes;
  }

  archiveNotifications(ids, recipient, archivedAt) {
    const notificationIds = [...new Set((Array.isArray(ids) ? ids : [ids]).map((id) => String(id || "").trim()).filter(Boolean))];
    if (!notificationIds.length) return 0;
    const placeholders = notificationIds.map(() => "?").join(", ");
    return this.db
      .prepare(
        `UPDATE notifications
         SET is_read = 1, read_at = COALESCE(read_at, ?), archived_at = COALESCE(archived_at, ?)
         WHERE lower(recipient) = lower(?) AND id IN (${placeholders})`
      )
      .run(archivedAt, archivedAt, recipient, ...notificationIds).changes;
  }

  deleteNotifications(ids, recipient) {
    const notificationIds = [...new Set((Array.isArray(ids) ? ids : [ids]).map((id) => String(id || "").trim()).filter(Boolean))];
    if (!notificationIds.length) return 0;
    const placeholders = notificationIds.map(() => "?").join(", ");
    return this.db
      .prepare(`DELETE FROM notifications WHERE lower(recipient) = lower(?) AND id IN (${placeholders})`)
      .run(recipient, ...notificationIds).changes;
  }

  markAllNotificationsRead(recipient, readAt) {
    return this.db
      .prepare(
        `UPDATE notifications
         SET is_read = 1, read_at = COALESCE(read_at, ?)
         WHERE lower(recipient) = lower(?) AND archived_at IS NULL AND is_read = 0`
      )
      .run(readAt, recipient).changes;
  }

  listNotificationPreferences(username) {
    return this.db
      .prepare("SELECT * FROM notification_preferences WHERE lower(username) = lower(?) ORDER BY category")
      .all(String(username || "").trim())
      .map(rowNotificationPreference);
  }

  getNotificationPreference(username, category) {
    return rowNotificationPreference(
      this.db
        .prepare("SELECT * FROM notification_preferences WHERE lower(username) = lower(?) AND category = ?")
        .get(String(username || "").trim(), String(category || "").trim())
    );
  }

  isNotificationCategoryEnabled(username, category, defaultEnabled = true) {
    const normalizedCategory = String(category || "").trim();
    if (!normalizedCategory) return defaultEnabled;
    const preference = this.getNotificationPreference(username, normalizedCategory);
    return preference ? preference.enabled : defaultEnabled;
  }

  setNotificationPreference(username, category, enabled, updatedAt = new Date().toISOString()) {
    const normalizedUsername = String(username || "").trim();
    const normalizedCategory = String(category || "").trim();
    if (!normalizedUsername || !normalizedCategory) return null;
    this.db
      .prepare(
        `INSERT INTO notification_preferences(username, category, enabled, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(username, category) DO UPDATE SET
           enabled = excluded.enabled,
           updated_at = excluded.updated_at`
      )
      .run(normalizedUsername, normalizedCategory, enabled ? 1 : 0, updatedAt);
    return this.getNotificationPreference(normalizedUsername, normalizedCategory);
  }

  setNotificationPreferences(username, preferences = {}, updatedAt = new Date().toISOString()) {
    const normalizedUsername = String(username || "").trim();
    if (!normalizedUsername || !preferences || typeof preferences !== "object") return [];
    return this.transaction(() => {
      const saved = [];
      for (const [category, enabled] of Object.entries(preferences)) {
        const preference = this.setNotificationPreference(normalizedUsername, category, Boolean(enabled), updatedAt);
        if (preference) saved.push(preference);
      }
      return saved;
    });
  }

  listRepositoryNotificationMutes(username) {
    return this.db
      .prepare(
        `SELECT
           repository_notification_mutes.username,
           repository_notification_mutes.repo_id,
           repository_notification_mutes.muted_at,
           repositories.owner,
           repositories.name AS repo_name,
           repositories.visibility,
           repositories.description
         FROM repository_notification_mutes
         INNER JOIN repositories ON repositories.id = repository_notification_mutes.repo_id
         WHERE lower(repository_notification_mutes.username) = lower(?)
         ORDER BY repository_notification_mutes.muted_at DESC`
      )
      .all(String(username || "").trim())
      .map(rowRepositoryNotificationMute);
  }

  getRepositoryNotificationMute(username, repoId) {
    return rowRepositoryNotificationMute(
      this.db
        .prepare(
          `SELECT
             repository_notification_mutes.username,
             repository_notification_mutes.repo_id,
             repository_notification_mutes.muted_at,
             repositories.owner,
             repositories.name AS repo_name,
             repositories.visibility,
             repositories.description
           FROM repository_notification_mutes
           INNER JOIN repositories ON repositories.id = repository_notification_mutes.repo_id
           WHERE lower(repository_notification_mutes.username) = lower(?)
             AND repository_notification_mutes.repo_id = ?`
        )
        .get(String(username || "").trim(), repoId)
    );
  }

  isRepositoryNotificationMuted(username, repoId) {
    if (!username || !repoId) return false;
    return Boolean(
      this.db
        .prepare("SELECT 1 FROM repository_notification_mutes WHERE lower(username) = lower(?) AND repo_id = ?")
        .get(String(username || "").trim(), repoId)
    );
  }

  muteRepositoryNotifications(username, repoId, mutedAt = new Date().toISOString()) {
    const normalizedUsername = String(username || "").trim();
    if (!normalizedUsername || !repoId) return null;
    this.db
      .prepare(
        `INSERT INTO repository_notification_mutes(username, repo_id, muted_at)
         VALUES (?, ?, ?)
         ON CONFLICT(username, repo_id) DO UPDATE SET muted_at = excluded.muted_at`
      )
      .run(normalizedUsername, repoId, mutedAt);
    return this.getRepositoryNotificationMute(normalizedUsername, repoId);
  }

  unmuteRepositoryNotifications(username, repoId) {
    if (!username || !repoId) return 0;
    return this.db
      .prepare("DELETE FROM repository_notification_mutes WHERE lower(username) = lower(?) AND repo_id = ?")
      .run(String(username || "").trim(), repoId).changes;
  }

  subscribeIssue(issueId, username, reason = "manual", createdAt = new Date().toISOString()) {
    const normalizedUsername = String(username || "").trim();
    if (!issueId || !normalizedUsername) return null;
    this.db
      .prepare(
        `INSERT INTO issue_subscriptions(issue_id, username, reason, created_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(issue_id, username) DO UPDATE SET
           reason = CASE
             WHEN issue_subscriptions.reason = 'muted' AND excluded.reason = 'manual' THEN excluded.reason
             ELSE issue_subscriptions.reason
           END`
      )
      .run(issueId, normalizedUsername, reason || "manual", createdAt);
    return rowIssueSubscription(
      this.db
        .prepare("SELECT * FROM issue_subscriptions WHERE issue_id = ? AND username = ?")
        .get(issueId, normalizedUsername)
    );
  }

  subscribeIssueUsers(issueId, usernames = [], reason = "manual", createdAt = new Date().toISOString()) {
    const subscriptions = [];
    for (const username of [...new Set(usernames.map((item) => String(item || "").trim()).filter(Boolean))]) {
      const subscription = this.subscribeIssue(issueId, username, reason, createdAt);
      if (subscription) subscriptions.push(subscription);
    }
    return subscriptions;
  }

  unsubscribeIssue(issueId, username) {
    const normalizedUsername = String(username || "").trim();
    if (!issueId || !normalizedUsername) return 0;
    return this.db
      .prepare(
        `INSERT INTO issue_subscriptions(issue_id, username, reason, created_at)
         VALUES (?, ?, 'muted', ?)
         ON CONFLICT(issue_id, username) DO UPDATE SET reason = 'muted'`
      )
      .run(issueId, normalizedUsername, new Date().toISOString()).changes;
  }

  getIssueSubscription(issueId, username) {
    return rowIssueSubscription(
      this.db
        .prepare("SELECT * FROM issue_subscriptions WHERE issue_id = ? AND username = ?")
        .get(issueId, String(username || "").trim())
    );
  }

  listIssueSubscriptionRows(issueId) {
    return this.db
      .prepare("SELECT * FROM issue_subscriptions WHERE issue_id = ? AND reason <> 'muted' ORDER BY created_at, username")
      .all(issueId)
      .map(rowIssueSubscription);
  }

  listIssueSubscribers(issueId) {
    return this.listIssueSubscriptionRows(issueId).map((subscription) => subscription.username);
  }

  subscribePullRequest(pullRequestId, username, reason = "manual", createdAt = new Date().toISOString()) {
    const normalizedUsername = String(username || "").trim();
    if (!pullRequestId || !normalizedUsername) return null;
    this.db
      .prepare(
        `INSERT INTO pull_request_subscriptions(pull_request_id, username, reason, created_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(pull_request_id, username) DO UPDATE SET
           reason = CASE
             WHEN pull_request_subscriptions.reason = 'muted' AND excluded.reason = 'manual' THEN excluded.reason
             ELSE pull_request_subscriptions.reason
           END`
      )
      .run(pullRequestId, normalizedUsername, reason || "manual", createdAt);
    return rowPullRequestSubscription(
      this.db
        .prepare("SELECT * FROM pull_request_subscriptions WHERE pull_request_id = ? AND username = ?")
        .get(pullRequestId, normalizedUsername)
    );
  }

  subscribePullRequestUsers(pullRequestId, usernames = [], reason = "manual", createdAt = new Date().toISOString()) {
    const subscriptions = [];
    for (const username of [...new Set(usernames.map((item) => String(item || "").trim()).filter(Boolean))]) {
      const subscription = this.subscribePullRequest(pullRequestId, username, reason, createdAt);
      if (subscription) subscriptions.push(subscription);
    }
    return subscriptions;
  }

  unsubscribePullRequest(pullRequestId, username) {
    const normalizedUsername = String(username || "").trim();
    if (!pullRequestId || !normalizedUsername) return 0;
    return this.db
      .prepare(
        `INSERT INTO pull_request_subscriptions(pull_request_id, username, reason, created_at)
         VALUES (?, ?, 'muted', ?)
         ON CONFLICT(pull_request_id, username) DO UPDATE SET reason = 'muted'`
      )
      .run(pullRequestId, normalizedUsername, new Date().toISOString()).changes;
  }

  getPullRequestSubscription(pullRequestId, username) {
    return rowPullRequestSubscription(
      this.db
        .prepare("SELECT * FROM pull_request_subscriptions WHERE pull_request_id = ? AND username = ?")
        .get(pullRequestId, String(username || "").trim())
    );
  }

  listPullRequestSubscriptionRows(pullRequestId) {
    return this.db
      .prepare("SELECT * FROM pull_request_subscriptions WHERE pull_request_id = ? AND reason <> 'muted' ORDER BY created_at, username")
      .all(pullRequestId)
      .map(rowPullRequestSubscription);
  }

  listPullRequestSubscribers(pullRequestId) {
    return this.listPullRequestSubscriptionRows(pullRequestId).map((subscription) => subscription.username);
  }

  listUserSubscriptions(username) {
    const issueRows = this.db
      .prepare(
        `SELECT
           'issue' AS type,
           issue_subscriptions.issue_id AS subject_id,
           issue_subscriptions.reason,
           issue_subscriptions.created_at AS subscribed_at,
           issues.repo_id,
           issues.number,
           issues.title,
           issues.status,
           issues.author,
           issues.updated_at,
           repositories.owner,
           repositories.name AS repo_name,
           repositories.visibility
         FROM issue_subscriptions
         INNER JOIN issues ON issues.id = issue_subscriptions.issue_id
         INNER JOIN repositories ON repositories.id = issues.repo_id
         WHERE lower(issue_subscriptions.username) = lower(?)
           AND issue_subscriptions.reason <> 'muted'`
      )
      .all(username);
    const pullRows = this.db
      .prepare(
        `SELECT
           'pull' AS type,
           pull_request_subscriptions.pull_request_id AS subject_id,
           pull_request_subscriptions.reason,
           pull_request_subscriptions.created_at AS subscribed_at,
           pull_requests.repo_id,
           pull_requests.number,
           pull_requests.title,
           pull_requests.status,
           pull_requests.author,
           pull_requests.updated_at,
           pull_requests.base_branch,
           pull_requests.head_branch,
           repositories.owner,
           repositories.name AS repo_name,
           repositories.visibility
         FROM pull_request_subscriptions
         INNER JOIN pull_requests ON pull_requests.id = pull_request_subscriptions.pull_request_id
         INNER JOIN repositories ON repositories.id = pull_requests.repo_id
         WHERE lower(pull_request_subscriptions.username) = lower(?)
           AND pull_request_subscriptions.reason <> 'muted'`
      )
      .all(username);

    return [...issueRows, ...pullRows]
      .sort((left, right) => String(right.updated_at || "").localeCompare(String(left.updated_at || "")))
      .map((row) => ({
        type: row.type,
        subjectId: row.subject_id,
        reason: row.reason,
        subscribedAt: row.subscribed_at,
        repoId: row.repo_id,
        number: row.number,
        title: row.title,
        status: row.status,
        author: row.author,
        updatedAt: row.updated_at,
        baseBranch: row.base_branch || "",
        headBranch: row.head_branch || "",
        repo: {
          id: row.repo_id,
          owner: row.owner,
          name: row.repo_name,
          visibility: row.visibility,
        },
      }));
  }

  listUsers() {
    return this.db
      .prepare("SELECT * FROM users ORDER BY username")
      .all()
      .map(rowUser);
  }

  getUserByUsername(username) {
    return rowUser(this.db.prepare("SELECT * FROM users WHERE lower(username) = lower(?)").get(username));
  }

  upsertUser(user) {
    this.db
      .prepare(
        `INSERT INTO users(id, username, display_name, role, bio, location, joined_at, avatar, followers, following, password_hash, status, suspended_reason, suspended_by, suspended_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(username) DO UPDATE SET
           display_name = excluded.display_name,
           role = excluded.role,
           bio = excluded.bio,
           location = excluded.location,
           avatar = excluded.avatar,
           followers = excluded.followers,
           following = excluded.following,
           password_hash = excluded.password_hash,
           status = excluded.status,
           suspended_reason = excluded.suspended_reason,
           suspended_by = excluded.suspended_by,
           suspended_at = excluded.suspended_at`
      )
      .run(
        user.id || randomId("u"),
        user.username,
        user.displayName || user.username,
        user.role || "",
        user.bio || "",
        user.location || "",
        user.joinedAt || "",
        user.avatar || "",
        user.followers || 0,
        user.following || 0,
        user.passwordHash || "",
        user.status || "active",
        user.suspendedReason || "",
        user.suspendedBy || "",
        user.suspendedAt || null
      );
    return this.getUserByUsername(user.username);
  }

  updateUserPassword(username, passwordHash) {
    return this.db.prepare("UPDATE users SET password_hash = ? WHERE lower(username) = lower(?)").run(passwordHash, username).changes;
  }

  updateUserStatus(username, changes = {}) {
    const existing = this.getUserByUsername(username);
    if (!existing) return null;
    const status = changes.status === "suspended" ? "suspended" : "active";
    this.db
      .prepare(
        `UPDATE users
         SET status = ?, suspended_reason = ?, suspended_by = ?, suspended_at = ?
         WHERE lower(username) = lower(?)`
      )
      .run(
        status,
        status === "suspended" ? changes.suspendedReason || "" : "",
        status === "suspended" ? changes.suspendedBy || "" : "",
        status === "suspended" ? changes.suspendedAt || "" : null,
        username
      );
    return this.getUserByUsername(username);
  }

  deleteUser(username) {
    return this.db.prepare("DELETE FROM users WHERE lower(username) = lower(?)").run(username).changes;
  }

  listSessions(username = null) {
    const rows = username
      ? this.db.prepare("SELECT * FROM sessions WHERE username = ? ORDER BY COALESCE(last_seen_at, created_at) DESC, created_at DESC").all(username)
      : this.db.prepare("SELECT * FROM sessions ORDER BY COALESCE(last_seen_at, created_at) DESC, created_at DESC").all();
    return rows.map(rowSession);
  }

  getSession(id, username = null) {
    const row = username
      ? this.db.prepare("SELECT * FROM sessions WHERE id = ? AND username = ?").get(id, username)
      : this.db.prepare("SELECT * FROM sessions WHERE id = ?").get(id);
    return rowSession(row);
  }

  getSessionByToken(token) {
    return rowSession(this.db.prepare("SELECT * FROM sessions WHERE token = ?").get(token));
  }

  createSession(session) {
    const id = session.id || randomId("s");
    this.db
      .prepare(
        `INSERT INTO sessions(id, token, username, user_agent, ip, created_at, last_seen_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        session.token,
        session.username,
        session.userAgent || "",
        session.ip || "",
        session.createdAt,
        session.lastSeenAt || session.createdAt,
        session.expiresAt
      );
    return rowSession(this.db.prepare("SELECT * FROM sessions WHERE token = ?").get(session.token));
  }

  updateSessionLastSeen(token, lastSeenAt) {
    return this.db.prepare("UPDATE sessions SET last_seen_at = ? WHERE token = ?").run(lastSeenAt, token).changes;
  }

  deleteSession(id, username = null) {
    const statement = username
      ? this.db.prepare("DELETE FROM sessions WHERE id = ? AND username = ?")
      : this.db.prepare("DELETE FROM sessions WHERE id = ?");
    return username ? statement.run(id, username).changes : statement.run(id).changes;
  }

  deleteSessionByToken(token) {
    return this.db.prepare("DELETE FROM sessions WHERE token = ?").run(token).changes;
  }

  deleteSessionsByUsername(username) {
    return this.db.prepare("DELETE FROM sessions WHERE lower(username) = lower(?)").run(username).changes;
  }

  pruneExpiredSessions(nowIso) {
    return this.db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(nowIso).changes;
  }

  pruneInactiveSessions(cutoffIso) {
    return this.db.prepare("DELETE FROM sessions WHERE COALESCE(last_seen_at, created_at) <= ?").run(cutoffIso).changes;
  }

  trimSessions(username, keep = 40) {
    return this.db
      .prepare(
        `DELETE FROM sessions
         WHERE username = ?
           AND id NOT IN (
             SELECT id FROM sessions
             WHERE username = ?
             ORDER BY COALESCE(last_seen_at, created_at) DESC, created_at DESC
             LIMIT ?
           )`
      )
      .run(username, username, keep).changes;
  }

  trimAllSessions(keep = 500) {
    return this.db
      .prepare(
        `DELETE FROM sessions
         WHERE id NOT IN (
           SELECT id FROM sessions
           ORDER BY COALESCE(last_seen_at, created_at) DESC, created_at DESC
           LIMIT ?
         )`
      )
      .run(keep).changes;
  }

  listGitTokens(username, { includeRevoked = false } = {}) {
    const sql = includeRevoked
      ? "SELECT * FROM git_tokens WHERE username = ? ORDER BY created_at DESC"
      : "SELECT * FROM git_tokens WHERE username = ? AND revoked_at IS NULL ORDER BY created_at DESC";
    return this.db.prepare(sql).all(username).map(rowGitToken);
  }

  getGitToken(id, username = null) {
    const row = username
      ? this.db.prepare("SELECT * FROM git_tokens WHERE id = ? AND username = ?").get(id, username)
      : this.db.prepare("SELECT * FROM git_tokens WHERE id = ?").get(id);
    return rowGitToken(row);
  }

  createGitToken(token) {
    const id = token.id || randomId("gt");
    this.db
      .prepare(
        `INSERT INTO git_tokens(id, username, name, token_hash, scope, repository_ids_json, created_at, last_used_at, expires_at, revoked_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        token.username,
        token.name,
        token.tokenHash,
        token.scope || "write",
        jsonArray(token.repositoryIds),
        token.createdAt,
        token.lastUsedAt || null,
        token.expiresAt || null,
        token.revokedAt || null
      );
    return rowGitToken(this.db.prepare("SELECT * FROM git_tokens WHERE id = ?").get(id));
  }

  updateGitTokenLastUsed(id, lastUsedAt) {
    return this.db.prepare("UPDATE git_tokens SET last_used_at = ? WHERE id = ? AND revoked_at IS NULL").run(lastUsedAt, id).changes;
  }

  revokeGitToken(id, username, revokedAt) {
    return this.db
      .prepare("UPDATE git_tokens SET revoked_at = ? WHERE id = ? AND username = ? AND revoked_at IS NULL")
      .run(revokedAt, id, username).changes;
  }

  listRepositoryCollaborators(repoId) {
    return this.db
      .prepare("SELECT * FROM repository_collaborators WHERE repo_id = ? ORDER BY username")
      .all(repoId)
      .map(rowRepositoryCollaborator);
  }

  listCollaboratingRepoIds(username) {
    return this.db
      .prepare("SELECT repo_id FROM repository_collaborators WHERE lower(username) = lower(?)")
      .all(username)
      .map((row) => row.repo_id);
  }

  getRepositoryCollaborator(repoId, username) {
    return rowRepositoryCollaborator(
      this.db.prepare("SELECT * FROM repository_collaborators WHERE repo_id = ? AND lower(username) = lower(?)").get(repoId, username)
    );
  }

  upsertRepositoryCollaborator(collaborator) {
    const id = collaborator.id || randomId("rc");
    this.db
      .prepare(
        `INSERT INTO repository_collaborators(id, repo_id, username, permission, added_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(repo_id, username) DO UPDATE SET
           permission = excluded.permission,
           added_by = excluded.added_by`
      )
      .run(
        id,
        collaborator.repoId,
        collaborator.username,
        collaborator.permission || "read",
        collaborator.addedBy || "",
        collaborator.createdAt
      );
    return this.getRepositoryCollaborator(collaborator.repoId, collaborator.username);
  }

  deleteRepositoryCollaborator(repoId, username) {
    return this.db
      .prepare("DELETE FROM repository_collaborators WHERE repo_id = ? AND lower(username) = lower(?)")
      .run(repoId, username).changes;
  }

  listOrganizationsForUser(username) {
    return this.db
      .prepare(
        `SELECT organizations.*
         FROM organizations
         JOIN organization_members ON organization_members.org_id = organizations.id
         WHERE lower(organization_members.username) = lower(?)
         ORDER BY organizations.updated_at DESC`
      )
      .all(username)
      .map(rowOrganization);
  }

  getOrganizationBySlug(slug) {
    return rowOrganization(this.db.prepare("SELECT * FROM organizations WHERE lower(slug) = lower(?)").get(slug));
  }

  getOrganizationById(id) {
    return rowOrganization(this.db.prepare("SELECT * FROM organizations WHERE id = ?").get(id));
  }

  createOrganization(org) {
    const id = org.id || randomId("org");
    return this.transaction(() => {
      this.db
        .prepare(
          `INSERT INTO organizations(id, slug, name, description, created_by, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(id, org.slug, org.name || org.slug, org.description || "", org.createdBy, org.createdAt, org.updatedAt || org.createdAt);
      this.upsertOrganizationMember({
        orgId: id,
        username: org.createdBy,
        role: "owner",
        createdAt: org.createdAt,
      });
      return this.getOrganizationById(id);
    });
  }

  listOrganizationMembers(orgId) {
    return this.db
      .prepare("SELECT * FROM organization_members WHERE org_id = ? ORDER BY role DESC, username")
      .all(orgId)
      .map(rowOrganizationMember);
  }

  getOrganizationMember(orgId, username) {
    return rowOrganizationMember(
      this.db.prepare("SELECT * FROM organization_members WHERE org_id = ? AND lower(username) = lower(?)").get(orgId, username)
    );
  }

  upsertOrganizationMember(member) {
    const id = member.id || randomId("om");
    this.db
      .prepare(
        `INSERT INTO organization_members(id, org_id, username, role, created_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(org_id, username) DO UPDATE SET role = excluded.role`
      )
      .run(id, member.orgId, member.username, member.role || "member", member.createdAt);
    return this.getOrganizationMember(member.orgId, member.username);
  }

  deleteOrganizationMember(orgId, username) {
    return this.db.prepare("DELETE FROM organization_members WHERE org_id = ? AND lower(username) = lower(?)").run(orgId, username).changes;
  }

  listOrganizationInvitations(orgId, options = {}) {
    const status = String(options.status || "").trim();
    const rows = status
      ? this.db
          .prepare("SELECT * FROM organization_invitations WHERE org_id = ? AND status = ? ORDER BY updated_at DESC")
          .all(orgId, status)
      : this.db.prepare("SELECT * FROM organization_invitations WHERE org_id = ? ORDER BY updated_at DESC").all(orgId);
    return rows.map(rowOrganizationInvitation);
  }

  listUserOrganizationInvitations(username, options = {}) {
    const status = String(options.status || "").trim();
    const rows = status
      ? this.db
          .prepare("SELECT * FROM organization_invitations WHERE lower(username) = lower(?) AND status = ? ORDER BY updated_at DESC")
          .all(username, status)
      : this.db.prepare("SELECT * FROM organization_invitations WHERE lower(username) = lower(?) ORDER BY updated_at DESC").all(username);
    return rows.map(rowOrganizationInvitation);
  }

  getOrganizationInvitation(id) {
    return rowOrganizationInvitation(this.db.prepare("SELECT * FROM organization_invitations WHERE id = ?").get(id));
  }

  getOrganizationInvitationByUser(orgId, username) {
    return rowOrganizationInvitation(
      this.db.prepare("SELECT * FROM organization_invitations WHERE org_id = ? AND lower(username) = lower(?)").get(orgId, username)
    );
  }

  upsertOrganizationInvitation(invitation) {
    const id = invitation.id || randomId("oi");
    const timestamp = invitation.updatedAt || invitation.createdAt || new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO organization_invitations(
           id, org_id, username, role, invited_by, status, created_at, updated_at, responded_at
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(org_id, username) DO UPDATE SET
           role = excluded.role,
           invited_by = excluded.invited_by,
           status = excluded.status,
           updated_at = excluded.updated_at,
           responded_at = excluded.responded_at`
      )
      .run(
        id,
        invitation.orgId,
        invitation.username,
        invitation.role || "member",
        invitation.invitedBy || "",
        invitation.status || "pending",
        invitation.createdAt || timestamp,
        timestamp,
        invitation.respondedAt || ""
      );
    return this.getOrganizationInvitationByUser(invitation.orgId, invitation.username);
  }

  updateOrganizationInvitation(id, changes = {}) {
    const sets = [];
    const values = [];
    const add = (key, column) => {
      if (Object.hasOwn(changes, key)) {
        sets.push(`${column} = ?`);
        values.push(changes[key]);
      }
    };
    add("role", "role");
    add("invitedBy", "invited_by");
    add("status", "status");
    add("updatedAt", "updated_at");
    add("respondedAt", "responded_at");
    if (!sets.length) return this.getOrganizationInvitation(id);
    values.push(id);
    this.db.prepare(`UPDATE organization_invitations SET ${sets.join(", ")} WHERE id = ?`).run(...values);
    return this.getOrganizationInvitation(id);
  }

  deleteOrganizationInvitation(id) {
    return this.db.prepare("DELETE FROM organization_invitations WHERE id = ?").run(id).changes;
  }

  listTeams(orgId) {
    return this.db.prepare("SELECT * FROM teams WHERE org_id = ? ORDER BY name").all(orgId).map(rowTeam);
  }

  getTeam(orgId, slug) {
    return rowTeam(this.db.prepare("SELECT * FROM teams WHERE org_id = ? AND lower(slug) = lower(?)").get(orgId, slug));
  }

  getTeamById(teamId) {
    return rowTeam(this.db.prepare("SELECT * FROM teams WHERE id = ?").get(teamId));
  }

  createTeam(team) {
    const id = team.id || randomId("team");
    this.db
      .prepare(
        `INSERT INTO teams(id, org_id, slug, name, description, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(id, team.orgId, team.slug, team.name || team.slug, team.description || "", team.createdBy, team.createdAt, team.updatedAt || team.createdAt);
    return this.getTeamById(id);
  }

  deleteTeam(teamId) {
    return this.db.prepare("DELETE FROM teams WHERE id = ?").run(teamId).changes;
  }

  listTeamMembers(teamId) {
    return this.db.prepare("SELECT * FROM team_members WHERE team_id = ? ORDER BY username").all(teamId).map(rowTeamMember);
  }

  getTeamMember(teamId, username) {
    return rowTeamMember(this.db.prepare("SELECT * FROM team_members WHERE team_id = ? AND lower(username) = lower(?)").get(teamId, username));
  }

  upsertTeamMember(member) {
    this.db
      .prepare("INSERT OR IGNORE INTO team_members(team_id, username, created_at) VALUES (?, ?, ?)")
      .run(member.teamId, member.username, member.createdAt);
    return this.getTeamMember(member.teamId, member.username);
  }

  deleteTeamMember(teamId, username) {
    return this.db.prepare("DELETE FROM team_members WHERE team_id = ? AND lower(username) = lower(?)").run(teamId, username).changes;
  }

  listTeamRepositories(teamId) {
    return this.db
      .prepare(
        `SELECT
           team_repositories.*,
           repositories.owner,
           repositories.name AS repo_name,
           repositories.visibility,
           repositories.description
         FROM team_repositories
         JOIN repositories ON repositories.id = team_repositories.repo_id
         WHERE team_repositories.team_id = ?
         ORDER BY repositories.owner, repositories.name`
      )
      .all(teamId)
      .map(rowTeamRepository);
  }

  getTeamRepository(teamId, repoId) {
    return rowTeamRepository(this.db.prepare("SELECT * FROM team_repositories WHERE team_id = ? AND repo_id = ?").get(teamId, repoId));
  }

  upsertTeamRepository(grant) {
    this.db
      .prepare(
        `INSERT INTO team_repositories(team_id, repo_id, permission, added_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(team_id, repo_id) DO UPDATE SET
           permission = excluded.permission,
           added_by = excluded.added_by,
           updated_at = excluded.updated_at`
      )
      .run(grant.teamId, grant.repoId, grant.permission || "read", grant.addedBy || "", grant.createdAt, grant.updatedAt || grant.createdAt);
    return this.getTeamRepository(grant.teamId, grant.repoId);
  }

  deleteTeamRepository(teamId, repoId) {
    return this.db.prepare("DELETE FROM team_repositories WHERE team_id = ? AND repo_id = ?").run(teamId, repoId).changes;
  }

  getBestTeamRepositoryPermission(repoId, username) {
    const rows = this.db
      .prepare(
        `SELECT team_repositories.permission
         FROM team_repositories
         JOIN team_members ON team_members.team_id = team_repositories.team_id
         WHERE team_repositories.repo_id = ?
           AND lower(team_members.username) = lower(?)`
      )
      .all(repoId, username)
      .map((row) => row.permission);
    if (rows.includes("write")) return "write";
    if (rows.includes("read")) return "read";
    return null;
  }

  listAssetGroupsForUser(username) {
    return this.db
      .prepare(
        `SELECT asset_groups.*
         FROM asset_groups
         JOIN asset_group_members ON asset_group_members.group_id = asset_groups.id
         WHERE lower(asset_group_members.username) = lower(?)
         ORDER BY asset_groups.updated_at DESC`
      )
      .all(username)
      .map(rowAssetGroup);
  }

  listAssetGroups() {
    return this.db.prepare("SELECT * FROM asset_groups ORDER BY updated_at DESC").all().map(rowAssetGroup);
  }

  getAssetGroupBySlug(slug) {
    return rowAssetGroup(this.db.prepare("SELECT * FROM asset_groups WHERE lower(slug) = lower(?)").get(slug));
  }

  getAssetGroupById(id) {
    return rowAssetGroup(this.db.prepare("SELECT * FROM asset_groups WHERE id = ?").get(id));
  }

  createAssetGroup(group) {
    const id = group.id || randomId("grp");
    this.db
      .prepare(
        `INSERT INTO asset_groups(id, name, slug, description, leader, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(id, group.name, group.slug, group.description || "", group.leader, group.createdAt, group.updatedAt || group.createdAt);
    this.upsertAssetGroupMember({ groupId: id, username: group.leader, role: "leader", createdAt: group.createdAt });
    return this.getAssetGroupById(id);
  }

  updateAssetGroup(id, changes) {
    const sets = [];
    const values = [];
    const add = (key, column, value = changes[key]) => {
      if (Object.hasOwn(changes, key)) {
        sets.push(`${column} = ?`);
        values.push(value);
      }
    };
    add("name", "name");
    add("description", "description");
    add("updatedAt", "updated_at");
    if (!sets.length) return this.getAssetGroupById(id);
    values.push(id);
    this.db.prepare(`UPDATE asset_groups SET ${sets.join(", ")} WHERE id = ?`).run(...values);
    return this.getAssetGroupById(id);
  }

  deleteAssetGroup(id) {
    return this.db.prepare("DELETE FROM asset_groups WHERE id = ?").run(id).changes;
  }

  listAssetGroupMembers(groupId) {
    return this.db.prepare("SELECT * FROM asset_group_members WHERE group_id = ? ORDER BY role, username").all(groupId).map(rowAssetGroupMember);
  }

  getAssetGroupMember(groupId, username) {
    return rowAssetGroupMember(this.db.prepare("SELECT * FROM asset_group_members WHERE group_id = ? AND lower(username) = lower(?)").get(groupId, username));
  }

  upsertAssetGroupMember(member) {
    this.db
      .prepare(
        `INSERT INTO asset_group_members(group_id, username, role, created_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(group_id, username) DO UPDATE SET role = excluded.role`
      )
      .run(member.groupId, member.username, member.role || "member", member.createdAt);
    return this.getAssetGroupMember(member.groupId, member.username);
  }

  deleteAssetGroupMember(groupId, username) {
    return this.db.prepare("DELETE FROM asset_group_members WHERE group_id = ? AND lower(username) = lower(?)").run(groupId, username).changes;
  }

  queryMarketplaceAssets(options = {}) {
    const { page, pageSize, offset } = pagination(options);
    const where = [];
    const values = [];
    if (options.type) {
      where.push("type = ?");
      values.push(options.type);
    }
    if (options.status) {
      where.push("status = ?");
      values.push(options.status);
    }
    if (options.author) {
      where.push("lower(author) = lower(?)");
      values.push(options.author);
    }
    if (options.ownerUsername) {
      where.push("lower(owner_username) = lower(?)");
      values.push(options.ownerUsername);
    }
    if (options.groupId) {
      where.push("group_id = ?");
      values.push(options.groupId);
    }
    if (options.q) {
      const needle = `%${String(options.q).toLowerCase()}%`;
      where.push("(lower(title) LIKE ? OR lower(summary) LIKE ? OR lower(body) LIKE ? OR lower(install_text) LIKE ? OR lower(run_example) LIKE ? OR lower(compatibility) LIKE ? OR lower(risk_flags_json) LIKE ?)");
      values.push(needle, needle, needle, needle, needle, needle, needle);
    }
    const clause = where.length ? ` WHERE ${where.join(" AND ")}` : "";
    const total = this.db.prepare(`SELECT COUNT(*) AS total FROM marketplace_assets${clause}`).get(...values)?.total || 0;
    const rows = this.db
      .prepare(`SELECT * FROM marketplace_assets${clause} ORDER BY updated_at DESC LIMIT ? OFFSET ?`)
      .all(...values, pageSize, offset)
      .map(rowMarketplaceAsset);
    return { assets: rows, pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) } };
  }

  getMarketplaceAssetBySlug(slug) {
    return rowMarketplaceAsset(this.db.prepare("SELECT * FROM marketplace_assets WHERE lower(slug) = lower(?)").get(slug));
  }

  getMarketplaceAssetById(id) {
    return rowMarketplaceAsset(this.db.prepare("SELECT * FROM marketplace_assets WHERE id = ?").get(id));
  }

  listMarketplaceAssetVersions(assetId) {
    return this.db
      .prepare("SELECT * FROM marketplace_asset_versions WHERE asset_id = ? ORDER BY version_number DESC")
      .all(assetId)
      .map(rowMarketplaceAssetVersion);
  }

  nextMarketplaceAssetVersionNumber(assetId) {
    return (
      this.db.prepare("SELECT COALESCE(MAX(version_number), 0) + 1 AS next FROM marketplace_asset_versions WHERE asset_id = ?").get(assetId)?.next ||
      1
    );
  }

  createMarketplaceAssetVersion(version) {
    const id = version.id || randomId("mav");
    const versionNumber = version.versionNumber || this.nextMarketplaceAssetVersionNumber(version.assetId);
    this.db
      .prepare(
        `INSERT INTO marketplace_asset_versions(
          id, asset_id, version_number, title, summary, body, status,
          submitted_by, submitted_at, reviewed_by, reviewed_at, reject_reason
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        version.assetId,
        versionNumber,
        version.title,
        version.summary || "",
        version.body || "",
        version.status || "pending",
        version.submittedBy || "",
        version.submittedAt,
        version.reviewedBy || "",
        version.reviewedAt || null,
        version.rejectReason || ""
      );
    return this.listMarketplaceAssetVersions(version.assetId).find((item) => item.id === id) || null;
  }

  updateLatestMarketplaceAssetVersionStatus(assetId, changes) {
    const latest = this.db
      .prepare("SELECT id FROM marketplace_asset_versions WHERE asset_id = ? ORDER BY version_number DESC LIMIT 1")
      .get(assetId);
    if (!latest) return null;
    const sets = [];
    const values = [];
    const add = (key, column, value = changes[key]) => {
      if (Object.hasOwn(changes, key)) {
        sets.push(`${column} = ?`);
        values.push(value);
      }
    };
    add("status", "status");
    add("reviewedBy", "reviewed_by");
    add("reviewedAt", "reviewed_at");
    add("rejectReason", "reject_reason");
    if (!sets.length) return null;
    values.push(latest.id);
    this.db.prepare(`UPDATE marketplace_asset_versions SET ${sets.join(", ")} WHERE id = ?`).run(...values);
    return this.listMarketplaceAssetVersions(assetId)[0] || null;
  }

  createMarketplaceAsset(asset) {
    const id = asset.id || randomId("ma");
    return this.transaction(() => {
      this.db
        .prepare(
          `INSERT INTO marketplace_assets(
            id, type, title, slug, summary, body, install_text, run_example, compatibility, risk_flags_json,
            manifest_json, package_sha256, security_status, security_score, security_report_json, owner_type, owner_username, group_id,
            author, status, reviewed_by, reviewed_at, reject_reason, stars, rating_average, rating_count, created_at, updated_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          id,
          asset.type,
          asset.title,
          asset.slug,
          asset.summary || "",
          asset.body || "",
          asset.installText || "",
          asset.runExample || "",
          asset.compatibility || "",
          jsonArray(asset.riskFlags),
          jsonObject(asset.manifest),
          asset.packageSha256 || "",
          asset.securityStatus || "pending",
          Number(asset.securityScore || 0),
          jsonObject(asset.securityReport),
          asset.ownerType || "user",
          asset.ownerUsername || "",
          asset.groupId || null,
          asset.author || "",
          asset.status || "pending",
          asset.reviewedBy || "",
          asset.reviewedAt || null,
          asset.rejectReason || "",
          asset.stars || 0,
          asset.ratingAverage || 0,
          asset.ratingCount || 0,
          asset.createdAt,
          asset.updatedAt || asset.createdAt
        );
      this.createMarketplaceAssetVersion({
        assetId: id,
        versionNumber: 1,
        title: asset.title,
        summary: asset.summary || "",
        body: asset.body || "",
        status: asset.status || "pending",
        submittedBy: asset.author || asset.ownerUsername || "",
        submittedAt: asset.createdAt,
        reviewedBy: asset.reviewedBy || "",
        reviewedAt: asset.reviewedAt || null,
        rejectReason: asset.rejectReason || "",
      });
      return this.getMarketplaceAssetById(id);
    });
  }

  updateMarketplaceAsset(id, changes) {
    const sets = [];
    const values = [];
    const shouldCreateVersion = ["title", "summary", "body"].some((key) => Object.hasOwn(changes, key));
    const shouldSyncVersionStatus = ["status", "reviewedBy", "reviewedAt", "rejectReason"].some((key) => Object.hasOwn(changes, key));
    const add = (key, column, value = changes[key]) => {
      if (Object.hasOwn(changes, key)) {
        sets.push(`${column} = ?`);
        values.push(value);
      }
    };
    add("type", "type");
    add("title", "title");
    add("slug", "slug");
    add("summary", "summary");
    add("body", "body");
    add("installText", "install_text");
    add("runExample", "run_example");
    add("compatibility", "compatibility");
    add("riskFlags", "risk_flags_json", jsonArray(changes.riskFlags));
    add("manifest", "manifest_json", jsonObject(changes.manifest));
    add("packageSha256", "package_sha256");
    add("securityStatus", "security_status");
    add("securityScore", "security_score", Number(changes.securityScore || 0));
    add("securityReport", "security_report_json", jsonObject(changes.securityReport));
    add("ownerType", "owner_type");
    add("ownerUsername", "owner_username");
    add("groupId", "group_id", changes.groupId || null);
    add("author", "author");
    add("status", "status");
    add("reviewedBy", "reviewed_by");
    add("reviewedAt", "reviewed_at");
    add("rejectReason", "reject_reason");
    add("stars", "stars");
    add("ratingAverage", "rating_average");
    add("ratingCount", "rating_count");
    add("updatedAt", "updated_at");
    if (!sets.length) return this.getMarketplaceAssetById(id);
    values.push(id);
    return this.transaction(() => {
      this.db.prepare(`UPDATE marketplace_assets SET ${sets.join(", ")} WHERE id = ?`).run(...values);
      const updated = this.getMarketplaceAssetById(id);
      if (shouldCreateVersion) {
        this.createMarketplaceAssetVersion({
          assetId: id,
          title: updated.title,
          summary: updated.summary,
          body: updated.body,
          status: updated.status,
          submittedBy: changes.versionSubmittedBy || changes.author || updated.author,
          submittedAt: changes.updatedAt || updated.updatedAt,
          reviewedBy: updated.reviewedBy,
          reviewedAt: updated.reviewedAt || null,
          rejectReason: updated.rejectReason,
        });
      } else if (shouldSyncVersionStatus) {
        this.updateLatestMarketplaceAssetVersionStatus(id, changes);
      }
      return updated;
    });
  }

  deleteMarketplaceAsset(id) {
    return this.db.prepare("DELETE FROM marketplace_assets WHERE id = ?").run(id).changes;
  }

  listMarketplaceAssetComments(assetId, options = {}) {
    const where = ["asset_id = ?", "deleted_at IS NULL"];
    const values = [assetId];
    if (options.status) {
      where.push("status = ?");
      values.push(options.status);
    }
    return this.db
      .prepare(`SELECT * FROM marketplace_asset_comments WHERE ${where.join(" AND ")} ORDER BY created_at`)
      .all(...values)
      .map(rowMarketplaceComment);
  }

  getMarketplaceAssetComment(assetId, commentId) {
    return rowMarketplaceComment(
      this.db.prepare("SELECT * FROM marketplace_asset_comments WHERE asset_id = ? AND id = ?").get(assetId, commentId)
    );
  }

  createMarketplaceAssetComment(comment) {
    const id = comment.id || randomId("mac");
    this.db
      .prepare(
        `INSERT INTO marketplace_asset_comments(
          id, asset_id, author, body, status, reviewed_by, reviewed_at,
          reject_reason, created_at, updated_at, deleted_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        comment.assetId,
        comment.author || "",
        comment.body || "",
        comment.status || "pending",
        comment.reviewedBy || "",
        comment.reviewedAt || null,
        comment.rejectReason || "",
        comment.createdAt,
        comment.updatedAt || comment.createdAt,
        comment.deletedAt || null
      );
    return this.getMarketplaceAssetComment(comment.assetId, id);
  }

  updateMarketplaceAssetComment(assetId, commentId, changes) {
    const sets = [];
    const values = [];
    const add = (key, column, value = changes[key]) => {
      if (Object.hasOwn(changes, key)) {
        sets.push(`${column} = ?`);
        values.push(value);
      }
    };
    add("body", "body");
    add("status", "status");
    add("reviewedBy", "reviewed_by");
    add("reviewedAt", "reviewed_at");
    add("rejectReason", "reject_reason");
    add("updatedAt", "updated_at");
    add("deletedAt", "deleted_at");
    if (!sets.length) return this.getMarketplaceAssetComment(assetId, commentId);
    values.push(assetId, commentId);
    this.db.prepare(`UPDATE marketplace_asset_comments SET ${sets.join(", ")} WHERE asset_id = ? AND id = ?`).run(...values);
    return this.getMarketplaceAssetComment(assetId, commentId);
  }

  isMarketplaceAssetFavorited(assetId, username) {
    if (!assetId || !username) return false;
    return Boolean(
      this.db
        .prepare("SELECT 1 FROM marketplace_asset_favorites WHERE asset_id = ? AND lower(username) = lower(?)")
        .get(assetId, username)
    );
  }

  setMarketplaceAssetFavorite(assetId, username, favorited, updatedAt) {
    if (favorited) {
      this.db
        .prepare("INSERT OR IGNORE INTO marketplace_asset_favorites(asset_id, username, created_at) VALUES (?, ?, ?)")
        .run(assetId, username, updatedAt);
    } else {
      this.db.prepare("DELETE FROM marketplace_asset_favorites WHERE asset_id = ? AND lower(username) = lower(?)").run(assetId, username);
    }
    const total = this.db.prepare("SELECT COUNT(*) AS total FROM marketplace_asset_favorites WHERE asset_id = ?").get(assetId)?.total || 0;
    this.db.prepare("UPDATE marketplace_assets SET stars = ?, updated_at = ? WHERE id = ?").run(total, updatedAt, assetId);
    return this.getMarketplaceAssetById(assetId);
  }

  getMarketplaceAssetRating(assetId, username) {
    if (!assetId || !username) return null;
    return this.db
      .prepare("SELECT rating FROM marketplace_asset_ratings WHERE asset_id = ? AND lower(username) = lower(?)")
      .get(assetId, username)?.rating || null;
  }

  setMarketplaceAssetRating(assetId, username, rating, updatedAt) {
    const safeRating = Math.max(1, Math.min(Number.parseInt(rating, 10) || 0, 5));
    if (!safeRating) return this.getMarketplaceAssetById(assetId);
    this.db
      .prepare(
        `INSERT INTO marketplace_asset_ratings(asset_id, username, rating, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(asset_id, username) DO UPDATE SET
           rating = excluded.rating,
           updated_at = excluded.updated_at`
      )
      .run(assetId, username, safeRating, updatedAt, updatedAt);
    return this.refreshMarketplaceAssetRating(assetId, updatedAt);
  }

  deleteMarketplaceAssetRating(assetId, username, updatedAt) {
    this.db.prepare("DELETE FROM marketplace_asset_ratings WHERE asset_id = ? AND lower(username) = lower(?)").run(assetId, username);
    return this.refreshMarketplaceAssetRating(assetId, updatedAt);
  }

  refreshMarketplaceAssetRating(assetId, updatedAt) {
    const stats = this.db
      .prepare("SELECT COUNT(*) AS total, COALESCE(AVG(rating), 0) AS average FROM marketplace_asset_ratings WHERE asset_id = ?")
      .get(assetId);
    this.db
      .prepare("UPDATE marketplace_assets SET rating_average = ?, rating_count = ?, updated_at = ? WHERE id = ?")
      .run(Number(stats?.average || 0), stats?.total || 0, updatedAt, assetId);
    return this.getMarketplaceAssetById(assetId);
  }

  listMarketplaceAssetFavorites(username) {
    return this.db
      .prepare(
        `SELECT marketplace_assets.*
         FROM marketplace_asset_favorites
         JOIN marketplace_assets ON marketplace_assets.id = marketplace_asset_favorites.asset_id
         WHERE lower(marketplace_asset_favorites.username) = lower(?)
         ORDER BY marketplace_asset_favorites.created_at DESC`
      )
      .all(username)
      .map(rowMarketplaceAsset);
  }

  getMarketplaceRankings(limit = 10) {
    const safeLimit = Math.max(1, Math.min(Number.parseInt(limit, 10) || 10, 50));
    const statement = this.db.prepare(
      `SELECT author AS username, COUNT(*) AS approved_count
       FROM marketplace_assets
       WHERE type = ? AND status = 'approved' AND author <> ''
       GROUP BY lower(author)
       ORDER BY approved_count DESC, lower(author)
       LIMIT ?`
    );
    const mapRanking = (row) => ({ username: row.username, approvedCount: row.approved_count || 0 });
    return {
      skills: statement.all("skill", safeLimit).map(mapRanking),
      agents: statement.all("agent", safeLimit).map(mapRanking),
    };
  }

  listSshKeys(username) {
    return this.db
      .prepare("SELECT * FROM ssh_keys WHERE lower(username) = lower(?) AND revoked_at IS NULL ORDER BY created_at DESC")
      .all(username)
      .map(rowSshKey);
  }

  getSshKey(id) {
    return rowSshKey(this.db.prepare("SELECT * FROM ssh_keys WHERE id = ?").get(id));
  }

  createSshKey(key) {
    const id = key.id || randomId("ssh");
    this.db
      .prepare(
        `INSERT INTO ssh_keys(id, username, name, public_key, fingerprint, created_at, revoked_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(id, key.username, key.name, key.publicKey, key.fingerprint, key.createdAt, key.revokedAt || null);
    return this.getSshKey(id);
  }

  revokeSshKey(id, username, revokedAt) {
    return this.db
      .prepare("UPDATE ssh_keys SET revoked_at = ? WHERE id = ? AND lower(username) = lower(?) AND revoked_at IS NULL")
      .run(revokedAt, id, username).changes;
  }

  listReleaseRecords(repoId) {
    return this.db
      .prepare("SELECT * FROM release_records WHERE repo_id = ? ORDER BY created_at DESC")
      .all(repoId)
      .map(rowReleaseRecord);
  }

  getReleaseRecord(repoId, tagName) {
    return rowReleaseRecord(
      this.db.prepare("SELECT * FROM release_records WHERE repo_id = ? AND tag_name = ?").get(repoId, tagName)
    );
  }

  createReleaseRecord(record) {
    const id = record.id || randomId("rel");
    this.db
      .prepare(
        `INSERT INTO release_records(id, repo_id, tag_name, title, body, author, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(id, record.repoId, record.tagName, record.title || record.tagName, record.body || "", record.author || "", record.createdAt);
    return this.getReleaseRecord(record.repoId, record.tagName);
  }

  listRepositoryCollaboratorInvitations(repoId, options = {}) {
    const status = String(options.status || "").trim();
    const rows = status
      ? this.db
          .prepare("SELECT * FROM repository_collaborator_invitations WHERE repo_id = ? AND status = ? ORDER BY updated_at DESC")
          .all(repoId, status)
      : this.db
          .prepare("SELECT * FROM repository_collaborator_invitations WHERE repo_id = ? ORDER BY updated_at DESC")
          .all(repoId);
    return rows.map(rowRepositoryCollaboratorInvitation);
  }

  listUserCollaboratorInvitations(username, options = {}) {
    const status = String(options.status || "").trim();
    const rows = status
      ? this.db
          .prepare("SELECT * FROM repository_collaborator_invitations WHERE lower(username) = lower(?) AND status = ? ORDER BY updated_at DESC")
          .all(username, status)
      : this.db
          .prepare("SELECT * FROM repository_collaborator_invitations WHERE lower(username) = lower(?) ORDER BY updated_at DESC")
          .all(username);
    return rows.map(rowRepositoryCollaboratorInvitation);
  }

  getRepositoryCollaboratorInvitation(id) {
    return rowRepositoryCollaboratorInvitation(this.db.prepare("SELECT * FROM repository_collaborator_invitations WHERE id = ?").get(id));
  }

  getRepositoryCollaboratorInvitationByUser(repoId, username) {
    return rowRepositoryCollaboratorInvitation(
      this.db
        .prepare("SELECT * FROM repository_collaborator_invitations WHERE repo_id = ? AND lower(username) = lower(?)")
        .get(repoId, username)
    );
  }

  upsertRepositoryCollaboratorInvitation(invitation) {
    const id = invitation.id || randomId("rci");
    const timestamp = invitation.updatedAt || invitation.createdAt || new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO repository_collaborator_invitations(
           id, repo_id, username, permission, invited_by, status, created_at, updated_at, responded_at
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(repo_id, username) DO UPDATE SET
           permission = excluded.permission,
           invited_by = excluded.invited_by,
           status = excluded.status,
           updated_at = excluded.updated_at,
           responded_at = excluded.responded_at`
      )
      .run(
        id,
        invitation.repoId,
        invitation.username,
        invitation.permission || "read",
        invitation.invitedBy || "",
        invitation.status || "pending",
        invitation.createdAt || timestamp,
        timestamp,
        invitation.respondedAt || ""
      );
    return this.getRepositoryCollaboratorInvitationByUser(invitation.repoId, invitation.username);
  }

  updateRepositoryCollaboratorInvitation(id, changes = {}) {
    const sets = [];
    const values = [];
    const add = (key, column) => {
      if (Object.hasOwn(changes, key)) {
        sets.push(`${column} = ?`);
        values.push(changes[key]);
      }
    };
    add("permission", "permission");
    add("invitedBy", "invited_by");
    add("status", "status");
    add("updatedAt", "updated_at");
    add("respondedAt", "responded_at");
    if (!sets.length) return this.getRepositoryCollaboratorInvitation(id);
    values.push(id);
    this.db.prepare(`UPDATE repository_collaborator_invitations SET ${sets.join(", ")} WHERE id = ?`).run(...values);
    return this.getRepositoryCollaboratorInvitation(id);
  }

  deleteRepositoryCollaboratorInvitation(id) {
    return this.db.prepare("DELETE FROM repository_collaborator_invitations WHERE id = ?").run(id).changes;
  }

  listRepositoryIssueLabels(repoId) {
    return this.db
      .prepare("SELECT * FROM repository_issue_labels WHERE repo_id = ? ORDER BY name")
      .all(repoId)
      .map(rowRepositoryIssueLabel);
  }

  getRepositoryIssueLabel(repoId, id) {
    return rowRepositoryIssueLabel(this.db.prepare("SELECT * FROM repository_issue_labels WHERE repo_id = ? AND id = ?").get(repoId, id));
  }

  getRepositoryIssueLabelByName(repoId, name) {
    return rowRepositoryIssueLabel(
      this.db.prepare("SELECT * FROM repository_issue_labels WHERE repo_id = ? AND lower(name) = lower(?)").get(repoId, name)
    );
  }

  createRepositoryIssueLabel(label) {
    const id = label.id || randomId("il");
    this.db
      .prepare(
        `INSERT INTO repository_issue_labels(id, repo_id, name, color, description, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(id, label.repoId, label.name, label.color || "#64748b", label.description || "", label.createdAt, label.updatedAt || label.createdAt);
    return this.getRepositoryIssueLabel(label.repoId, id);
  }

  updateRepositoryIssueLabel(repoId, id, changes) {
    const sets = [];
    const values = [];
    const add = (key, column, value = changes[key]) => {
      if (Object.hasOwn(changes, key)) {
        sets.push(`${column} = ?`);
        values.push(value);
      }
    };
    add("name", "name");
    add("color", "color");
    add("description", "description");
    add("updatedAt", "updated_at");
    if (!sets.length) return this.getRepositoryIssueLabel(repoId, id);
    values.push(repoId, id);
    this.db.prepare(`UPDATE repository_issue_labels SET ${sets.join(", ")} WHERE repo_id = ? AND id = ?`).run(...values);
    return this.getRepositoryIssueLabel(repoId, id);
  }

  deleteRepositoryIssueLabel(repoId, id) {
    return this.db.prepare("DELETE FROM repository_issue_labels WHERE repo_id = ? AND id = ?").run(repoId, id).changes;
  }

  listRepositoryIssueTemplates(repoId) {
    return this.db
      .prepare("SELECT * FROM repository_issue_templates WHERE repo_id = ? ORDER BY updated_at DESC, title")
      .all(repoId)
      .map(rowRepositoryIssueTemplate);
  }

  getRepositoryIssueTemplate(repoId, id) {
    return rowRepositoryIssueTemplate(this.db.prepare("SELECT * FROM repository_issue_templates WHERE repo_id = ? AND id = ?").get(repoId, id));
  }

  createRepositoryIssueTemplate(template) {
    const id = template.id || randomId("it");
    this.db
      .prepare(
        `INSERT INTO repository_issue_templates(id, repo_id, title, type, body, labels_json, assignees_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        template.repoId,
        template.title,
        template.type || "讨论",
        template.body || "",
        jsonArray(template.labels),
        jsonArray(template.assignees),
        template.createdAt,
        template.updatedAt || template.createdAt
      );
    return this.getRepositoryIssueTemplate(template.repoId, id);
  }

  updateRepositoryIssueTemplate(repoId, id, changes) {
    const sets = [];
    const values = [];
    const add = (key, column, value = changes[key]) => {
      if (Object.hasOwn(changes, key)) {
        sets.push(`${column} = ?`);
        values.push(value);
      }
    };
    add("title", "title");
    add("type", "type");
    add("body", "body");
    add("labels", "labels_json", jsonArray(changes.labels));
    add("assignees", "assignees_json", jsonArray(changes.assignees));
    add("updatedAt", "updated_at");
    if (!sets.length) return this.getRepositoryIssueTemplate(repoId, id);
    values.push(repoId, id);
    this.db.prepare(`UPDATE repository_issue_templates SET ${sets.join(", ")} WHERE repo_id = ? AND id = ?`).run(...values);
    return this.getRepositoryIssueTemplate(repoId, id);
  }

  deleteRepositoryIssueTemplate(repoId, id) {
    return this.db.prepare("DELETE FROM repository_issue_templates WHERE repo_id = ? AND id = ?").run(repoId, id).changes;
  }

  listRepositories() {
    return this.db
      .prepare("SELECT * FROM repositories ORDER BY updated_at DESC")
      .all()
      .map(rowRepository);
  }

  repositoryWhere(options = {}, { includeLanguage = true, includeVisibility = true } = {}) {
    const where = [];
    const values = [];
    const repoIds = Array.isArray(options.repoIds) ? options.repoIds.filter(Boolean) : [];
    if (repoIds.length) {
      where.push(`id IN (${repoIds.map(() => "?").join(", ")})`);
      values.push(...repoIds);
    } else if (Object.hasOwn(options, "repoIds")) {
      where.push("1 = 0");
    }
    if (includeLanguage && options.language) {
      where.push("language = ?");
      values.push(options.language);
    }
    if (includeVisibility && options.visibility && options.visibility !== "all") {
      where.push("visibility = ?");
      values.push(options.visibility);
    }
    if (options.q) {
      const q = likeValue(options.q);
      where.push("(lower(owner) LIKE ? OR lower(name) LIKE ? OR lower(description) LIKE ? OR lower(language) LIKE ? OR lower(topics_json) LIKE ?)");
      values.push(q, q, q, q, q);
    }
    return { where: where.length ? ` WHERE ${where.join(" AND ")}` : "", values };
  }

  repositoryOrderBy(sort) {
    if (sort === "stars") return "stars DESC, updated_at DESC";
    if (sort === "name") return "lower(owner) ASC, lower(name) ASC";
    return "updated_at DESC";
  }

  queryRepositories(options = {}) {
    const { page, pageSize, offset } = pagination(options);
    const { where, values } = this.repositoryWhere(options);
    const total = this.db.prepare(`SELECT COUNT(*) AS total FROM repositories${where}`).get(...values)?.total || 0;
    const orderBy = this.repositoryOrderBy(options.sort);
    const repositories = this.db
      .prepare(`SELECT * FROM repositories${where} ORDER BY ${orderBy} LIMIT ? OFFSET ?`)
      .all(...values, pageSize, offset)
      .map(rowRepository);
    const languageFilter = this.repositoryWhere(options, { includeLanguage: false });
    const languageWhere = languageFilter.where
      ? `${languageFilter.where} AND language IS NOT NULL AND trim(language) <> ''`
      : " WHERE language IS NOT NULL AND trim(language) <> ''";
    const languages = this.db
      .prepare(
        `SELECT DISTINCT language FROM repositories${languageWhere}
         ORDER BY lower(language) ASC`
      )
      .all(...languageFilter.values)
      .map((row) => row.language)
      .filter(Boolean);
    return {
      repositories,
      languages,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    };
  }

  projectWhere(options = {}) {
    const where = [];
    const values = [];
    const repoIds = Array.isArray(options.repoIds) ? options.repoIds.filter(Boolean) : [];
    if (options.owner && repoIds.length) {
      where.push("(lower(owner) = lower(?) OR repo_id IN (" + repoIds.map(() => "?").join(", ") + "))");
      values.push(options.owner, ...repoIds);
    } else if (options.owner) {
      where.push("lower(owner) = lower(?)");
      values.push(options.owner);
    } else if (repoIds.length) {
      where.push(`repo_id IN (${repoIds.map(() => "?").join(", ")})`);
      values.push(...repoIds);
    } else if (Object.hasOwn(options, "repoIds")) {
      where.push("1 = 0");
    }
    if (options.repoId) {
      where.push("repo_id = ?");
      values.push(options.repoId);
    }
    if (options.q) {
      const q = likeValue(options.q);
      where.push("(lower(title) LIKE ? OR lower(description) LIKE ?)");
      values.push(q, q);
    }
    return { where: where.length ? ` WHERE ${where.join(" AND ")}` : "", values };
  }

  hydrateProject(row) {
    if (!row) return null;
    const columnRows = this.db
      .prepare("SELECT * FROM project_columns WHERE project_id = ? ORDER BY position, created_at")
      .all(row.id);
    const cardRows = this.db
      .prepare("SELECT * FROM project_cards WHERE project_id = ? ORDER BY position, created_at")
      .all(row.id)
      .map(rowProjectCard);
    const cardsByColumn = new Map();
    for (const card of cardRows) {
      if (!cardsByColumn.has(card.columnId)) cardsByColumn.set(card.columnId, []);
      cardsByColumn.get(card.columnId).push(card);
    }
    const columns = columnRows.map((column) => rowProjectColumn(column, cardsByColumn.get(column.id) || []));
    return rowProject(row, columns);
  }

  queryProjects(options = {}) {
    const { page, pageSize, offset } = pagination(options);
    const { where, values } = this.projectWhere(options);
    const total = this.db.prepare(`SELECT COUNT(*) AS total FROM projects${where}`).get(...values)?.total || 0;
    const rows = this.db
      .prepare(`SELECT * FROM projects${where} ORDER BY updated_at DESC LIMIT ? OFFSET ?`)
      .all(...values, pageSize, offset);
    return {
      projects: rows.map((row) => this.hydrateProject(row)),
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    };
  }

  getProject(id) {
    return this.hydrateProject(this.db.prepare("SELECT * FROM projects WHERE id = ?").get(id));
  }

  createProject(project, columns = []) {
    return this.transaction(() => {
      const id = project.id || randomId("proj");
      this.db
        .prepare(
          `INSERT INTO projects(id, owner, repo_id, title, description, visibility, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          id,
          project.owner,
          project.repoId || null,
          project.title,
          project.description || "",
          project.visibility === "public" ? "public" : "private",
          project.createdAt,
          project.updatedAt || project.createdAt
        );
      const insertColumn = this.db.prepare(
        `INSERT INTO project_columns(id, project_id, title, position, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      );
      const fallbackColumns = columns.length ? columns : ["待处理", "进行中", "已完成"];
      fallbackColumns.forEach((title, index) => {
        insertColumn.run(randomId("pc"), id, String(title || "").trim() || `列 ${index + 1}`, index + 1, project.createdAt, project.updatedAt || project.createdAt);
      });
      return this.getProject(id);
    });
  }

  addProjectCard(projectId, columnId, card) {
    const project = this.getProject(projectId);
    if (!project) return null;
    const column = (project.columns || []).find((item) => item.id === columnId);
    if (!column) return null;
    const position =
      (this.db.prepare("SELECT COALESCE(MAX(position), 0) + 1 AS next FROM project_cards WHERE project_id = ? AND column_id = ?").get(projectId, columnId)
        ?.next || 1);
    const createdAt = card.createdAt || new Date().toISOString();
    const id = card.id || randomId("pcard");
    this.db
      .prepare(
        `INSERT INTO project_cards(id, project_id, column_id, subject_type, subject_id, title, url, note, position, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        projectId,
        columnId,
        card.subjectType || "note",
        card.subjectId || "",
        card.title,
        card.url || "",
        card.note || "",
        position,
        createdAt,
        card.updatedAt || createdAt
      );
    this.db.prepare("UPDATE projects SET updated_at = ? WHERE id = ?").run(card.updatedAt || createdAt, projectId);
    return this.getProject(projectId);
  }

  discussionWhere(options = {}, { includeStatus = true, includeCategory = true } = {}) {
    const where = [];
    const values = [];
    const repoIds = Array.isArray(options.repoIds) ? options.repoIds.filter(Boolean) : [];
    if (options.repoId) {
      if (Object.hasOwn(options, "repoIds") && !repoIds.includes(options.repoId)) {
        where.push("1 = 0");
      } else {
        where.push("repo_id = ?");
        values.push(options.repoId);
      }
    } else if (repoIds.length) {
      where.push(`repo_id IN (${repoIds.map(() => "?").join(", ")})`);
      values.push(...repoIds);
    } else if (Object.hasOwn(options, "repoIds")) {
      where.push("1 = 0");
    }
    if (includeStatus && options.status && options.status !== "all") {
      where.push("status = ?");
      values.push(options.status);
    }
    if (includeCategory && options.category && options.category !== "all") {
      where.push("category = ?");
      values.push(options.category);
    }
    if (options.author) {
      where.push("lower(author) = lower(?)");
      values.push(options.author);
    }
    if (options.q) {
      const q = likeValue(options.q);
      where.push("(lower(title) LIKE ? OR lower(body) LIKE ? OR lower(author) LIKE ? OR lower(category) LIKE ?)");
      values.push(q, q, q, q);
    }
    return { where: where.length ? ` WHERE ${where.join(" AND ")}` : "", values };
  }

  hydrateDiscussion(row) {
    if (!row) return null;
    const comments = this.db
      .prepare("SELECT * FROM discussion_comments WHERE discussion_id = ? ORDER BY position, created_at")
      .all(row.id)
      .map(rowDiscussionComment);
    return rowDiscussion(row, comments);
  }

  nextDiscussionNumber(repoId) {
    return (this.db.prepare("SELECT COALESCE(MAX(number), 0) + 1 AS next FROM discussions WHERE repo_id = ?").get(repoId)?.next || 1);
  }

  queryDiscussions(options = {}) {
    const { page, pageSize, offset } = pagination(options);
    const { where, values } = this.discussionWhere(options);
    const total = this.db.prepare(`SELECT COUNT(*) AS total FROM discussions${where}`).get(...values)?.total || 0;
    const rows = this.db
      .prepare(`SELECT * FROM discussions${where} ORDER BY pinned DESC, updated_at DESC, number DESC LIMIT ? OFFSET ?`)
      .all(...values, pageSize, offset);
    const countFilter = this.discussionWhere(options, { includeStatus: false, includeCategory: false });
    const counts = { all: 0, open: 0, closed: 0 };
    for (const row of this.db.prepare(`SELECT status, COUNT(*) AS total FROM discussions${countFilter.where} GROUP BY status`).all(...countFilter.values)) {
      counts[row.status] = row.total || 0;
      counts.all += row.total || 0;
    }
    const categories = this.db
      .prepare(
        `SELECT DISTINCT category FROM discussions${countFilter.where}
         ORDER BY lower(category) ASC`
      )
      .all(...countFilter.values)
      .map((row) => row.category)
      .filter(Boolean);
    return {
      discussions: rows.map((row) => this.hydrateDiscussion(row)),
      counts,
      categories,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    };
  }

  getDiscussion(id) {
    return this.hydrateDiscussion(this.db.prepare("SELECT * FROM discussions WHERE id = ?").get(id));
  }

  getDiscussionByNumber(repoId, number) {
    return this.hydrateDiscussion(this.db.prepare("SELECT * FROM discussions WHERE repo_id = ? AND number = ?").get(repoId, number));
  }

  createDiscussion(discussion) {
    return this.transaction(() => {
      const id = discussion.id || randomId("disc");
      const number = discussion.number || this.nextDiscussionNumber(discussion.repoId);
      this.db
        .prepare(
          `INSERT INTO discussions(id, repo_id, number, title, category, author, body, status, pinned, locked, answer_comment_id, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          id,
          discussion.repoId,
          number,
          discussion.title,
          discussion.category || "讨论",
          discussion.author || "",
          discussion.body || "",
          discussion.status || "open",
          discussion.pinned ? 1 : 0,
          discussion.locked ? 1 : 0,
          discussion.answerCommentId || "",
          discussion.createdAt,
          discussion.updatedAt || discussion.createdAt
        );
      return this.getDiscussion(id);
    });
  }

  addDiscussionComment(discussionId, comment) {
    const position =
      (this.db.prepare("SELECT COALESCE(MAX(position), 0) + 1 AS next FROM discussion_comments WHERE discussion_id = ?").get(discussionId)?.next ||
        1);
    this.db
      .prepare(
        `INSERT INTO discussion_comments(id, discussion_id, position, author, body, created_at, updated_at, deleted_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, NULL)`
      )
      .run(comment.id || randomId("dcc"), discussionId, position, comment.author || "", comment.body || "", comment.createdAt, comment.updatedAt || comment.createdAt);
    this.db.prepare("UPDATE discussions SET updated_at = ? WHERE id = ?").run(comment.updatedAt || comment.createdAt, discussionId);
    return this.getDiscussion(discussionId);
  }

  listRepositoryStats() {
    const stats = {};
    const issueRows = this.db
      .prepare(
        `SELECT
           repo_id,
           COUNT(*) AS issue_count,
           SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS open_issues,
           SUM(CASE WHEN status = 'closed' THEN 1 ELSE 0 END) AS closed_issues
         FROM issues
         GROUP BY repo_id`
      )
      .all();
    const pullRows = this.db
      .prepare(
        `SELECT
           repo_id,
           COUNT(*) AS pull_request_count,
           SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS open_pull_requests
         FROM pull_requests
         GROUP BY repo_id`
      )
      .all();

    for (const row of issueRows) {
      stats[row.repo_id] = {
        issueCount: row.issue_count || 0,
        openIssues: row.open_issues || 0,
        closedIssues: row.closed_issues || 0,
        pullRequestCount: 0,
        openPullRequests: 0,
      };
    }

    for (const row of pullRows) {
      stats[row.repo_id] = {
        issueCount: stats[row.repo_id]?.issueCount || 0,
        openIssues: stats[row.repo_id]?.openIssues || 0,
        closedIssues: stats[row.repo_id]?.closedIssues || 0,
        pullRequestCount: row.pull_request_count || 0,
        openPullRequests: row.open_pull_requests || 0,
      };
    }

    return stats;
  }

  getRepository(owner, name) {
    return rowRepository(
      this.db.prepare("SELECT * FROM repositories WHERE lower(owner) = lower(?) AND lower(name) = lower(?)").get(owner, name)
    );
  }

  getRepositoryById(id) {
    return rowRepository(this.db.prepare("SELECT * FROM repositories WHERE id = ?").get(id));
  }

  syncRepositoryTopics(repoId, topics, createdAt = new Date().toISOString()) {
    this.db.prepare("DELETE FROM repository_topics WHERE repo_id = ?").run(repoId);
    const statement = this.db.prepare("INSERT OR IGNORE INTO repository_topics(repo_id, topic, created_at) VALUES (?, ?, ?)");
    for (const topic of relationValues(topics)) {
      statement.run(repoId, topic, createdAt);
    }
  }

  syncIssueLabels(issueId, repoId, labels, createdAt = new Date().toISOString()) {
    this.db.prepare("DELETE FROM issue_labels WHERE issue_id = ?").run(issueId);
    const statement = this.db.prepare("INSERT OR IGNORE INTO issue_labels(issue_id, repo_id, label, created_at) VALUES (?, ?, ?, ?)");
    for (const label of relationValues(labels)) {
      statement.run(issueId, repoId, label, createdAt);
    }
  }

  syncIssueAssignees(issueId, repoId, assignees, createdAt = new Date().toISOString()) {
    this.db.prepare("DELETE FROM issue_assignees WHERE issue_id = ?").run(issueId);
    const statement = this.db.prepare("INSERT OR IGNORE INTO issue_assignees(issue_id, repo_id, username, created_at) VALUES (?, ?, ?, ?)");
    for (const username of relationValues(assignees)) {
      statement.run(issueId, repoId, username, createdAt);
    }
  }

  createRepository(repo) {
    return this.transaction(() => {
      const id = repo.id || randomId("r");
      const timestamp = repo.createdAt || repo.updatedAt || new Date().toISOString();
      this.db
        .prepare(
          `INSERT INTO repositories(id, owner, name, description, visibility, topics_json, language, stars, forks, watchers, default_branch, license, initial_commit, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          id,
          repo.owner,
          repo.name,
          repo.description || "",
          repo.visibility || "public",
          jsonArray(repo.topics),
          repo.language || "",
          repo.stars || 0,
          repo.forks || 0,
          0,
          repo.defaultBranch || "main",
          repo.license || "",
          repo.initialCommit || "",
          repo.createdAt,
          repo.updatedAt
        );
      this.syncRepositoryTopics(id, repo.topics, timestamp);
      if (repo.owner && repo.watchers !== 0) {
        this.db
          .prepare("INSERT OR IGNORE INTO repository_watchers(repo_id, username, created_at) VALUES (?, ?, ?)")
          .run(id, repo.owner, timestamp);
      }
      const watchers = this.db.prepare("SELECT COUNT(*) AS total FROM repository_watchers WHERE repo_id = ?").get(id)?.total || 0;
      this.db.prepare("UPDATE repositories SET watchers = ? WHERE id = ?").run(watchers, id);
      return this.getRepository(repo.owner, repo.name);
    });
  }

  updateRepository(id, changes) {
    const sets = [];
    const values = [];
    const add = (key, column, value = changes[key]) => {
      if (Object.hasOwn(changes, key)) {
        sets.push(`${column} = ?`);
        values.push(value);
      }
    };

    add("description", "description");
    add("visibility", "visibility");
    add("topics", "topics_json", jsonArray(changes.topics));
    add("language", "language");
    add("stars", "stars");
    add("forks", "forks");
    add("watchers", "watchers");
    add("defaultBranch", "default_branch");
    add("license", "license");
    add("initialCommit", "initial_commit");
    add("updatedAt", "updated_at");

    if (!sets.length) return this.getRepositoryById(id);
    values.push(id);
    this.db.prepare(`UPDATE repositories SET ${sets.join(", ")} WHERE id = ?`).run(...values);
    if (Object.hasOwn(changes, "topics")) {
      this.syncRepositoryTopics(id, changes.topics, changes.updatedAt || new Date().toISOString());
    }
    return this.getRepositoryById(id);
  }

  isRepositoryStarred(repoId, username) {
    if (!repoId || !username) return false;
    return Boolean(
      this.db
        .prepare("SELECT 1 FROM repository_stars WHERE repo_id = ? AND lower(username) = lower(?)")
        .get(repoId, username)
    );
  }

  setRepositoryStar(repoId, username, starred, updatedAt) {
    if (starred) {
      this.db
        .prepare("INSERT OR IGNORE INTO repository_stars(repo_id, username, created_at) VALUES (?, ?, ?)")
        .run(repoId, username, updatedAt);
    } else {
      this.db.prepare("DELETE FROM repository_stars WHERE repo_id = ? AND lower(username) = lower(?)").run(repoId, username);
    }
    const total = this.db.prepare("SELECT COUNT(*) AS total FROM repository_stars WHERE repo_id = ?").get(repoId)?.total || 0;
    this.db.prepare("UPDATE repositories SET stars = ?, updated_at = ? WHERE id = ?").run(total, updatedAt, repoId);
    return this.getRepositoryById(repoId);
  }

  isRepositoryWatched(repoId, username) {
    if (!repoId || !username) return false;
    return Boolean(
      this.db
        .prepare("SELECT 1 FROM repository_watchers WHERE repo_id = ? AND lower(username) = lower(?)")
        .get(repoId, username)
    );
  }

  setRepositoryWatch(repoId, username, watched, updatedAt) {
    if (watched) {
      this.db
        .prepare("INSERT OR IGNORE INTO repository_watchers(repo_id, username, created_at) VALUES (?, ?, ?)")
        .run(repoId, username, updatedAt);
    } else {
      this.db.prepare("DELETE FROM repository_watchers WHERE repo_id = ? AND lower(username) = lower(?)").run(repoId, username);
    }
    const total = this.db.prepare("SELECT COUNT(*) AS total FROM repository_watchers WHERE repo_id = ?").get(repoId)?.total || 0;
    this.db.prepare("UPDATE repositories SET watchers = ?, updated_at = ? WHERE id = ?").run(total, updatedAt, repoId);
    return this.getRepositoryById(repoId);
  }

  incrementRepositoryStars(id, updatedAt) {
    const total = this.db.prepare("SELECT COUNT(*) AS total FROM repository_stars WHERE repo_id = ?").get(id)?.total || 0;
    this.db.prepare("UPDATE repositories SET stars = ?, updated_at = ? WHERE id = ?").run(total, updatedAt, id);
    return this.getRepositoryById(id);
  }

  deleteRepository(id) {
    return this.transaction(() => {
      this.db.prepare("DELETE FROM search_index WHERE repo_id = ?").run(id);
      this.db.prepare("DELETE FROM search_terms WHERE repo_id = ?").run(id);
      this.db.prepare("DELETE FROM search_index_meta WHERE repo_id = ?").run(id);
      return this.db.prepare("DELETE FROM repositories WHERE id = ?").run(id).changes;
    });
  }

  listBranchProtections(repoId) {
    return this.db
      .prepare("SELECT * FROM branch_protections WHERE repo_id = ? ORDER BY branch")
      .all(repoId)
      .map(rowBranchProtection);
  }

  getBranchProtection(repoId, branch) {
    return rowBranchProtection(
      this.db
        .prepare("SELECT * FROM branch_protections WHERE repo_id = ? AND branch = ?")
        .get(repoId, String(branch || "").trim())
    );
  }

  upsertBranchProtection(protection) {
    const repoId = protection.repoId;
    const branch = String(protection.branch || "").trim();
    const timestamp = protection.updatedAt || protection.createdAt || new Date().toISOString();
    if (!repoId || !branch) return null;
    this.db
      .prepare(
        `INSERT INTO branch_protections(repo_id, branch, block_direct_push, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(repo_id, branch) DO UPDATE SET
           block_direct_push = excluded.block_direct_push,
           updated_at = excluded.updated_at`
      )
      .run(repoId, branch, protection.blockDirectPush === false ? 0 : 1, protection.createdAt || timestamp, timestamp);
    return this.getBranchProtection(repoId, branch);
  }

  deleteBranchProtection(repoId, branch) {
    return this.db
      .prepare("DELETE FROM branch_protections WHERE repo_id = ? AND branch = ?")
      .run(repoId, String(branch || "").trim()).changes;
  }

  branchBlocksDirectPush(repoId, branch) {
    const protection = this.getBranchProtection(repoId, branch);
    return Boolean(protection?.blockDirectPush);
  }

  nextIssueNumber(repoId) {
    return (this.db.prepare("SELECT COALESCE(MAX(number), 0) + 1 AS next FROM issues WHERE repo_id = ?").get(repoId)?.next || 1);
  }

  issueWhere(options = {}, { includeStatus = true } = {}) {
    const where = [];
    const values = [];
    const repoIds = Array.isArray(options.repoIds) ? options.repoIds.filter(Boolean) : [];
    if (repoIds.length) {
      where.push(`repo_id IN (${repoIds.map(() => "?").join(", ")})`);
      values.push(...repoIds);
    } else if (Object.hasOwn(options, "repoIds")) {
      where.push("1 = 0");
    }
    if (options.repoId) {
      where.push("repo_id = ?");
      values.push(options.repoId);
    }
    if (includeStatus && options.status && options.status !== "all") {
      where.push("status = ?");
      values.push(options.status);
    }
    if (options.type) {
      where.push("type = ?");
      values.push(options.type);
    }
    if (options.author) {
      where.push("lower(author) = lower(?)");
      values.push(options.author);
    }
    if (options.label) {
      where.push(
        `EXISTS (
          SELECT 1 FROM issue_labels
          WHERE issue_labels.issue_id = issues.id
            AND lower(issue_labels.label) = lower(?)
        )`
      );
      values.push(options.label);
    }
    if (options.assignee) {
      where.push(
        `EXISTS (
          SELECT 1 FROM issue_assignees
          WHERE issue_assignees.issue_id = issues.id
            AND lower(issue_assignees.username) = lower(?)
        )`
      );
      values.push(options.assignee);
    }
    if (options.q) {
      const q = likeValue(options.q);
      where.push(
        `(lower(title) LIKE ?
          OR lower(type) LIKE ?
          OR lower(author) LIKE ?
          OR lower(labels_json) LIKE ?
          OR EXISTS (
            SELECT 1 FROM issue_labels
            WHERE issue_labels.issue_id = issues.id
              AND lower(issue_labels.label) LIKE ?
          )
          OR EXISTS (
            SELECT 1 FROM issue_comments
            WHERE issue_comments.issue_id = issues.id
              AND issue_comments.deleted_at IS NULL
              AND lower(issue_comments.body) LIKE ?
          ))`
      );
      values.push(q, q, q, q, q, q);
    }
    return { where: where.length ? ` WHERE ${where.join(" AND ")}` : "", values };
  }

  listIssues(options = {}) {
    const { where, values } = this.issueWhere(options);
    const sql = `SELECT * FROM issues${where} ORDER BY updated_at DESC`;
    return this.db.prepare(sql).all(...values).map((row) => this.hydrateIssue(row));
  }

  countIssues(options = {}) {
    const { where, values } = this.issueWhere(options);
    return this.db.prepare(`SELECT COUNT(*) AS total FROM issues${where}`).get(...values)?.total || 0;
  }

  issueStatusCounts(options = {}) {
    const { where, values } = this.issueWhere(options, { includeStatus: false });
    const rows = this.db.prepare(`SELECT status, COUNT(*) AS total FROM issues${where} GROUP BY status`).all(...values);
    const counts = { open: 0, closed: 0 };
    for (const row of rows) counts[row.status] = row.total || 0;
    return counts;
  }

  queryIssues(options = {}) {
    const { page, pageSize, offset } = pagination(options);
    const { where, values } = this.issueWhere(options);
    const sql = `SELECT * FROM issues${where} ORDER BY updated_at DESC LIMIT ? OFFSET ?`;
    const total = this.countIssues(options);
    return {
      issues: this.db.prepare(sql).all(...values, pageSize, offset).map((row) => this.hydrateIssue(row)),
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
      counts: this.issueStatusCounts(options),
    };
  }

  getIssue(repoId, number) {
    const row = this.db.prepare("SELECT * FROM issues WHERE repo_id = ? AND number = ?").get(repoId, number);
    return this.hydrateIssue(row);
  }

  getIssueById(id) {
    return this.hydrateIssue(this.db.prepare("SELECT * FROM issues WHERE id = ?").get(id));
  }

  hydrateIssue(row) {
    if (!row) return null;
    const comments = this.db
      .prepare("SELECT * FROM issue_comments WHERE issue_id = ? ORDER BY position")
      .all(row.id)
      .map(rowIssueComment);
    return rowIssue(row, comments);
  }

  createIssue(issue) {
    return this.transaction(() => {
      const issueId = issue.id || randomId("i");
      this.db
        .prepare(
          `INSERT INTO issues(id, repo_id, number, title, status, type, author, labels_json, assignees_json, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          issueId,
          issue.repoId,
          issue.number || this.nextIssueNumber(issue.repoId),
          issue.title,
          issue.status || "open",
          issue.type || "",
          issue.author || "",
          jsonArray(issue.labels),
          jsonArray(issue.assignees),
          issue.createdAt,
          issue.updatedAt
        );
      this.syncIssueLabels(issueId, issue.repoId, issue.labels, issue.createdAt || issue.updatedAt || new Date().toISOString());
      this.syncIssueAssignees(issueId, issue.repoId, issue.assignees, issue.createdAt || issue.updatedAt || new Date().toISOString());
      for (const comment of issue.comments || []) {
        this.addIssueComment(issueId, comment);
      }
      return this.getIssueById(issueId);
    });
  }

  updateIssue(id, changes) {
    const sets = [];
    const values = [];
    const add = (key, column, value = changes[key]) => {
      if (Object.hasOwn(changes, key)) {
        sets.push(`${column} = ?`);
        values.push(value);
      }
    };

    add("title", "title");
    add("status", "status");
    add("type", "type");
    add("labels", "labels_json", jsonArray(changes.labels));
    add("assignees", "assignees_json", jsonArray(changes.assignees));
    add("updatedAt", "updated_at");

    if (!sets.length) return this.getIssueById(id);
    values.push(id);
    this.db.prepare(`UPDATE issues SET ${sets.join(", ")} WHERE id = ?`).run(...values);
    const updatedIssue = this.getIssueById(id);
    if (!updatedIssue) return null;
    if (Object.hasOwn(changes, "labels")) {
      this.syncIssueLabels(id, updatedIssue.repoId, changes.labels, changes.updatedAt || new Date().toISOString());
    }
    if (Object.hasOwn(changes, "assignees")) {
      this.syncIssueAssignees(id, updatedIssue.repoId, changes.assignees, changes.updatedAt || new Date().toISOString());
    }
    return this.getIssueById(id);
  }

  updateIssueRootComment(issueId, changes) {
    const body = Object.hasOwn(changes, "body") ? String(changes.body || "") : null;
    if (body === null) return this.getIssueById(issueId);
    const existing = this.db.prepare("SELECT id FROM issue_comments WHERE issue_id = ? AND position = 1").get(issueId);
    if (existing) {
      this.db.prepare("UPDATE issue_comments SET body = ?, updated_at = ?, deleted_at = NULL WHERE id = ?").run(body, changes.updatedAt, existing.id);
    } else {
      this.db
        .prepare(
          `INSERT INTO issue_comments(id, issue_id, position, author, body, created_at, updated_at)
           VALUES (?, ?, 1, ?, ?, ?, ?)`
        )
        .run(changes.id || randomId("ic"), issueId, changes.author || "", body, changes.updatedAt, changes.updatedAt);
    }
    return this.getIssueById(issueId);
  }

  deleteIssue(id) {
    return this.db.prepare("DELETE FROM issues WHERE id = ?").run(id).changes;
  }

  addIssueComment(issueId, comment) {
    const position = this.db.prepare("SELECT COALESCE(MAX(position), 0) + 1 AS next FROM issue_comments WHERE issue_id = ?").get(issueId).next;
    this.db
      .prepare(
        `INSERT INTO issue_comments(id, issue_id, position, author, body, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(comment.id || randomId("ic"), issueId, position, comment.author || "", comment.body || "", comment.createdAt, comment.updatedAt || comment.createdAt);
    return this.getIssueById(issueId);
  }

  getIssueComment(issueId, commentId) {
    return rowIssueComment(this.db.prepare("SELECT * FROM issue_comments WHERE issue_id = ? AND id = ?").get(issueId, commentId));
  }

  updateIssueComment(issueId, commentId, changes) {
    this.db
      .prepare("UPDATE issue_comments SET body = ?, updated_at = ?, deleted_at = NULL WHERE issue_id = ? AND id = ? AND deleted_at IS NULL")
      .run(String(changes.body || ""), changes.updatedAt, issueId, commentId);
    return this.getIssueById(issueId);
  }

  deleteIssueComment(issueId, commentId, deletedAt) {
    this.db
      .prepare("UPDATE issue_comments SET updated_at = ?, deleted_at = ? WHERE issue_id = ? AND id = ? AND deleted_at IS NULL")
      .run(deletedAt, deletedAt, issueId, commentId);
    return this.getIssueById(issueId);
  }

  nextPullRequestNumber(repoId) {
    return (this.db.prepare("SELECT COALESCE(MAX(number), 0) + 1 AS next FROM pull_requests WHERE repo_id = ?").get(repoId)?.next || 1);
  }

  pullRequestWhere(options = {}, { includeStatus = true } = {}) {
    const where = [];
    const values = [];
    const repoIds = Array.isArray(options.repoIds) ? options.repoIds.filter(Boolean) : [];
    if (repoIds.length) {
      where.push(`repo_id IN (${repoIds.map(() => "?").join(", ")})`);
      values.push(...repoIds);
    } else if (Object.hasOwn(options, "repoIds")) {
      where.push("1 = 0");
    }
    if (options.repoId) {
      where.push("repo_id = ?");
      values.push(options.repoId);
    }
    if (includeStatus && options.status && options.status !== "all") {
      where.push("status = ?");
      values.push(options.status);
    }
    if (options.author) {
      where.push("lower(author) = lower(?)");
      values.push(options.author);
    }
    if (options.branch) {
      where.push("lower(base_branch) = lower(?)");
      values.push(options.branch);
    }
    if (options.review && options.review !== "all") {
      if (options.review === "approved") {
        where.push("EXISTS (SELECT 1 FROM pull_request_reviews WHERE pull_request_reviews.pull_request_id = pull_requests.id AND state = 'approved')");
      } else if (options.review === "changes" || options.review === "changes_requested") {
        where.push("EXISTS (SELECT 1 FROM pull_request_reviews WHERE pull_request_reviews.pull_request_id = pull_requests.id AND state = 'changes_requested')");
      } else if (options.review === "commented") {
        where.push("EXISTS (SELECT 1 FROM pull_request_reviews WHERE pull_request_reviews.pull_request_id = pull_requests.id AND state = 'commented')");
      } else if (options.review === "none") {
        where.push("NOT EXISTS (SELECT 1 FROM pull_request_reviews WHERE pull_request_reviews.pull_request_id = pull_requests.id)");
      }
    }
    if (options.q) {
      const q = likeValue(options.q);
      where.push(
        `(lower(title) LIKE ?
          OR lower(body) LIKE ?
          OR lower(author) LIKE ?
          OR lower(base_branch) LIKE ?
          OR lower(head_branch) LIKE ?
          OR EXISTS (
            SELECT 1 FROM pull_request_comments
            WHERE pull_request_comments.pull_request_id = pull_requests.id
              AND pull_request_comments.deleted_at IS NULL
              AND lower(pull_request_comments.body) LIKE ?
          ))`
      );
      values.push(q, q, q, q, q, q);
    }
    return { where: where.length ? ` WHERE ${where.join(" AND ")}` : "", values };
  }

  listPullRequests(options = {}) {
    const { where, values } = this.pullRequestWhere(options);
    const sql = `SELECT * FROM pull_requests${where} ORDER BY updated_at DESC`;
    return this.db.prepare(sql).all(...values).map((row) => this.hydratePullRequest(row));
  }

  countPullRequests(options = {}) {
    const { where, values } = this.pullRequestWhere(options);
    return this.db.prepare(`SELECT COUNT(*) AS total FROM pull_requests${where}`).get(...values)?.total || 0;
  }

  pullRequestStatusCounts(options = {}) {
    const { where, values } = this.pullRequestWhere(options, { includeStatus: false });
    const rows = this.db.prepare(`SELECT status, COUNT(*) AS total FROM pull_requests${where} GROUP BY status`).all(...values);
    const counts = { open: 0, closed: 0, merged: 0 };
    for (const row of rows) counts[row.status] = row.total || 0;
    return counts;
  }

  listPullRequestBaseBranches(options = {}) {
    const { where, values } = this.pullRequestWhere({ ...options, branch: "" }, { includeStatus: false });
    const branchWhere = where ? `${where} AND trim(base_branch) <> ''` : " WHERE trim(base_branch) <> ''";
    return this.db
      .prepare(`SELECT DISTINCT base_branch FROM pull_requests${branchWhere} ORDER BY lower(base_branch)`)
      .all(...values)
      .map((row) => row.base_branch)
      .filter(Boolean);
  }

  queryPullRequests(options = {}) {
    const { page, pageSize, offset } = pagination(options);
    const { where, values } = this.pullRequestWhere(options);
    const sql = `SELECT * FROM pull_requests${where} ORDER BY updated_at DESC LIMIT ? OFFSET ?`;
    const total = this.countPullRequests(options);
    return {
      pullRequests: this.db.prepare(sql).all(...values, pageSize, offset).map((row) => this.hydratePullRequest(row)),
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
      counts: this.pullRequestStatusCounts(options),
    };
  }

  getPullRequest(repoId, number) {
    const row = this.db.prepare("SELECT * FROM pull_requests WHERE repo_id = ? AND number = ?").get(repoId, number);
    return this.hydratePullRequest(row);
  }

  getPullRequestById(id) {
    return this.hydratePullRequest(this.db.prepare("SELECT * FROM pull_requests WHERE id = ?").get(id));
  }

  hydratePullRequest(row) {
    if (!row) return null;
    const comments = this.db
      .prepare("SELECT * FROM pull_request_comments WHERE pull_request_id = ? ORDER BY position")
      .all(row.id)
      .map(rowPullRequestComment);
    const linkedIssues = this.db
      .prepare(
        `SELECT issues.*
         FROM issues
         INNER JOIN pull_request_issue_links ON pull_request_issue_links.issue_id = issues.id
         WHERE pull_request_issue_links.pull_request_id = ?
         ORDER BY issues.number`
      )
      .all(row.id)
      .map((issueRow) => rowIssue(issueRow, []));
    const reviews = this.db
      .prepare("SELECT * FROM pull_request_reviews WHERE pull_request_id = ? ORDER BY created_at")
      .all(row.id)
      .map(rowPullRequestReview);
    const lineComments = this.db
      .prepare("SELECT * FROM pull_request_line_comments WHERE pull_request_id = ? ORDER BY created_at")
      .all(row.id)
      .map(rowPullRequestLineComment);
    return rowPullRequest(row, comments, linkedIssues, reviews, lineComments);
  }

  createPullRequest(pullRequest) {
    return this.transaction(() => {
      const pullRequestId = pullRequest.id || randomId("pr");
      this.db
        .prepare(
          `INSERT INTO pull_requests(id, repo_id, number, title, body, author, base_branch, head_branch, status, created_at, updated_at, merged_at, merged_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          pullRequestId,
          pullRequest.repoId,
          pullRequest.number || this.nextPullRequestNumber(pullRequest.repoId),
          pullRequest.title,
          pullRequest.body || "",
          pullRequest.author || "",
          pullRequest.baseBranch,
          pullRequest.headBranch,
          pullRequest.status || "open",
          pullRequest.createdAt,
          pullRequest.updatedAt,
          pullRequest.mergedAt || null,
          pullRequest.mergedBy || null
        );
      for (const comment of pullRequest.comments || []) {
        this.addPullRequestComment(pullRequestId, comment);
      }
      for (const issueId of pullRequest.linkedIssueIds || []) {
        this.linkPullRequestIssue(pullRequestId, issueId, pullRequest.createdAt);
      }
      return this.getPullRequestById(pullRequestId);
    });
  }

  updatePullRequest(id, changes) {
    const sets = [];
    const values = [];
    const add = (key, column, value = changes[key]) => {
      if (Object.hasOwn(changes, key)) {
        sets.push(`${column} = ?`);
        values.push(value);
      }
    };

    add("title", "title");
    add("body", "body");
    add("baseBranch", "base_branch");
    add("headBranch", "head_branch");
    add("status", "status");
    add("updatedAt", "updated_at");
    add("mergedAt", "merged_at");
    add("mergedBy", "merged_by");
    add("mergeCommit", "merge_commit");
    add("mergeStrategy", "merge_strategy");

    if (!sets.length) return this.getPullRequestById(id);
    values.push(id);
    this.db.prepare(`UPDATE pull_requests SET ${sets.join(", ")} WHERE id = ?`).run(...values);
    return this.getPullRequestById(id);
  }

  addPullRequestComment(pullRequestId, comment) {
    const position = this.db
      .prepare("SELECT COALESCE(MAX(position), 0) + 1 AS next FROM pull_request_comments WHERE pull_request_id = ?")
      .get(pullRequestId).next;
    this.db
      .prepare(
        `INSERT INTO pull_request_comments(id, pull_request_id, position, author, body, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(comment.id || randomId("prc"), pullRequestId, position, comment.author || "", comment.body || "", comment.createdAt, comment.updatedAt || comment.createdAt);
    return this.getPullRequestById(pullRequestId);
  }

  getPullRequestComment(pullRequestId, commentId) {
    return rowPullRequestComment(this.db.prepare("SELECT * FROM pull_request_comments WHERE pull_request_id = ? AND id = ?").get(pullRequestId, commentId));
  }

  updatePullRequestComment(pullRequestId, commentId, changes) {
    this.db
      .prepare("UPDATE pull_request_comments SET body = ?, updated_at = ?, deleted_at = NULL WHERE pull_request_id = ? AND id = ? AND deleted_at IS NULL")
      .run(String(changes.body || ""), changes.updatedAt, pullRequestId, commentId);
    return this.getPullRequestById(pullRequestId);
  }

  deletePullRequestComment(pullRequestId, commentId, deletedAt) {
    this.db
      .prepare("UPDATE pull_request_comments SET updated_at = ?, deleted_at = ? WHERE pull_request_id = ? AND id = ? AND deleted_at IS NULL")
      .run(deletedAt, deletedAt, pullRequestId, commentId);
    return this.getPullRequestById(pullRequestId);
  }

  linkPullRequestIssue(pullRequestId, issueId, createdAt) {
    this.db
      .prepare(
        `INSERT OR IGNORE INTO pull_request_issue_links(pull_request_id, issue_id, created_at)
         VALUES (?, ?, ?)`
      )
      .run(pullRequestId, issueId, createdAt);
    return this.getPullRequestById(pullRequestId);
  }

  addPullRequestReview(pullRequestId, review) {
    const id = review.id || randomId("prr");
    this.db
      .prepare(
        `INSERT INTO pull_request_reviews(id, pull_request_id, author, state, body, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(id, pullRequestId, review.author || "", review.state || "commented", review.body || "", review.createdAt);
    return this.getPullRequestById(pullRequestId);
  }

  addPullRequestLineComment(pullRequestId, comment) {
    const id = comment.id || randomId("prlc");
    this.db
      .prepare(
        `INSERT INTO pull_request_line_comments(id, pull_request_id, author, file_path, old_line, new_line, side, body, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        pullRequestId,
        comment.author || "",
        comment.filePath || "",
        comment.oldLine || null,
        comment.newLine || null,
        comment.side || "right",
        comment.body || "",
        comment.createdAt,
        comment.updatedAt || comment.createdAt
      );
    return this.getPullRequestById(pullRequestId);
  }

  getPullRequestLineComment(pullRequestId, commentId) {
    return rowPullRequestLineComment(this.db.prepare("SELECT * FROM pull_request_line_comments WHERE pull_request_id = ? AND id = ?").get(pullRequestId, commentId));
  }

  updatePullRequestLineComment(pullRequestId, commentId, changes) {
    this.db
      .prepare("UPDATE pull_request_line_comments SET body = ?, updated_at = ?, deleted_at = NULL WHERE pull_request_id = ? AND id = ? AND deleted_at IS NULL")
      .run(String(changes.body || ""), changes.updatedAt, pullRequestId, commentId);
    return this.getPullRequestById(pullRequestId);
  }

  deletePullRequestLineComment(pullRequestId, commentId, deletedAt) {
    this.db
      .prepare("UPDATE pull_request_line_comments SET updated_at = ?, deleted_at = ? WHERE pull_request_id = ? AND id = ? AND deleted_at IS NULL")
      .run(deletedAt, deletedAt, pullRequestId, commentId);
    return this.getPullRequestById(pullRequestId);
  }
}

function openDatabase(dbPath = DEFAULT_DB_PATH) {
  return new ZhuaDatabase(dbPath);
}

module.exports = {
  DEFAULT_DB_PATH,
  ZhuaDatabase,
  openDatabase,
};
