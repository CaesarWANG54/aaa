const { chromium } = require("playwright-core");
const { openDatabase, DEFAULT_DB_PATH } = require("../db");

const baseUrl = process.env.BASE_URL || "http://localhost:5177";
const username = process.env.SMOKE_USER || "caesarwang54";
const password = process.env.SMOKE_PASSWORD || process.env.ZHUA_DEFAULT_PASSWORD || "zhua123456";
const executablePath = process.env.PW_EXE || undefined;
const testCaptchaHeaders = { "X-Zhua-Test-Captcha": "1" };
const repoName = `subscription-check-${Date.now()}`;

let token = "";
let target = null;
let originalSubscribed = false;
let originalPreferences = null;
let originalPreferenceRows = [];
let originalMuteRows = [];
let deletedRepo = false;
let csrfToken = "";
let csrfCookie = "";

function rememberCsrfCookie(response) {
  const header = response.headers.get("set-cookie") || "";
  const match = header.match(/(?:^|,\s*)zhua_csrf=([^;]+)/);
  if (match) csrfCookie = `zhua_csrf=${match[1]}`;
}

async function ensureCsrfToken() {
  if (csrfToken && csrfCookie) return csrfToken;
  const response = await fetch(`${baseUrl}/api/csrf`);
  rememberCsrfCookie(response);
  const payload = await response.json();
  csrfToken = payload.csrfToken || "";
  if (!response.ok || !csrfToken || !csrfCookie) throw new Error("failed to fetch CSRF token");
  return csrfToken;
}

async function api(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  const method = options.method || "GET";
  if (["POST", "PUT", "PATCH", "DELETE"].includes(method.toUpperCase())) {
    headers["X-CSRF-Token"] = await ensureCsrfToken();
    headers.Cookie = headers.Cookie ? `${headers.Cookie}; ${csrfCookie}` : csrfCookie;
  }
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  rememberCsrfCookie(response);
  const text = await response.text();
  const payload = text ? JSON.parse(text) : {};
  if (!response.ok) {
    throw new Error(`${options.method || "GET"} ${path} ${response.status}: ${text}`);
  }
  return payload;
}

function repoApiPath(repo, suffix = "") {
  return `/api/repos/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.name)}${suffix}`;
}

async function setIssueSubscription(subscribed) {
  if (!target) return;
  await api(repoApiPath(target.repo, `/issues/${target.issue.number}/subscription`), {
    method: subscribed ? "PUT" : "DELETE",
    token,
    body: {},
  });
}

async function getNotificationPreferences() {
  const payload = await api("/api/user/notification-preferences", { token });
  return Object.fromEntries((payload.preferences || []).map((item) => [item.key, Boolean(item.enabled)]));
}

async function setNotificationPreferences(preferences) {
  if (!preferences || !token) return;
  await api("/api/user/notification-preferences", {
    method: "PATCH",
    token,
    body: { preferences },
  });
}

function readPersistedNotificationPreferences(account) {
  const db = openDatabase(DEFAULT_DB_PATH);
  try {
    return db.listNotificationPreferences(account);
  } finally {
    db.close();
  }
}

function restorePersistedNotificationPreferences(account, rows) {
  if (!account || !Array.isArray(rows)) return;
  const db = openDatabase(DEFAULT_DB_PATH);
  try {
    db.transaction(() => {
      db.db.prepare("DELETE FROM notification_preferences WHERE lower(username) = lower(?)").run(account);
      const insert = db.db.prepare(
        "INSERT INTO notification_preferences(username, category, enabled, updated_at) VALUES (?, ?, ?, ?)"
      );
      for (const row of rows) {
        insert.run(row.username, row.category, row.enabled ? 1 : 0, row.updatedAt || new Date().toISOString());
      }
    });
  } finally {
    db.close();
  }
}

function readPersistedRepositoryMutes(account) {
  const db = openDatabase(DEFAULT_DB_PATH);
  try {
    return db.listRepositoryNotificationMutes(account);
  } finally {
    db.close();
  }
}

function restorePersistedRepositoryMutes(account, rows) {
  if (!account || !Array.isArray(rows)) return;
  const db = openDatabase(DEFAULT_DB_PATH);
  try {
    db.transaction(() => {
      db.db.prepare("DELETE FROM repository_notification_mutes WHERE lower(username) = lower(?)").run(account);
      const insert = db.db.prepare(
        "INSERT INTO repository_notification_mutes(username, repo_id, muted_at) VALUES (?, ?, ?)"
      );
      for (const row of rows) {
        insert.run(row.username, row.repoId, row.mutedAt || new Date().toISOString());
      }
    });
  } finally {
    db.close();
  }
}

