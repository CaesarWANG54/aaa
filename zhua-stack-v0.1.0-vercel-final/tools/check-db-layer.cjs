const fs = require("fs");
const os = require("os");
const path = require("path");
const { openDatabase, DEFAULT_DB_PATH } = require("../db");

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "zhua-db-layer-"));
const tempDbPath = path.join(tempDir, "app.db");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

try {
  fs.copyFileSync(DEFAULT_DB_PATH, tempDbPath);
  const db = openDatabase(tempDbPath);
  const now = new Date().toISOString();

  try {
    assert(db.getSchemaVersion() === "39", "schema version should be 39");
    const indexNames = new Set(db.db.prepare("SELECT name FROM sqlite_schema WHERE type = 'index'").all().map((row) => row.name));
    for (const indexName of [
      "idx_repositories_updated",
      "idx_captcha_expires",
      "idx_sms_phone_created",
      "idx_sms_ip_created",
      "idx_sms_codes_phone_purpose_created",
      "idx_sms_codes_expires",
      "idx_users_status",
      "idx_repository_stars_username",
      "idx_projects_owner_updated",
      "idx_projects_repo_updated",
      "idx_project_columns_project_position",
      "idx_project_cards_column_position",
      "idx_project_cards_subject",
      "idx_discussions_repo_status_updated",
      "idx_discussions_author_updated",
      "idx_discussion_comments_discussion_position",
      "idx_repository_watchers_username",
      "idx_branch_protections_repo",
      "idx_issues_repo_status_updated",
      "idx_pull_requests_repo_status_updated",
      "idx_repository_collaborators_user_permission",
      "idx_repository_collaborator_invitations_repo_status",
      "idx_repository_collaborator_invitations_user_status",
      "idx_commit_activities_repo_branch_pushed",
      "idx_ref_activities_repo_branch_created",
      "idx_activities_repo_created",
      "idx_activities_event_created",
      "idx_activities_actor_created",
      "idx_repository_issue_labels_repo",
      "idx_repository_issue_templates_repo",
      "idx_search_index_meta_updated",
      "idx_search_terms_term_repo",
      "idx_search_terms_repo_type",
      "idx_repository_topics_topic_repo",
      "idx_issue_labels_repo_label",
      "idx_issue_assignees_repo_username",
      "idx_audit_logs_actor_created",
      "idx_audit_logs_repo_created",
      "idx_notifications_recipient_read_created",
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
    ]) {
      assert(indexNames.has(indexName), `${indexName} should exist`);
    }
    assert(db.listUsers().length >= 1, "users should be readable");

    const user = db.getUserByUsername("caesarwang54");
    assert(user && user.passwordHash, "caesarwang54 should be readable with password hash");
    assert(db.updateUserPassword(user.username, user.passwordHash) === 1, "user password update should affect one row");

    const session = db.createSession({
      token: `session-${Date.now()}`,
      username: user.username,
      userAgent: "db-layer-check",
      ip: "127.0.0.1",
      createdAt: now,
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    assert(session.id && session.username === user.username, "session should be created");
    assert(db.getSession(session.id, user.username).token === session.token, "session should be readable by id and user");
    assert(db.getSessionByToken(session.token).id === session.id, "session should be readable by token");
    assert(db.updateSessionLastSeen(session.token, now) === 1, "session last seen should update");
    db.trimSessions(user.username, 40);
    db.trimAllSessions(500);
    assert(db.deleteSession(session.id, user.username) === 1, "session should be deleted");

    const token = db.createGitToken({
      username: user.username,
      name: "db-layer-check-token",
      tokenHash: "not-a-real-hash",
      scope: "read",
      repositoryIds: ["repo_scope_check"],
      createdAt: now,
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    assert(token.id && !token.revokedAt, "git token should be created");
    assert(token.scope === "read" && token.expiresAt, "git token should store scope and expiry");
    assert(token.repositoryIds.includes("repo_scope_check"), "git token should store repository scope");
    assert(db.getGitToken(token.id, user.username).name === token.name, "git token should be readable by id and user");
    assert(db.updateGitTokenLastUsed(token.id, now) === 1, "git token last used should update");
    assert(db.revokeGitToken(token.id, user.username, now) === 1, "git token should be revoked");

    const repo = db.createRepository({
      owner: user.username,
      name: `db-layer-${Date.now()}`,
      description: "database layer smoke repository",
      visibility: "public",
      topics: ["sqlite", "smoke"],
      language: "JavaScript",
      stars: 0,
      forks: 0,
      watchers: 1,
      defaultBranch: "main",
      license: "MIT",
      initialCommit: "init",
      createdAt: now,
      updatedAt: now,
    });
    assert(repo.id && repo.topics.includes("sqlite"), "repository should be created and hydrated");
    assert(
      db.db.prepare("SELECT COUNT(*) AS total FROM repository_topics WHERE repo_id = ? AND topic = ?").get(repo.id, "sqlite").total === 1,
      "repository topics relation should sync on create"
    );
    const protectedBranch = db.upsertBranchProtection({
      repoId: repo.id,
      branch: "main",
      blockDirectPush: true,
      createdAt: now,
      updatedAt: now,
    });
    assert(protectedBranch?.blockDirectPush, "branch protection should be created");
    assert(db.branchBlocksDirectPush(repo.id, "main") === true, "protected branch should block direct pushes");
    assert(db.listBranchProtections(repo.id).some((item) => item.branch === "main"), "branch protections should list by repository");
    assert(db.deleteBranchProtection(repo.id, "main") === 1, "branch protection should be removable");
    assert(db.branchBlocksDirectPush(repo.id, "main") === false, "removed branch protection should not block direct pushes");

    const activity = db.createActivity({
      actor: user.username,
      action: "创建了仓库",
      target: `${repo.owner}/${repo.name}`,
      detail: "database layer smoke activity",
      eventType: "repository.created",
      repoId: repo.id,
      subjectType: "repository",
      subjectId: repo.id,
      url: `/${repo.owner}/${repo.name}`,
      createdAt: now,
    });
    assert(activity?.eventType === "repository.created" && activity.repoId === repo.id, "activity should store feed metadata");
    const activityFeed = db.queryActivities({ repoIds: [repo.id], eventType: "repository.created", pageSize: 5 });
    assert(activityFeed.activities.some((item) => item.id === activity.id), "activity feed should filter by repo and event type");

    const webhook = db.createRepositoryWebhook({
      repoId: repo.id,
      url: "http://127.0.0.1:9/webhook",
      secret: "db-layer-secret",
      events: ["push"],
      active: true,
      createdBy: user.username,
      createdAt: now,
      updatedAt: now,
    });
    assert(webhook?.hasSecret && webhook.events.includes("push"), "repository webhook should be created");
    assert(db.listRepositoryWebhooks(repo.id, { active: true, event: "push" }).some((item) => item.id === webhook.id), "webhook list should filter active push hooks");
    const delivery = db.createWebhookDelivery({
      webhookId: webhook.id,
      repoId: repo.id,
      event: "push",
      payload: { repository: `${repo.owner}/${repo.name}` },
      status: "pending",
      createdAt: now,
    });
    assert(delivery?.status === "pending", "webhook delivery should be created");
    const finishedDelivery = db.updateWebhookDelivery(delivery.id, {
      status: "failed",
      statusCode: 500,
      responseBody: "failed",
      error: "db-layer-check",
      durationMs: 12,
      completedAt: now,
    });
    assert(finishedDelivery?.status === "failed" && finishedDelivery.statusCode === 500, "webhook delivery should update");
    assert(db.listWebhookDeliveries(repo.id, { webhookId: webhook.id }).some((item) => item.id === delivery.id), "webhook deliveries should list by repository and webhook");
    const disabledWebhook = db.updateRepositoryWebhook(repo.id, webhook.id, {
      active: false,
      updatedAt: now,
      lastDeliveryAt: now,
    });
    assert(disabledWebhook?.active === false && disabledWebhook.lastDeliveryAt === now, "webhook should update active state and last delivery time");
    assert(db.deleteRepositoryWebhook(repo.id, webhook.id) === 1, "webhook should be deleted");

    const org = db.createOrganization({
      slug: `db-layer-org-${Date.now()}`,
      name: "DB Layer Organization",
      description: "database layer organization",
      createdBy: user.username,
      createdAt: now,
      updatedAt: now,
    });
    assert(org?.id && org.slug.includes("db-layer-org"), "organization should be created");
    assert(db.getOrganizationBySlug(org.slug)?.id === org.id, "organization should be readable by slug");
    assert(db.listOrganizationsForUser(user.username).some((item) => item.id === org.id), "user organizations should include created organization");
    assert(db.getOrganizationMember(org.id, user.username)?.role === "owner", "creator should become organization owner");

    const orgInvitation = db.upsertOrganizationInvitation({
      orgId: org.id,
      username: user.username,
      role: "member",
      invitedBy: user.username,
      status: "pending",
      createdAt: now,
      updatedAt: now,
    });
    assert(orgInvitation?.status === "pending", "organization invitation should be created");
    assert(db.listOrganizationInvitations(org.id, { status: "pending" }).some((item) => item.id === orgInvitation.id), "organization invitations should list pending invitation");
    assert(db.listUserOrganizationInvitations(user.username, { status: "pending" }).some((item) => item.id === orgInvitation.id), "user organization invitations should list pending invitation");
    const acceptedOrgInvitation = db.updateOrganizationInvitation(orgInvitation.id, {
      status: "accepted",
      updatedAt: now,
      respondedAt: now,
    });
    assert(acceptedOrgInvitation.status === "accepted" && acceptedOrgInvitation.respondedAt, "organization invitation should update status");
    assert(db.deleteOrganizationInvitation(orgInvitation.id) === 1, "organization invitation should be deletable");

    const team = db.createTeam({
      orgId: org.id,
      slug: "core",
      name: "Core Team",
      description: "database layer team",
      createdBy: user.username,
      createdAt: now,
      updatedAt: now,
    });
    assert(team?.id && db.getTeam(org.id, "core")?.id === team.id, "team should be created and readable");
    assert(db.upsertTeamMember({ teamId: team.id, username: user.username, createdAt: now })?.username === user.username, "team member should be added");
    const teamGrant = db.upsertTeamRepository({
      teamId: team.id,
      repoId: repo.id,
      permission: "write",
      addedBy: user.username,
      createdAt: now,
      updatedAt: now,
    });
    assert(teamGrant?.permission === "write", "team repository permission should be granted");
    assert(db.getBestTeamRepositoryPermission(repo.id, user.username) === "write", "team repository permission should resolve best permission");
    assert(db.listTeamRepositories(team.id).some((item) => item.repoId === repo.id), "team repositories should list grants");
    assert(db.deleteTeamRepository(team.id, repo.id) === 1, "team repository grant should be removable");
    assert(db.deleteTeamMember(team.id, user.username) === 1, "team member should be removable");
    assert(db.deleteTeam(team.id) === 1, "team should be removable");

    const invitation = db.upsertRepositoryCollaboratorInvitation({
      repoId: repo.id,
      username: user.username,
      permission: "read",
      invitedBy: user.username,
      status: "pending",
      createdAt: now,
      updatedAt: now,
    });
    assert(invitation?.status === "pending", "collaborator invitation should be created");
    assert(db.listRepositoryCollaboratorInvitations(repo.id, { status: "pending" }).some((item) => item.id === invitation.id), "repo invitations should list pending invitation");
    assert(db.listUserCollaboratorInvitations(user.username, { status: "pending" }).some((item) => item.id === invitation.id), "user invitations should list pending invitation");
    const acceptedInvitation = db.updateRepositoryCollaboratorInvitation(invitation.id, {
      status: "accepted",
      updatedAt: now,
      respondedAt: now,
    });
    assert(acceptedInvitation.status === "accepted" && acceptedInvitation.respondedAt, "collaborator invitation should update status");
    assert(db.deleteRepositoryCollaboratorInvitation(invitation.id) === 1, "collaborator invitation should be deletable");

    const issueLabel = db.createRepositoryIssueLabel({
      repoId: repo.id,
      name: "数据库",
      color: "#2563eb",
      description: "数据库相关问题",
      createdAt: now,
      updatedAt: now,
    });
    assert(issueLabel.id && issueLabel.name === "数据库", "repository issue label should be created");
    assert(db.getRepositoryIssueLabelByName(repo.id, "数据库").id === issueLabel.id, "repository issue label should be readable by name");
    const updatedIssueLabel = db.updateRepositoryIssueLabel(repo.id, issueLabel.id, {
      color: "#0f766e",
      description: "SQLite 数据库相关问题",
      updatedAt: now,
    });
    assert(updatedIssueLabel.color === "#0f766e", "repository issue label should update");

    const issueTemplate = db.createRepositoryIssueTemplate({
      repoId: repo.id,
      title: "数据库问题",
      type: "缺陷",
      body: "## 发生了什么",
      labels: ["数据库"],
      assignees: [user.username],
      createdAt: now,
      updatedAt: now,
    });
    assert(issueTemplate.id && issueTemplate.labels.includes("数据库"), "repository issue template should be created");
    const updatedIssueTemplate = db.updateRepositoryIssueTemplate(repo.id, issueTemplate.id, {
      body: "## 现象\n\n",
      assignees: [],
      updatedAt: now,
    });
    assert(updatedIssueTemplate.body.includes("现象"), "repository issue template should update");

    const updatedRepo = db.updateRepository(repo.id, {
      description: "updated repository",
      topics: ["sqlite", "updated"],
      updatedAt: now,
    });
    assert(updatedRepo.description === "updated repository", "repository should update");
    assert(
      db.db.prepare("SELECT COUNT(*) AS total FROM repository_topics WHERE repo_id = ? AND topic = ?").get(repo.id, "updated").total === 1,
      "repository topics relation should sync on update"
    );
    assert(
      db.db.prepare("SELECT COUNT(*) AS total FROM repository_topics WHERE repo_id = ? AND topic = ?").get(repo.id, "smoke").total === 0,
      "repository topics relation should remove stale topics"
    );
    assert(db.setRepositoryStar(repo.id, user.username, true, now).stars === 1, "repository stars should count real star rows");
    assert(db.isRepositoryStarred(repo.id, user.username), "repository starred relation should be readable");
    assert(db.setRepositoryStar(repo.id, user.username, false, now).stars === 0, "repository unstar should update count");

    const collaboratorUser = db.upsertUser({
      username: `db-collab-${Date.now()}`,
      displayName: "DB Collaborator",
      role: "开发者",
      bio: "",
      location: "中国",
      joinedAt: now.slice(0, 10),
      avatar: "/assets/paw-logo.jpg",
      followers: 0,
      following: 0,
      passwordHash: user.passwordHash,
    });
    const collaborator = db.upsertRepositoryCollaborator({
      repoId: repo.id,
      username: collaboratorUser.username,
      permission: "write",
      addedBy: user.username,
      createdAt: now,
    });
    assert(collaborator.permission === "write", "repository collaborator should be upserted");
    assert(db.listRepositoryCollaborators(repo.id).length === 1, "repository collaborators should list by repo");
    assert(db.listCollaboratingRepoIds(collaboratorUser.username).includes(repo.id), "collaborating repo ids should list by user");
    assert(db.deleteRepositoryCollaborator(repo.id, collaboratorUser.username) === 1, "repository collaborator should be deleted");

    const captcha = db.createCaptchaChallenge({
      kind: "login",
      question: "1 + 1",
      answerHash: "hash",
      ip: "127.0.0.1",
      username: user.username,
      createdAt: now,
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });
    assert(db.getCaptchaChallenge(captcha.id).question === "1 + 1", "captcha should be readable");
    assert(db.markCaptchaUsed(captcha.id, now) === 1, "captcha should be marked used once");

    db.createSmsAttempt({ phone: "+8613800000000", ip: "127.0.0.1", purpose: "login", status: "accepted", reason: "", createdAt: now });
    assert(db.countSmsAttempts({ phone: "+8613800000000", status: "accepted", since: new Date(Date.now() - 60_000).toISOString() }) >= 1, "sms attempts should count by phone and status");
    const smsCode = db.createSmsCode({
      phone: "+8613800000000",
      purpose: "register",
      codeHash: "hash",
      ip: "127.0.0.1",
      createdAt: now,
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });
    assert(db.getLatestSmsCode("+8613800000000", "register").id === smsCode.id, "sms code should be readable");
    assert(db.markSmsCodeUsed(smsCode.id, now) === 1, "sms code should be marked used once");

    const moderation = db.createModerationRecord({
      subjectType: "user_profile",
      subjectId: user.username,
      fieldName: "bio",
      author: user.username,
      contentText: "pending profile bio",
      status: "pending",
      createdAt: now,
      updatedAt: now,
    });
    assert(db.getModerationRecord(moderation.id).status === "pending", "moderation record should be readable");
    assert(db.updateModerationRecord(moderation.id, { status: "approved", reviewedBy: user.username, reviewedAt: now, updatedAt: now }).status === "approved", "moderation record should update");
    assert(db.queryModerationRecords({ status: "approved", pageSize: 5 }).moderation.some((item) => item.id === moderation.id), "moderation query should filter by status");
    assert(db.updateModerationRecord(moderation.id, { status: "hidden", rejectReason: "hide smoke", updatedAt: now }).status === "hidden", "moderation record should accept unified hidden status");
    assert(db.getModerationSummary().moderationByStatus.hidden >= 1, "moderation summary should count hidden status");

    const assetGroup = db.createAssetGroup({
      name: "DB Layer Group",
      slug: `db-layer-group-${Date.now()}`,
      description: "group smoke",
      leader: user.username,
      createdAt: now,
      updatedAt: now,
    });
    db.upsertAssetGroupMember({ groupId: assetGroup.id, username: collaboratorUser.username, role: "member", createdAt: now });
    assert(db.listAssetGroupMembers(assetGroup.id).length === 2, "asset group should include leader and member");
    assert(db.listAssetGroupsForUser(collaboratorUser.username).some((group) => group.id === assetGroup.id), "asset groups should list by user");

    const asset = db.createMarketplaceAsset({
      type: "skill",
      title: "DB Layer Skill",
      slug: `db-layer-skill-${Date.now()}`,
      summary: "skill smoke",
      body: "plain text body",
      installText: "skill install db-layer-skill",
      manifest: {
        name: "db-layer-skill",
        version: "1.0.0",
        type: "skill",
        description: "database layer skill",
        entry: "index.js",
        permissions: [],
        compatibility: ["codex"],
        license: "MIT",
      },
      packageSha256: "a".repeat(64),
      securityStatus: "passed",
      securityScore: 5,
      securityReport: { findings: [], scannedAt: now },
      ownerType: "group",
      ownerUsername: user.username,
      groupId: assetGroup.id,
      author: user.username,
      status: "pending",
      createdAt: now,
      updatedAt: now,
    });
    assert(db.getMarketplaceAssetBySlug(asset.slug).id === asset.id, "marketplace asset should be readable by slug");
    assert(asset.manifest.name === "db-layer-skill" && asset.packageSha256.length === 64, "marketplace asset should store manifest and checksum");
    assert(asset.securityStatus === "passed" && asset.securityReport.scannedAt, "marketplace asset should store security scan fields");
    assert(db.queryMarketplaceAssets({ type: "skill", status: "pending" }).assets.some((item) => item.id === asset.id), "marketplace asset query should filter by type and status");
    assert(db.setMarketplaceAssetFavorite(asset.id, user.username, true, now).stars === 1, "marketplace favorites should update count");
    assert(db.isMarketplaceAssetFavorited(asset.id, user.username), "marketplace favorite relation should be readable");
    const assetComment = db.createMarketplaceAssetComment({
      assetId: asset.id,
      author: collaboratorUser.username,
      body: "plain text comment",
      status: "pending",
      createdAt: now,
      updatedAt: now,
    });
    assert(db.listMarketplaceAssetComments(asset.id, { status: "pending" }).some((comment) => comment.id === assetComment.id), "marketplace comments should list by status");
    assert(db.updateMarketplaceAsset(asset.id, { status: "hidden", reviewedBy: user.username, reviewedAt: now, updatedAt: now }).status === "hidden", "marketplace assets should accept hidden status");
    assert(db.updateMarketplaceAssetComment(asset.id, assetComment.id, { status: "hidden", reviewedBy: user.username, reviewedAt: now, updatedAt: now }).status === "hidden", "marketplace comments should accept hidden status");
    db.updateMarketplaceAsset(asset.id, { status: "approved", reviewedBy: user.username, reviewedAt: now, updatedAt: now });
    assert(db.getMarketplaceRankings(5).skills.some((item) => item.username === user.username), "marketplace rankings should count approved assets");

    const sshKey = db.createSshKey({
      username: user.username,
      name: "db layer key",
      publicKey: "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAICodexSmokeKey db-layer",
      fingerprint: `SHA256:${Date.now()}`,
      createdAt: now,
    });
    assert(db.listSshKeys(user.username).some((key) => key.id === sshKey.id), "ssh keys should list active keys");
    assert(db.revokeSshKey(sshKey.id, user.username, now) === 1, "ssh key should revoke");

    const release = db.createReleaseRecord({
      repoId: repo.id,
      tagName: `v0.0.${Date.now()}`,
      title: "DB layer release",
      body: "release smoke",
      author: user.username,
      createdAt: now,
    });
    assert(db.getReleaseRecord(repo.id, release.tagName).id === release.id, "release record should be readable");

    const auditLog = db.createAuditLog({
      actor: user.username,
      action: "repository.settings_updated",
      scope: "repository",
      repoId: repo.id,
      targetType: "repository",
      targetId: repo.id,
      targetName: `${repo.owner}/${repo.name}`,
      detail: "database layer audit smoke",
      metadata: { changedFields: ["description"] },
      ip: "127.0.0.1",
      userAgent: "db-check",
      createdAt: now,
    });
    assert(auditLog.metadata.changedFields.includes("description"), "audit log should preserve metadata");
    const accountAudit = db.queryAuditLogs({ actor: user.username, pageSize: 1 });
    assert(accountAudit.pagination.total >= 1 && accountAudit.auditLogs[0].actor === user.username, "audit logs should query by actor");
    const repoAudit = db.queryAuditLogs({ repoId: repo.id, scope: "repository", pageSize: 5 });
    assert(repoAudit.auditLogs.some((item) => item.id === auditLog.id), "audit logs should query by repo and scope");

    const notification = db.createNotification({
      recipient: user.username,
      actor: user.username,
      type: "issue.comment",
      repoId: repo.id,
      subjectType: "issue",
      subjectId: "issue-smoke",
      subjectNumber: 1,
      title: "notification smoke",
      body: "database layer notification smoke",
      url: `/${repo.owner}/${repo.name}/issues/1`,
      metadata: { source: "db-check" },
      dedupeKey: "db-check-notification",
      createdAt: now,
    });
    assert(notification && notification.recipient === user.username, "notification should insert and read");
    assert(notification.isRead === false, "notification should start unread");
    assert(db.getUnreadNotificationCount(user.username) >= 1, "unread notification count should include new notifications");
    const duplicateNotification = db.createNotification({
      recipient: user.username,
      actor: user.username,
      type: "issue.comment",
      title: "duplicate notification",
      dedupeKey: "db-check-notification",
      createdAt: now,
    });
    assert(duplicateNotification.id === notification.id, "notification dedupe key should return the existing notification");
    const unreadNotifications = db.queryNotifications({ recipient: user.username, readStatus: "unread", pageSize: 5 });
    assert(unreadNotifications.notifications.some((item) => item.id === notification.id), "unread notifications should query");
    const readNotification = db.markNotificationRead(notification.id, user.username, now);
    assert(readNotification.isRead && readNotification.readAt, "notification should be markable as read");
    assert(db.markAllNotificationsRead(user.username, now) >= 0, "all notifications should be markable as read");
    const bulkNotification = db.createNotification({
      recipient: user.username,
      actor: user.username,
      type: "system.smoke",
      repoId: repo.id,
      title: "bulk notification",
      body: "bulk notification smoke",
      createdAt: now,
    });
    assert(db.markNotificationsRead([bulkNotification.id], user.username, now) === 1, "selected notifications should be markable as read");
    assert(db.getNotification(bulkNotification.id, user.username).isRead, "selected notification read state should persist");
    assert(db.archiveNotifications([bulkNotification.id], user.username, now) === 1, "selected notifications should be archivable");
    assert(
      db.queryNotifications({ recipient: user.username, archiveStatus: "archived", pageSize: 20 }).notifications.some(
        (item) => item.id === bulkNotification.id && item.archivedAt
      ),
      "archived notifications should query from archived box"
    );
    assert(
      !db.queryNotifications({ recipient: user.username, archiveStatus: "inbox", pageSize: 20 }).notifications.some(
        (item) => item.id === bulkNotification.id
      ),
      "archived notifications should leave inbox queries"
    );
    assert(db.deleteNotifications([bulkNotification.id], user.username) === 1, "selected notifications should be deletable");
    assert(!db.getNotification(bulkNotification.id, user.username), "deleted notification should be gone");
    const notificationId = notification.id;
    assert(db.isNotificationCategoryEnabled(user.username, "issue_comments") === true, "missing notification preferences should default enabled");
    const disabledPreference = db.setNotificationPreference(user.username, "issue_comments", false, now);
    assert(disabledPreference.enabled === false, "single notification preference should save disabled state");
    assert(db.isNotificationCategoryEnabled(user.username, "issue_comments") === false, "disabled notification preference should read back");
    db.setNotificationPreferences(user.username, { issue_comments: true, pull_reviews: false }, now);
    const preferenceRows = db.listNotificationPreferences(user.username);
    assert(preferenceRows.some((item) => item.category === "issue_comments" && item.enabled), "bulk notification preferences should save enabled state");
    assert(preferenceRows.some((item) => item.category === "pull_reviews" && !item.enabled), "bulk notification preferences should save disabled state");
    assert(
      db.isNotificationCategoryEnabled(user.username, "participating_only", false) === false,
      "participating-only preference should default disabled"
    );
    db.setNotificationPreference(user.username, "participating_only", true, now);
    assert(
      db.isNotificationCategoryEnabled(user.username, "participating_only", false) === true,
      "participating-only preference should save enabled state"
    );

    const issue = db.createIssue({
      repoId: repo.id,
      title: "database issue",
      status: "open",
      type: "讨论",
      author: user.username,
      labels: ["sqlite"],
      assignees: [user.username],
      comments: [{ author: user.username, body: "first issue comment", createdAt: now }],
      createdAt: now,
      updatedAt: now,
    });
    assert(issue.number === 1 && issue.comments.length === 1, "issue should be created with first comment");
    assert(
      db.db.prepare("SELECT COUNT(*) AS total FROM issue_labels WHERE issue_id = ? AND label = ?").get(issue.id, "sqlite").total === 1,
      "issue labels relation should sync on create"
    );
    assert(
      db.db.prepare("SELECT COUNT(*) AS total FROM issue_assignees WHERE issue_id = ? AND username = ?").get(issue.id, user.username).total === 1,
      "issue assignees relation should sync on create"
    );
    assert(db.queryIssues({ repoId: repo.id, label: "sqlite", status: "all" }).pagination.total === 1, "issue label filter should use relation rows");
    assert(db.queryIssues({ repoId: repo.id, assignee: user.username, status: "all" }).pagination.total === 1, "issue assignee filter should use relation rows");
    assert(db.subscribeIssue(issue.id, user.username, "author", now).username === user.username, "issue subscription should insert");
    assert(db.listIssueSubscribers(issue.id).includes(user.username), "issue subscribers should list usernames");
    db.unsubscribeIssue(issue.id, user.username);
    assert(!db.listIssueSubscribers(issue.id).includes(user.username), "muted issue subscriptions should be excluded from subscribers");
    db.subscribeIssue(issue.id, user.username, "author", now);
    assert(!db.listIssueSubscribers(issue.id).includes(user.username), "automatic issue sync should not unmute a manual unsubscribe");
    db.subscribeIssue(issue.id, user.username, "manual", now);
    assert(db.listIssueSubscribers(issue.id).includes(user.username), "manual issue subscribe should restore a muted subscription");
    const commentedIssue = db.addIssueComment(issue.id, { author: user.username, body: "second issue comment", createdAt: now });
    assert(commentedIssue.comments.length === 2, "issue comment should be appended");
    assert(db.updateIssueRootComment(issue.id, { author: user.username, body: "edited root issue body", updatedAt: now }).comments[0].body.includes("edited"), "issue root comment should update");
    const reassignedIssue = db.updateIssue(issue.id, { status: "closed", labels: ["triaged"], assignees: [user.username], updatedAt: now });
    assert(reassignedIssue.status === "closed" && reassignedIssue.assignees.includes(user.username), "issue should update");
    assert(
      db.db.prepare("SELECT COUNT(*) AS total FROM issue_labels WHERE issue_id = ? AND label = ?").get(issue.id, "triaged").total === 1,
      "issue labels relation should sync on update"
    );
    assert(
      db.db.prepare("SELECT COUNT(*) AS total FROM issue_labels WHERE issue_id = ? AND label = ?").get(issue.id, "sqlite").total === 0,
      "issue labels relation should remove stale labels"
    );

    const pullRequest = db.createPullRequest({
      repoId: repo.id,
      title: "database pull request",
      body: "pull request body",
      author: user.username,
      baseBranch: "main",
      headBranch: "feature/sqlite",
      status: "open",
      comments: [{ author: user.username, body: "first pr comment", createdAt: now }],
      linkedIssueIds: [issue.id],
      createdAt: now,
      updatedAt: now,
    });
    assert(pullRequest.number === 1 && pullRequest.comments.length === 1, "pull request should be created with comment");
    assert(pullRequest.linkedIssues.some((item) => item.id === issue.id), "pull request should link issues");
    const strategyPullRequest = db.updatePullRequest(pullRequest.id, { mergeStrategy: "squash", updatedAt: now });
    assert(strategyPullRequest.mergeStrategy === "squash", "pull request should store merge strategy");
    assert(db.subscribePullRequest(pullRequest.id, user.username, "author", now).username === user.username, "pull request subscription should insert");
    assert(db.listPullRequestSubscribers(pullRequest.id).includes(user.username), "pull request subscribers should list usernames");
    db.unsubscribePullRequest(pullRequest.id, user.username);
    assert(!db.listPullRequestSubscribers(pullRequest.id).includes(user.username), "muted pull request subscriptions should be excluded");
    db.subscribePullRequest(pullRequest.id, user.username, "participant", now);
    assert(!db.listPullRequestSubscribers(pullRequest.id).includes(user.username), "automatic pull request sync should not unmute a manual unsubscribe");
    db.subscribePullRequest(pullRequest.id, user.username, "manual", now);
    assert(db.listPullRequestSubscribers(pullRequest.id).includes(user.username), "manual pull request subscribe should restore a muted subscription");
    const commentedPull = db.addPullRequestComment(pullRequest.id, { author: user.username, body: "second pr comment", createdAt: now });
    assert(commentedPull.comments.length === 2, "pull request comment should be appended");
    const reviewedPull = db.addPullRequestReview(pullRequest.id, {
      author: user.username,
      state: "approved",
      body: "approved in db check",
      createdAt: now,
    });
    assert(reviewedPull.reviews.length === 1 && reviewedPull.reviews[0].state === "approved", "pull request review should be appended");
    const lineCommentedPull = db.addPullRequestLineComment(pullRequest.id, {
      author: user.username,
      filePath: "README.md",
      newLine: 1,
      side: "right",
      body: "line comment in db check",
      createdAt: now,
    });
    assert(lineCommentedPull.lineComments.length === 1, "pull request line comment should be appended");
    const updatedPullRequest = db.updatePullRequest(pullRequest.id, {
      status: "merged",
      mergedAt: now,
      mergedBy: user.username,
      mergeCommit: "1".repeat(40),
      updatedAt: now,
    });
    assert(updatedPullRequest.status === "merged" && updatedPullRequest.mergeCommit, "pull request should update");

    const mutedRepository = db.muteRepositoryNotifications(user.username, repo.id, now);
    assert(mutedRepository.repoId === repo.id, "repository notification mute should insert");
    assert(db.isRepositoryNotificationMuted(user.username, repo.id), "repository notification mute should read as active");
    assert(
      db.listRepositoryNotificationMutes(user.username).some((item) => item.repoId === repo.id && item.repo.name === repo.name),
      "repository notification mutes should hydrate repository metadata"
    );
    assert(db.unmuteRepositoryNotifications(user.username, repo.id) === 1, "repository notification mute should delete");
    assert(!db.isRepositoryNotificationMuted(user.username, repo.id), "repository notification mute should read as inactive after delete");
    db.muteRepositoryNotifications(user.username, repo.id, now);

    const commitActivity = db.upsertCommitActivity({
      repoId: repo.id,
      actor: user.username,
      branch: "main",
      commitHash: `commit-${Date.now()}`,
      author: user.username,
      message: "database commit activity",
      committedAt: now,
      pushedAt: now,
    });
    assert(commitActivity.id && commitActivity.repoId === repo.id, "commit activity should be upserted");
    assert(db.listCommitActivities({ repoId: repo.id }).length === 1, "commit activity list by repo should work");
    const queriedCommitActivities = db.queryCommitActivities({ repoId: repo.id, branch: "main", author: user.username, pageSize: 1 });
    assert(queriedCommitActivities.pagination.total === 1, "commit activity query should filter and paginate");
    assert(db.listCommitActivityBranches({ repoId: repo.id }).includes("main"), "commit activity branches should list branches");
    assert(db.listCommitActivityAuthors({ repoId: repo.id }).includes(user.username), "commit activity authors should list authors");
    const refActivity = db.createRefActivity({
      repoId: repo.id,
      actor: user.username,
      refName: "refs/heads/main",
      branch: "main",
      oldHash: "0".repeat(40),
      newHash: "1".repeat(40),
      changeType: "create",
      createdAt: now,
    });
    assert(refActivity.id && refActivity.changeType === "create", "ref activity should be created");
    assert(db.listRefActivities({ repoId: repo.id, branch: "main" }).length === 1, "ref activity list should filter by branch");
    assert(db.listRefActivityBranches({ repoId: repo.id }).includes("main"), "ref activity branches should list branches");
    assert(db.listRefActivityActors({ repoId: repo.id }).includes(user.username), "ref activity actors should list actors");

    const searchDocCount = db.replaceSearchDocuments(repo.id, now, [
      {
        type: "repository",
        repoId: repo.id,
        owner: repo.owner,
        repoName: repo.name,
        title: `${repo.owner}/${repo.name}`,
        body: "SQLite database layer repository",
        url: `/${repo.owner}/${repo.name}`,
        updatedAt: now,
      },
      {
        type: "code",
        repoId: repo.id,
        owner: repo.owner,
        repoName: repo.name,
        path: "README.md",
        title: "README.md",
        body: "SQLite search smoke code content 中文搜索烟测",
        url: `/${repo.owner}/${repo.name}?path=README.md&type=blob`,
        ref: "main",
        updatedAt: now,
      },
      {
        type: "issue",
        repoId: repo.id,
        owner: repo.owner,
        repoName: repo.name,
        title: issue.title,
        body: "SQLite issue search content",
        url: `/${repo.owner}/${repo.name}/issues/${issue.number}`,
        updatedAt: now,
      },
      {
        type: "pull",
        repoId: repo.id,
        owner: repo.owner,
        repoName: repo.name,
        title: pullRequest.title,
        body: "SQLite pull request search content",
        url: `/${repo.owner}/${repo.name}/pulls/${pullRequest.number}`,
        updatedAt: now,
      },
    ]);
    assert(searchDocCount === 4, "search documents should be replaced");
    assert(db.getSearchIndexMeta(repo.id).document_count === 4, "search index meta should store document count");
    const searchResults = db.searchDocuments({ query: "SQLite", repoIds: [repo.id], pageSize: 2 });
    assert(searchResults.pagination.total === 4, "search should find indexed documents");
    assert(searchResults.counts.code === 1 && searchResults.counts.issue === 1, "search should count by type");
    const codeSearch = db.searchDocuments({ query: "code content", type: "code", repoIds: [repo.id], pageSize: 10 });
    assert(codeSearch.results.length === 1 && codeSearch.results[0].path === "README.md", "search should filter code documents");
    const chineseSearch = db.searchDocuments({ query: "搜索烟测", type: "code", repoIds: [repo.id], pageSize: 10 });
    assert(chineseSearch.results.length === 1 && chineseSearch.results[0].path === "README.md", "search should use Chinese helper terms");
    const searchTermTotal = db.db.prepare("SELECT COUNT(*) AS total FROM search_terms WHERE repo_id = ?").get(repo.id).total;
    assert(searchTermTotal > 0, "search helper terms should be written");

    assert(db.listIssues({ repoId: repo.id }).length === 1, "issue list by repo should work");
    assert(db.listPullRequests({ repoId: repo.id }).length === 1, "pull request list by repo should work");
    const stats = db.listRepositoryStats()[repo.id];
    assert(stats.issueCount === 1 && stats.closedIssues === 1, "repository issue stats should aggregate");
    assert(stats.pullRequestCount === 1 && stats.openPullRequests === 0, "repository pull request stats should aggregate");

    assert(db.deleteRepository(repo.id) === 1, "repository should be deleted");
    assert(db.db.prepare("SELECT repo_id FROM notifications WHERE id = ?").get(notificationId).repo_id === null, "notification repo reference should clear after repository deletion");
    assert(db.getIssueById(issue.id) === null, "issue should cascade delete with repository");
    assert(db.getPullRequestById(pullRequest.id) === null, "pull request should cascade delete with repository");
    assert(db.listRepositoryIssueLabels(repo.id).length === 0, "issue labels should cascade delete with repository");
    assert(db.listRepositoryIssueTemplates(repo.id).length === 0, "issue templates should cascade delete with repository");
    assert(db.db.prepare("SELECT COUNT(*) AS total FROM repository_topics WHERE repo_id = ?").get(repo.id).total === 0, "repository topics should cascade delete with repository");
    assert(db.db.prepare("SELECT COUNT(*) AS total FROM issue_labels WHERE repo_id = ?").get(repo.id).total === 0, "issue label relations should cascade delete with repository");
    assert(db.db.prepare("SELECT COUNT(*) AS total FROM issue_assignees WHERE repo_id = ?").get(repo.id).total === 0, "issue assignee relations should cascade delete with repository");
    assert(db.getSearchIndexMeta(repo.id) === null, "search index meta should cascade delete with repository");
    assert(db.db.prepare("SELECT COUNT(*) AS total FROM search_terms WHERE repo_id = ?").get(repo.id).total === 0, "search helper terms should delete with repository");
    assert(db.searchDocuments({ query: "SQLite", repoIds: [repo.id] }).pagination.total === 0, "search documents should be deleted with repository");
    assert(!db.isRepositoryNotificationMuted(user.username, repo.id), "repository notification mutes should cascade delete with repository");
    assert(db.queryAuditLogs({ actor: user.username, q: "audit smoke" }).pagination.total >= 1, "audit logs should remain after repository deletion");
    assert(db.deleteMarketplaceAsset(asset.id) === 1, "marketplace asset should be deleted");
    assert(db.listMarketplaceAssetComments(asset.id).length === 0, "marketplace comments should cascade delete with asset");
    assert(db.deleteAssetGroup(assetGroup.id) === 1, "asset group should be deleted");
    db.deleteUser(collaboratorUser.username);

    console.log(
      JSON.stringify(
        {
          ok: true,
          users: db.listUsers().length,
          repositories: db.listRepositories().length,
          sessions: db.listSessions().length,
          activeTokensForUser: db.listGitTokens(user.username).length,
        },
        null,
        2
      )
    );
  } finally {
    db.close();
  }
} finally {
  fs.rmSync(tempDir, { recursive: true, force: true });
}