function solveCaptcha(captcha) {
  const match = String(captcha?.question || "").match(/(\d+)\s*\+\s*(\d+)/);
  if (!match) throw new Error(`Unsupported captcha question: ${captcha?.question || ""}`);
  return String(Number(match[1]) + Number(match[2]));
}

async function loginWithCaptcha() {
  const captchaPayload = await api("/api/captcha?kind=login", { headers: testCaptchaHeaders });
  return api("/api/auth/login", {
    method: "POST",
    headers: { "X-Zhua-Return-Token": "1" },
    body: {
      username,
      password,
      captchaId: captchaPayload.captcha.id,
      captchaAnswer: solveCaptcha(captchaPayload.captcha),
    },
  });
}

async function attachSessionCookie(page, value) {
  await page.context().addCookies([
    {
      name: "zhua_session",
      value,
      url: baseUrl,
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
}

async function main() {
  const login = await loginWithCaptcha();
  token = login.token;
  originalPreferenceRows = readPersistedNotificationPreferences(username);
  originalMuteRows = readPersistedRepositoryMutes(username);
  originalPreferences = await getNotificationPreferences();

  const repo = await api("/api/repos", {
    method: "POST",
    token,
    body: {
      name: repoName,
      description: "通知订阅浏览器检查临时仓库",
      visibility: "public",
      topics: ["browser-check", "notifications"],
      language: "JavaScript",
      license: "MIT",
    },
  });
  const issue = await api(repoApiPath(repo, "/issues"), {
    method: "POST",
    token,
    body: {
      title: "通知订阅浏览器检查",
      type: "测试",
      labels: ["通知"],
      assignees: [],
      body: "用于验证 Issue 订阅、仓库静默和通知偏好页面。",
    },
  });
  target = { repo, issue };

  const detail = await api(repoApiPath(repo, `/issues/${issue.number}`), { token });
  originalSubscribed = Boolean(detail.subscription?.subscribed);
  const nextSubscribed = !originalSubscribed;
  const issueUrl = `/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.name)}/issues/${issue.number}`;

  const browser = await chromium.launch({ executablePath });
  const page = await browser.newPage({ viewport: { width: 1366, height: 860 } });
  try {
    await attachSessionCookie(page, token);
    await page.goto(`${baseUrl}${issueUrl}`, { waitUntil: "networkidle" });
    await page.waitForSelector('[data-toggle-subscription][data-kind="issue"]');
    const text = await page.locator("body").innerText();
    if (!text.includes("Issue 通知")) throw new Error("Issue subscription panel was not rendered.");
    await page.locator('[data-toggle-subscription][data-kind="issue"]').click();
    await page.waitForSelector(`[data-toggle-subscription][data-kind="issue"][data-subscribed="${nextSubscribed ? "1" : "0"}"]`);
    const toggled = await api(repoApiPath(repo, `/issues/${issue.number}`), { token });
    if (Boolean(toggled.subscription?.subscribed) !== nextSubscribed) {
      throw new Error("Issue subscription API state did not match the clicked button.");
    }
    await page.screenshot({ path: "browser-subscriptions.png", fullPage: true });
    await page.locator('[data-toggle-subscription][data-kind="issue"]').click();
    await page.waitForSelector(`[data-toggle-subscription][data-kind="issue"][data-subscribed="${originalSubscribed ? "1" : "0"}"]`);

    await page.goto(`${baseUrl}/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.name)}`, { waitUntil: "networkidle" });
    const repoMuteButton = page.locator(`[data-toggle-repo-mute][data-repo-id="${repo.id}"]`);
    await repoMuteButton.waitFor();
    const repoWasMuted = (await repoMuteButton.getAttribute("data-muted")) === "true";
    await repoMuteButton.click();
    await page.waitForSelector(`[data-toggle-repo-mute][data-repo-id="${repo.id}"][data-muted="${repoWasMuted ? "false" : "true"}"]`);
    const quickMutedPreferences = await api("/api/user/notification-preferences", { token });
    const quickMuted = quickMutedPreferences.mutedRepositories?.some((item) => item.repoId === repo.id);
    if (quickMuted !== !repoWasMuted) {
      throw new Error("Repository quick mute button did not persist.");
    }
    await page.locator(`[data-toggle-repo-mute][data-repo-id="${repo.id}"]`).click();
    await page.waitForSelector(`[data-toggle-repo-mute][data-repo-id="${repo.id}"][data-muted="${repoWasMuted ? "true" : "false"}"]`);

    await setIssueSubscription(true);
    await page.goto(`${baseUrl}/settings/notifications?type=issue`, { waitUntil: "networkidle" });
    await page.waitForSelector('form[data-unsubscribe-selected-subscriptions]');
    await page.waitForSelector('form[data-update-notification-preferences]');
    const settingsText = await page.locator("body").innerText();
    if (!settingsText.includes("我的订阅列表")) throw new Error("Subscription preferences page was not rendered.");
    if (!settingsText.includes("通知类型") || !settingsText.includes("Issue 评论") || !settingsText.includes("静默仓库")) {
      throw new Error("Notification type preferences were not rendered.");
    }
    const nextIssueCommentPreference = !originalPreferences.issue_comments;
    await page
      .locator('form[data-update-notification-preferences] input[name="preference"][value="issue_comments"]')
      .setChecked(nextIssueCommentPreference);
    await page.locator('form[data-update-notification-preferences] button[type="submit"]').click();
    await page.waitForFunction(() =>
      document.querySelector('form[data-update-notification-preferences] [data-form-message]')?.textContent.includes("已保存")
    );
    const changedPreferences = await getNotificationPreferences();
    if (changedPreferences.issue_comments !== nextIssueCommentPreference) {
      throw new Error("Notification type preference did not persist.");
    }
    await setNotificationPreferences(originalPreferences);

    const muteSelect = page.locator('form[data-mute-repository-notifications] select[name="repoId"]');
    const targetMuteOption = muteSelect.locator(`option[value="${repo.id}"]`);
    if ((await muteSelect.isEnabled()) && (await targetMuteOption.count())) {
      await muteSelect.selectOption(repo.id);
      const repoId = repo.id;
      await page.locator('form[data-mute-repository-notifications] button[type="submit"]').click();
      await page.waitForSelector(`[data-unmute-repository-notifications][data-repo-id="${repoId}"]`);
      const mutedPreferences = await api("/api/user/notification-preferences", { token });
      if (!mutedPreferences.mutedRepositories?.some((item) => item.repoId === repoId)) {
        throw new Error("Muted repository did not persist.");
      }
      await page.locator(`[data-unmute-repository-notifications][data-repo-id="${repoId}"]`).click();
      await page.waitForFunction((id) => !document.querySelector(`[data-unmute-repository-notifications][data-repo-id="${id}"]`), repoId);
    }

    if (!settingsText.includes(issue.title)) throw new Error("Subscription preferences did not show the target issue.");
    await page.locator(`input[name="subscription"][value="issue:${issue.id}"]`).check();
    await page.locator('form[data-unsubscribe-selected-subscriptions] button[type="submit"]').click();
    await page.waitForFunction((id) => !document.querySelector(`input[name="subscription"][value="issue:${id}"]`), issue.id);
    const removed = await api(repoApiPath(repo, `/issues/${issue.number}`), { token });
    if (removed.subscription?.subscribed) throw new Error("Bulk unsubscribe did not update the issue subscription.");
  } finally {
    await browser.close();
  }

  await setIssueSubscription(originalSubscribed);
  console.log(
    JSON.stringify(
      {
        ok: true,
        issue: `${repo.owner}/${repo.name}#${issue.number}`,
        restored: originalSubscribed,
      },
      null,
      2
    )
  );
}

main()
  .catch((error) => {
    console.error(error.stack || error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await setNotificationPreferences(originalPreferences).catch(() => {});
    try {
      restorePersistedNotificationPreferences(username, originalPreferenceRows);
      restorePersistedRepositoryMutes(username, originalMuteRows);
    } catch (error) {
      // Keep browser checks from masking the original failure path.
    }
    await setIssueSubscription(originalSubscribed).catch(() => {});
    if (target?.repo && token && !deletedRepo) {
      await api(repoApiPath(target.repo), {
        method: "DELETE",
        token,
        body: { confirmName: target.repo.name },
      })
        .then(() => {
          deletedRepo = true;
        })
        .catch(() => {});
    }
    if (token) {
      await fetch(`${baseUrl}/api/auth/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: "{}",
      }).catch(() => {});
    }
  });
