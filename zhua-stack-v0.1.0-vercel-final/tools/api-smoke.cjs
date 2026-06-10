const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn, spawnSync } = require("child_process");
const crypto = require("crypto");
const { openDatabase, DEFAULT_DB_PATH } = require("../db");

const root = path.resolve(__dirname, "..");
const baseUrl = process.env.BASE_URL || "http://localhost:5177";
const username = process.env.SMOKE_USER || "caesarwang54";
const password = process.env.SMOKE_PASSWORD || process.env.ZHUA_DEFAULT_PASSWORD || "zhua123456";
const repoName = `sqlite-smoke-${Date.now()}`;
const orgSlug = `smoke-org-${Date.now()}`;
const collaboratorUsername = `smoke-collab-${Date.now()}`;
const collaboratorPassword = "zhua123456";
const outsiderUsername = `smoke-outsider-${Date.now()}`;
const outsiderPassword = "zhua123456";
const suspensionUsername = `smoke-suspend-${Date.now()}`;
const suspensionPassword = "zhua123456";
const testCaptchaHeaders = { "X-Zhua-Test-Captcha": "1" };
const cookieJar = new Map();
let csrfToken = "";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function repoApiPath(owner, name, suffix = "") {
  return `/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}${suffix}`;
}

function authenticatedHttpUrl(url, user, token) {
  const parsed = new URL(url);
  parsed.username = user;
  parsed.password = token;
  return parsed.toString();
}

function basicAuthHeader(user, token) {
  return `Basic ${Buffer.from(`${user}:${token}`).toString("base64")}`;
}

function splitSetCookieHeader(value) {
  if (!value) return [];
  return String(value).split(/,(?=\s*[^;,]+=)/g);
}

function rememberCookies(response) {
  const values =
    typeof response.headers.getSetCookie === "function"
      ? response.headers.getSetCookie()
      : splitSetCookieHeader(response.headers.get("set-cookie"));
  for (const header of values) {
    const [pair, ...attributes] = String(header).split(";");
    const index = pair.indexOf("=");
    if (index === -1) continue;
    const name = pair.slice(0, index).trim();
    const value = pair.slice(index + 1).trim();
    const maxAgeZero = attributes.some((item) => item.trim().toLowerCase() === "max-age=0");
    if (!name) continue;
    if (maxAgeZero) {
      cookieJar.delete(name);
    } else {
      cookieJar.set(name, value);
    }
  }
}

function cookieHeader({ includeSession = false } = {}) {
  return [...cookieJar.entries()]
    .filter(([name]) => includeSession || name !== "zhua_session")
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
}

async function fetchWithCookies(url, options = {}) {
  const { includeSessionCookie = false, ...fetchOptions } = options;
  const headers = { ...(options.headers || {}) };
  const cookies = cookieHeader({ includeSession: Boolean(includeSessionCookie) });
  if (cookies && !headers.Cookie) headers.Cookie = cookies;
  const response = await fetch(url, { ...fetchOptions, headers });
  rememberCookies(response);
  return response;
}

async function ensureCsrfToken() {
  if (csrfToken) return csrfToken;
  const response = await fetchWithCookies(`${baseUrl}/api/csrf`);
  const text = await response.text();
  let payload = {};
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch (error) {
      payload = {};
    }
  }
  assert(response.status === 200 && payload.csrfToken, `/api/csrf should return token: ${text}`);
  csrfToken = payload.csrfToken;
  return csrfToken;
}

async function api(pathname, options = {}) {
  const headers = { ...(options.headers || {}) };
  let body = options.body;

  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  if (body && typeof body !== "string") {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(body);
  }

  const method = options.method || "GET";
  const expected = options.expected || [200];
  const unsafe = ["POST", "PUT", "PATCH", "DELETE"].includes(String(method).toUpperCase());
  if (unsafe) {
    headers["X-CSRF-Token"] = await ensureCsrfToken();
  }
  let response;
  let lastError;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      response = await fetchWithCookies(`${baseUrl}${pathname}`, {
        method,
        headers,
        body,
      });
      if (response.status === 403 && unsafe && !expected.includes(403)) {
        csrfToken = "";
        headers["X-CSRF-Token"] = await ensureCsrfToken();
        response = await fetchWithCookies(`${baseUrl}${pathname}`, {
          method,
          headers,
          body,
        });
      }
      lastError = null;
      break;
    } catch (error) {
      lastError = error;
      const code = error.cause?.code || "";
      const shouldRetry = attempt === 0 && ["ECONNRESET", "UND_ERR_SOCKET"].includes(code);
      if (!shouldRetry) break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  if (!response) {
    const cause = lastError?.cause
      ? `; cause=${lastError.cause.code || lastError.cause.name || "unknown"} ${lastError.cause.message || ""}`.trim()
      : "";
    throw new Error(`${method} ${pathname} fetch failed: ${lastError?.message || "unknown error"}${cause}`);
  }
  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch (error) {
      data = { raw: text };
    }
  }

  if (!expected.includes(response.status)) {
    throw new Error(`${options.method || "GET"} ${pathname} returned ${response.status}: ${text}`);
  }
  return data;
}

async function expectForbidden(pathname, options = {}, message = `${pathname} should be forbidden`) {
  const result = await api(pathname, { ...options, expected: [403] });
  assert(result?.error, message);
  return result;
}

function solveCaptcha(captcha) {
  const match = String(captcha?.question || "").match(/(\d+)\s*\+\s*(\d+)/);
  if (!match) throw new Error(`Unsupported captcha question: ${captcha?.question || ""}`);
  return String(Number(match[1]) + Number(match[2]));
}

async function loginWithCaptcha(user, pass) {
  const captchaPayload = await api("/api/captcha?kind=login", { headers: testCaptchaHeaders });
  return api("/api/auth/login", {
    method: "POST",
    headers: { "X-Zhua-Return-Token": "1" },
    body: {
      username: user,
      password: pass,
      captchaId: captchaPayload.captcha.id,
      captchaAnswer: solveCaptcha(captchaPayload.captcha),
    },
  });
}

function legalAgreementPayload(bootstrap) {
  return {
    termsVersion: bootstrap.legalMeta?.termsVersion || "2026.06-local",
    privacyVersion: bootstrap.legalMeta?.privacyVersion || "2026.06-local",
    agreeLegal: true,
  };
}

async function acceptCurrentLegal(token) {
  const status = await api("/api/legal/consents", { token });
  if (status.legalConsent?.hasAcceptedCurrent) return status.legalConsent;
  const terms = status.legalConsent?.required?.find((item) => item.type === "terms");
  const privacy = status.legalConsent?.required?.find((item) => item.type === "privacy");
  const accepted = await api("/api/legal/consents", {
    method: "POST",
    token,
    body: {
      termsVersion: terms?.version || "2026.06-local",
      privacyVersion: privacy?.version || "2026.06-local",
      agreeLegal: true,
    },
  });
  assert(accepted.legalConsent?.hasAcceptedCurrent, "legal consent should be accepted");
  return accepted.legalConsent;
}

async function requestSmsCode(phone, purpose) {
  const smsCaptchaPayload = await api("/api/captcha?kind=sms", { headers: testCaptchaHeaders });
  const smsResult = await api("/api/sms/send-code", {
    method: "POST",
    headers: testCaptchaHeaders,
    body: {
      phone,
      purpose,
      captchaId: smsCaptchaPayload.captcha.id,
      captchaAnswer: solveCaptcha(smsCaptchaPayload.captcha),
    },
    expected: [200],
  });
  assert(smsResult.status === "accepted", "sms send should pass captcha and rate budget");
  assert(smsResult.devCode, "local smoke test should expose dev sms code");
  return smsResult.devCode;
}

async function rawFetch(url, options = {}) {
  let response;
  let lastError;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      response = await fetch(url, options);
      lastError = null;
      break;
    } catch (error) {
      lastError = error;
      const code = error.cause?.code || "";
      const shouldRetry = attempt === 0 && ["ECONNRESET", "UND_ERR_SOCKET"].includes(code);
      if (!shouldRetry) break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  if (!response) {
    const cause = lastError?.cause
      ? `; cause=${lastError.cause.code || lastError.cause.name || "unknown"} ${lastError.cause.message || ""}`.trim()
      : "";
    throw new Error(`fetch ${url} failed: ${lastError?.message || "unknown error"}${cause}`);
  }
  return response;
}

function runGit(args, options = {}) {
  const result = spawnSync("git", args, {
    cwd: options.cwd || root,
    encoding: "utf8",
    windowsHide: true,
  });
  if (result.status !== 0) {
    throw new Error((result.stderr || result.stdout || `git ${args.join(" ")} failed`).trim());
  }
  return (result.stdout || "").trim();
}

function runGitStatus(args, options = {}) {
  return spawnSync("git", args, {
    cwd: options.cwd || root,
    encoding: "utf8",
    windowsHide: true,
  });
}

function startWebhookReceiver(secret) {
  const receiverDir = fs.mkdtempSync(path.join(os.tmpdir(), "zhua-webhook-receiver-"));
  const requestsFile = path.join(receiverDir, "requests.json");
  fs.writeFileSync(requestsFile, "[]", "utf8");
  const receiverScript = `
const fs = require("fs");
const http = require("http");
const requestsFile = process.env.ZHUA_WEBHOOK_REQUESTS_FILE;
const requests = [];
function persist() {
  fs.writeFileSync(requestsFile, JSON.stringify(requests, null, 2), "utf8");
}
const server = http.createServer((req, res) => {
  const chunks = [];
  req.on("data", (chunk) => chunks.push(chunk));
  req.on("end", () => {
    const rawBody = Buffer.concat(chunks).toString("utf8");
    let payload = null;
    try {
      payload = JSON.parse(rawBody || "{}");
    } catch (error) {
      payload = { rawBody };
    }
    requests.push({ method: req.method, url: req.url, headers: req.headers, rawBody, payload });
    persist();
    res.writeHead(200, { "Content-Type": "text/plain" });
    res.end("ok");
  });
});
server.listen(0, "127.0.0.1", () => {
  process.stdout.write(String(server.address().port) + "\\n");
});
process.on("SIGTERM", () => server.close(() => process.exit(0)));
`;
  const child = spawn(process.execPath, ["-e", receiverScript], {
    env: { ...process.env, ZHUA_WEBHOOK_REQUESTS_FILE: requestsFile },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  return new Promise((resolve, reject) => {
    let stdout = "";
    let settled = false;
    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString("utf8");
      const port = Number(stdout.trim().split(/\r?\n/)[0]);
      if (settled || !Number.isFinite(port) || port <= 0) return;
      settled = true;
      resolve({
        url: `http://127.0.0.1:${port}/zhua-smoke-webhook`,
        get requests() {
          try {
            return JSON.parse(fs.readFileSync(requestsFile, "utf8"));
          } catch (error) {
            return [];
          }
        },
        close: () =>
          new Promise((done) => {
            let closed = false;
            const finish = () => {
              if (closed) return;
              closed = true;
              fs.rmSync(receiverDir, { recursive: true, force: true });
              done();
            };
            child.once("exit", () => {
              finish();
            });
            child.kill();
            setTimeout(() => {
              if (!child.killed) child.kill("SIGKILL");
              finish();
            }, 1000);
          }),
        expectedSignature(body) {
          return `sha256=${crypto.createHmac("sha256", secret).update(body).digest("hex")}`;
        },
      });
    });
    child.once("exit", (code) => {
      if (!settled) {
        settled = true;
        fs.rmSync(receiverDir, { recursive: true, force: true });
        reject(new Error(`webhook receiver exited before listening: ${code}`));
      }
    });
  });
}

async function waitFor(predicate, message, timeoutMs = 5000) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    if (await predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(message);
}

function assertRepositoryDeleted(owner, name) {
  const db = openDatabase(DEFAULT_DB_PATH);
  try {
    const repo = db.getRepository(owner, name);
    assert(!repo, "temporary repository should be deleted from SQLite");
  } finally {
    db.close();
  }
}

async function findUnreadNotification(token, type, subjectId) {
  const result = await api(`/api/notifications?status=unread&type=${encodeURIComponent(type)}&pageSize=50`, { token });
  return result.notifications.find((notification) => notification.type === type && notification.subjectId === subjectId);
}

function deleteRepoNotifications(owner, name) {
  const db = openDatabase(DEFAULT_DB_PATH);
  try {
    db.db.prepare("DELETE FROM notifications WHERE url LIKE ?").run(`/${owner}/${name}/%`);
  } finally {
    db.close();
  }
}

function deleteOrganization(slug) {
  const db = openDatabase(DEFAULT_DB_PATH);
  try {
    db.db.prepare("DELETE FROM notifications WHERE subject_type = 'organization_invitation' AND metadata_json LIKE ?").run(`%${slug}%`);
    db.db.prepare("DELETE FROM organizations WHERE lower(slug) = lower(?)").run(slug);
  } finally {
    db.close();
  }
}

function readNotificationPreferenceRows(account) {
  const db = openDatabase(DEFAULT_DB_PATH);
  try {
    return db.listNotificationPreferences(account);
  } finally {
    db.close();
  }
}

function readRepositoryMuteRows(account) {
  const db = openDatabase(DEFAULT_DB_PATH);
  try {
    return db.listRepositoryNotificationMutes(account);
  } finally {
    db.close();
  }
}

function restoreNotificationSettings(account, preferenceRows, muteRows) {
  if (!account) return;
  const db = openDatabase(DEFAULT_DB_PATH);
  try {
    db.transaction(() => {
      db.db.prepare("DELETE FROM notification_preferences WHERE lower(username) = lower(?)").run(account);
      db.db.prepare("DELETE FROM repository_notification_mutes WHERE lower(username) = lower(?)").run(account);
      const insertPreference = db.db.prepare(
        "INSERT INTO notification_preferences(username, category, enabled, updated_at) VALUES (?, ?, ?, ?)"
      );
      for (const row of preferenceRows || []) {
        insertPreference.run(row.username, row.category, row.enabled ? 1 : 0, row.updatedAt || new Date().toISOString());
      }
      const insertMute = db.db.prepare(
        "INSERT INTO repository_notification_mutes(username, repo_id, muted_at) VALUES (?, ?, ?)"
      );
      for (const row of muteRows || []) {
        insertMute.run(row.username, row.repoId, row.mutedAt || new Date().toISOString());
      }
    });
  } finally {
    db.close();
  }
}

async function main() {
  const bootstrap = await api("/api/bootstrap");
  assert(Array.isArray(bootstrap.repositories), "bootstrap should return repositories");
  assert(Array.isArray(bootstrap.users), "bootstrap should return users");
  assert(Array.isArray(bootstrap.issues), "bootstrap should return issues");
  assert(Array.isArray(bootstrap.pullRequests), "bootstrap should return pull requests");
  assert(Array.isArray(bootstrap.activities), "bootstrap should return activities");
  assert(Array.isArray(bootstrap.commitActivities), "bootstrap should return commit activities");
  assert(bootstrap.currentUser === null, "public bootstrap should not include a current user");
  assert(bootstrap.repositories.length === 0, "public bootstrap should not expose repositories before login");
  assert(bootstrap.issues.length === 0, "public bootstrap should not expose issues before login");
  assert(!Object.hasOwn(bootstrap, "sessions"), "bootstrap should not expose sessions");
  assert(!Object.hasOwn(bootstrap, "gitTokens"), "bootstrap should not expose git tokens");
  if (bootstrap.repositories.length) {
    assert(typeof bootstrap.repositories[0].issueCount === "number", "bootstrap repository should include issue stats");
    assert(typeof bootstrap.repositories[0].pullRequestCount === "number", "bootstrap repository should include pull request stats");
  }

  const publicMe = await api("/api/auth/me");
  assert(publicMe.user === null, "auth/me should be public but anonymous before login");
  await api("/api/search?q=SQLite", { expected: [401] });
  await api("/api/repositories", { expected: [401] });
  await api("/api/issues", { expected: [401] });
  await api("/api/pulls", { expected: [401] });
  await api("/api/projects", { expected: [401] });
  await api("/api/discussions", { expected: [401] });
  await api("/api/rankings?limit=5", { expected: [401] });

  const login = await loginWithCaptcha(username, password);
  assert(login.token, "login should return a bearer token");

  const token = login.token;
  await acceptCurrentLegal(token);
  let createdRepo = null;
  let forkedRepo = null;
  let deletedRepo = false;
  let gitTokenRecord = null;
  let gitToken = "";
  let restrictedGitTokenRecord = null;
  let restrictedGitToken = "";
  let collaboratorSessionToken = "";
  let outsiderSessionToken = "";
  let collaboratorReadTokenRecord = null;
  let collaboratorReadToken = "";
  let collaboratorWriteTokenRecord = null;
  let collaboratorWriteToken = "";
  let webhookReceiver = null;
  let createdWebhook = null;
  let smokeAssetSlug = "";
  let ownerOnlyAssetSlug = "";
  let groupMemberAssetSlug = "";
  let smokeAssetGroupSlug = "";
  const notificationIds = [];
  const originalOwnerPreferenceRows = readNotificationPreferenceRows(username);
  const originalOwnerMuteRows = readRepositoryMuteRows(username);

  try {
    const me = await api("/api/auth/me", { token });
    assert(me.user?.username === username, "auth/me should return the logged-in user");

    const security = await api("/api/user/security", { token });
    assert(Array.isArray(security.tokens), "security page should return git tokens");
    assert(Array.isArray(security.auditLogs), "security page should return audit logs");
    assert(security.auditLogs.some((item) => item.action === "account.login"), "security audit should include login");
    assert(
      security.sessions.some((session) => session.current && session.username === username),
      "security page should return the current session"
    );

    const createdGitToken = await api("/api/user/tokens", {
      method: "POST",
      token,
      body: { name: "API smoke HTTP push", scope: "write", expiresIn: "30" },
      expected: [201],
    });
    assert(createdGitToken.token && createdGitToken.record?.id, "git token should be created");
    assert(createdGitToken.record.scope === "write" && createdGitToken.record.expiresAt, "git token should include scope and expiry");
    gitTokenRecord = createdGitToken.record;
    gitToken = createdGitToken.token;
    const userAudit = await api("/api/user/audit?pageSize=20", { token });
    assert(userAudit.auditLogs.some((item) => item.action === "token.created"), "user audit endpoint should include token creation");

    const collaboratorPhone = `+8613${String(Date.now()).slice(-9)}`;
    const collaboratorSmsCode = await requestSmsCode(collaboratorPhone, "register");
    const registerCaptchaPayload = await api("/api/captcha?kind=register", { headers: testCaptchaHeaders });
    const registeredCollaborator = await api("/api/auth/register", {
      method: "POST",
      headers: { "X-Zhua-Return-Token": "1" },
      body: {
        username: collaboratorUsername,
        displayName: "Smoke Collaborator",
        password: collaboratorPassword,
        phone: collaboratorPhone,
        smsCode: collaboratorSmsCode,
        captchaId: registerCaptchaPayload.captcha.id,
        captchaAnswer: solveCaptcha(registerCaptchaPayload.captcha),
        ...legalAgreementPayload(bootstrap),
      },
      expected: [201],
    });
    assert(registeredCollaborator.token && registeredCollaborator.user?.username === collaboratorUsername, "register should create and login a user");
    collaboratorSessionToken = registeredCollaborator.token;

    const outsiderPhone = `+8614${String(Date.now()).slice(-9)}`;
    const outsiderSmsCode = await requestSmsCode(outsiderPhone, "register");
    const outsiderCaptchaPayload = await api("/api/captcha?kind=register", { headers: testCaptchaHeaders });
    const registeredOutsider = await api("/api/auth/register", {
      method: "POST",
      headers: { "X-Zhua-Return-Token": "1" },
      body: {
        username: outsiderUsername,
        displayName: "Smoke Outsider",
        password: outsiderPassword,
        phone: outsiderPhone,
        smsCode: outsiderSmsCode,
        captchaId: outsiderCaptchaPayload.captcha.id,
        captchaAnswer: solveCaptcha(outsiderCaptchaPayload.captcha),
        ...legalAgreementPayload(bootstrap),
      },
      expected: [201],
    });
    assert(registeredOutsider.token && registeredOutsider.user?.username === outsiderUsername, "register should create a separate outsider user");
    outsiderSessionToken = registeredOutsider.token;

    const suspensionPhone = `+8615${String(Date.now()).slice(-9)}`;
    const suspensionSmsCode = await requestSmsCode(suspensionPhone, "register");
    const suspensionCaptchaPayload = await api("/api/captcha?kind=register", { headers: testCaptchaHeaders });
    const registeredSuspensionUser = await api("/api/auth/register", {
      method: "POST",
      headers: { "X-Zhua-Return-Token": "1" },
      body: {
        username: suspensionUsername,
        displayName: "Smoke Suspended User",
        password: suspensionPassword,
        phone: suspensionPhone,
        smsCode: suspensionSmsCode,
        captchaId: suspensionCaptchaPayload.captcha.id,
        captchaAnswer: solveCaptcha(suspensionCaptchaPayload.captcha),
        ...legalAgreementPayload(bootstrap),
      },
      expected: [201],
    });
    assert(registeredSuspensionUser.token, "suspension smoke user should register and receive a session");

    const createdProject = await api("/api/projects", {
      method: "POST",
      token: collaboratorSessionToken,
      body: {
        title: "Smoke Project",
        description: "Project created by API smoke.",
        columns: ["待处理", "进行中", "已完成"],
      },
      expected: [201],
    });
    assert(createdProject.project?.columns?.length === 3, "project API should create default board columns");
    const createdProjectCard = await api(`/api/projects/${encodeURIComponent(createdProject.project.id)}/cards`, {
      method: "POST",
      token: collaboratorSessionToken,
      body: {
        columnId: createdProject.project.columns[0].id,
        title: "Smoke project card",
        note: "Project card created by API smoke.",
      },
      expected: [201],
    });
    assert(
      createdProjectCard.project?.columns?.[0]?.cards?.some((card) => card.title === "Smoke project card" && card.subjectType === "note"),
      "project card API should add note cards to columns"
    );
    const projectDirectory = await api("/api/projects", { token: collaboratorSessionToken });
    assert(
      projectDirectory.projects.some((project) => project.id === createdProject.project.id),
      "project directory should return created projects"
    );

    await expectForbidden("/api/admin/moderation?status=pending&pageSize=5", { token: collaboratorSessionToken }, "regular user should not read moderation queue");
    await expectForbidden(
      "/api/admin/moderation/not-real",
      { method: "PATCH", token: collaboratorSessionToken, body: { action: "approve" } },
      "regular user should not review moderation records"
    );
    await expectForbidden("/api/admin/reports?status=all&pageSize=5", { token: collaboratorSessionToken }, "regular user should not read report queue");
    await expectForbidden(
      "/api/admin/reports/not-real",
      { method: "PATCH", token: collaboratorSessionToken, body: { status: "confirmed" } },
      "regular user should not process reports"
    );
    await expectForbidden("/api/admin/takedowns?status=all&pageSize=5", { token: collaboratorSessionToken }, "regular user should not read takedowns");
    await expectForbidden(
      "/api/admin/takedowns",
      {
        method: "POST",
        token: collaboratorSessionToken,
        body: { targetType: "user", targetId: username, reason: "ordinary user must not create takedowns" },
      },
      "regular user should not create takedowns"
    );
    await expectForbidden("/api/admin/audit?pageSize=5", { token: collaboratorSessionToken }, "regular user should not read platform audit logs");
    await expectForbidden(
      `/api/admin/users/${encodeURIComponent(suspensionUsername)}/suspension`,
      { method: "POST", token: collaboratorSessionToken, body: { reason: "ordinary user must not suspend accounts" } },
      "regular user should not suspend accounts"
    );

    const suspendedUser = await api(`/api/admin/users/${encodeURIComponent(suspensionUsername)}/suspension`, {
      method: "POST",
      token,
      body: { reason: "API smoke suspension" },
      expected: [200],
    });
    assert(suspendedUser.user?.status === "suspended", "admin should suspend a user");
    const suspendedLoginCaptcha = await api("/api/captcha?kind=login", { headers: testCaptchaHeaders });
    await api("/api/auth/login", {
      method: "POST",
      headers: { "X-Zhua-Return-Token": "1" },
      body: {
        username: suspensionUsername,
        password: suspensionPassword,
        captchaId: suspendedLoginCaptcha.captcha.id,
        captchaAnswer: solveCaptcha(suspendedLoginCaptcha.captcha),
      },
      expected: [403],
    });
    const unsuspendedUser = await api(`/api/admin/users/${encodeURIComponent(suspensionUsername)}/suspension`, {
      method: "DELETE",
      token,
      expected: [200],
    });
    assert(unsuspendedUser.user?.status === "active", "admin should unsuspend a user");
    const resumedLogin = await loginWithCaptcha(suspensionUsername, suspensionPassword);
    assert(resumedLogin.token, "unsuspended user should be able to login again");

    const notificationCountBefore = await api("/api/notifications/unread-count", { token: collaboratorSessionToken });
    assert(typeof notificationCountBefore.unreadCount === "number", "notification unread count should be readable");
    const notificationDedupeKey = `api-smoke-${Date.now()}`;
    const createdNotification = await api("/api/notifications", {
      method: "POST",
      token: collaboratorSessionToken,
      body: {
        type: "system.smoke",
        title: "API smoke notification",
        body: "Created by API smoke test.",
        url: "/notifications",
        subjectType: "system",
        subjectId: notificationDedupeKey,
        metadata: { source: "api-smoke" },
        dedupeKey: notificationDedupeKey,
      },
      expected: [201],
    });
    notificationIds.push({ id: createdNotification.notification.id, recipient: collaboratorUsername });
    assert(createdNotification.notification.isRead === false, "created notification should start unread");
    assert(
      createdNotification.unreadCount === notificationCountBefore.unreadCount + 1,
      "created notification should increment unread count"
    );

    const duplicateNotification = await api("/api/notifications", {
      method: "POST",
      token: collaboratorSessionToken,
      body: {
        type: "system.smoke",
        title: "Duplicate API smoke notification",
        dedupeKey: notificationDedupeKey,
      },
      expected: [201],
    });
    assert(duplicateNotification.notification.id === createdNotification.notification.id, "notification dedupe should return existing row");
    assert(duplicateNotification.unreadCount === createdNotification.unreadCount, "notification dedupe should not increment unread count");

    const unreadNotifications = await api("/api/notifications?status=unread&type=system.smoke&q=smoke&pageSize=1", {
      token: collaboratorSessionToken,
    });
    assert(unreadNotifications.notifications.some((item) => item.id === createdNotification.notification.id), "notification list should filter unread notifications");
    assert(unreadNotifications.pagination.total >= 1, "notification list should paginate");

    const readNotification = await api(`/api/notifications/${encodeURIComponent(createdNotification.notification.id)}/read`, {
      method: "PATCH",
      token: collaboratorSessionToken,
      body: {},
      expected: [200],
    });
    assert(readNotification.notification.isRead === true, "notification should be markable as read");
    assert(readNotification.unreadCount === createdNotification.unreadCount - 1, "reading notification should decrement unread count");

    const secondNotification = await api("/api/notifications", {
      method: "POST",
      token: collaboratorSessionToken,
      body: {
        type: "system.smoke",
        title: "API smoke read-all notification",
        body: "Created by API smoke read-all test.",
        url: "/notifications",
      },
      expected: [201],
    });
    notificationIds.push({ id: secondNotification.notification.id, recipient: collaboratorUsername });
    const readAll = await api("/api/notifications/read-all", {
      method: "PATCH",
      token: collaboratorSessionToken,
      body: {},
      expected: [200],
    });
    assert(readAll.ok && readAll.unreadCount === 0, "all notifications should be markable as read");

    const bulkReadNotification = await api("/api/notifications", {
      method: "POST",
      token: collaboratorSessionToken,
      body: {
        type: "system.smoke",
        title: "API smoke bulk read notification",
        body: "Created by API smoke bulk read test.",
        url: "/notifications",
      },
      expected: [201],
    });
    notificationIds.push({ id: bulkReadNotification.notification.id, recipient: collaboratorUsername });
    const bulkRead = await api("/api/notifications/bulk?status=unread&type=system.smoke&pageSize=10", {
      method: "PATCH",
      token: collaboratorSessionToken,
      body: { action: "read", ids: [bulkReadNotification.notification.id] },
      expected: [200],
    });
    assert(bulkRead.changed === 1, "selected notifications should be markable as read through bulk API");
    assert(!bulkRead.notifications.some((item) => item.id === bulkReadNotification.notification.id), "bulk read result should respect unread filter");

    const bulkArchiveNotification = await api("/api/notifications", {
      method: "POST",
      token: collaboratorSessionToken,
      body: {
        type: "system.smoke",
        title: "API smoke archive notification",
        body: "Created by API smoke archive test.",
        url: "/notifications",
      },
      expected: [201],
    });
    notificationIds.push({ id: bulkArchiveNotification.notification.id, recipient: collaboratorUsername });
    const bulkArchive = await api("/api/notifications/bulk?box=inbox&type=system.smoke&pageSize=10", {
      method: "PATCH",
      token: collaboratorSessionToken,
      body: { action: "archive", ids: [bulkArchiveNotification.notification.id] },
      expected: [200],
    });
    assert(bulkArchive.changed === 1, "selected notifications should be archivable through bulk API");
    assert(!bulkArchive.notifications.some((item) => item.id === bulkArchiveNotification.notification.id), "archived notification should leave inbox result");
    const archivedNotifications = await api("/api/notifications?box=archived&type=system.smoke&pageSize=20", {
      token: collaboratorSessionToken,
    });
    assert(
      archivedNotifications.notifications.some((item) => item.id === bulkArchiveNotification.notification.id && item.archivedAt),
      "archived notifications should query from archive box"
    );

    const bulkDeleteNotification = await api("/api/notifications", {
      method: "POST",
      token: collaboratorSessionToken,
      body: {
        type: "system.smoke",
        title: "API smoke delete notification",
        body: "Created by API smoke delete test.",
        url: "/notifications",
      },
      expected: [201],
    });
    notificationIds.push({ id: bulkDeleteNotification.notification.id, recipient: collaboratorUsername });
    const bulkDelete = await api("/api/notifications/bulk?type=system.smoke&pageSize=20", {
      method: "PATCH",
      token: collaboratorSessionToken,
      body: { action: "delete", ids: [bulkDeleteNotification.notification.id] },
      expected: [200],
    });
    assert(bulkDelete.changed === 1, "selected notifications should be deletable through bulk API");
    assert(!bulkDelete.notifications.some((item) => item.id === bulkDeleteNotification.notification.id), "deleted notification should leave current result");

    const collaboratorReadTokenResult = await api("/api/user/tokens", {
      method: "POST",
      token: collaboratorSessionToken,
      body: { name: "read only smoke token", scope: "read", expiresIn: "7" },
      expected: [201],
    });
    collaboratorReadTokenRecord = collaboratorReadTokenResult.record;
    collaboratorReadToken = collaboratorReadTokenResult.token;
    assert(collaboratorReadTokenRecord.scope === "read", "read-only token should store read scope");
    assert(collaboratorReadTokenRecord.expiresSoon === true, "7-day token should be marked as expiring soon");

    createdRepo = await api("/api/repos", {
      method: "POST",
      token,
      body: {
        name: repoName,
        description: "SQLite API smoke repository",
        visibility: "public",
        topics: ["sqlite", "smoke"],
        language: "JavaScript",
        license: "MIT",
      },
      expected: [201],
    });
    assert(createdRepo.clonePath, "created repository should include a local clone path");
    assert(createdRepo.httpCloneUrl, "created repository should include an HTTP clone URL");
    const createdActivityFeed = await api(`/api/activity-feed?repoId=${encodeURIComponent(createdRepo.id)}&type=repository.created`, { token });
    assert(
      createdActivityFeed.activities.some((activity) => activity.eventType === "repository.created" && activity.repoId === createdRepo.id),
      "repository creation should appear in activity feed"
    );
    const repositoryDirectory = await api(
      `/api/repositories?q=${encodeURIComponent(repoName)}&language=JavaScript&visibility=public&pageSize=1`,
      { token }
    );
    assert(repositoryDirectory.pagination?.pageSize === 1, "repository directory should support page size");
    assert(repositoryDirectory.pagination?.total >= 1, "repository directory should return matching repositories");
    assert(
      repositoryDirectory.repositories.some((repo) => repo.id === createdRepo.id && typeof repo.issueCount === "number"),
      "repository directory should include visible repository summaries and stats"
    );
    assert(repositoryDirectory.languages.includes("JavaScript"), "repository directory should include language facets");
    const createdDiscussion = await api("/api/discussions", {
      method: "POST",
      token,
      body: {
        repoId: createdRepo.id,
        category: "路线图",
        title: "Smoke discussion",
        body: "Discussion created by API smoke.",
      },
      expected: [201],
    });
    assert(createdDiscussion.discussion?.number === 1, "discussion API should create a repository discussion");
    assert(createdDiscussion.discussion?.repo?.id === createdRepo.id, "discussion response should include visible repository summary");
    const discussionDirectory = await api(
      `/api/discussions?repoId=${encodeURIComponent(createdRepo.id)}&category=${encodeURIComponent("路线图")}&pageSize=1`,
      { token }
    );
    assert(discussionDirectory.pagination?.pageSize === 1, "discussion directory should support page size");
    assert(
      discussionDirectory.discussions.some((discussion) => discussion.id === createdDiscussion.discussion.id),
      "discussion directory should return created discussions"
    );
    assert(discussionDirectory.categories.includes("路线图"), "discussion directory should include category facets");
    const discussionDetail = await api(`/api/discussions/${encodeURIComponent(createdDiscussion.discussion.id)}`, { token });
    assert(discussionDetail.discussion?.id === createdDiscussion.discussion.id, "discussion detail should return the created discussion");
    assert(discussionDetail.discussion?.url?.includes(createdDiscussion.discussion.id), "discussion detail should expose a stable detail URL");
    const commentedDiscussion = await api(`/api/discussions/${encodeURIComponent(createdDiscussion.discussion.id)}/comments`, {
      method: "POST",
      token: collaboratorSessionToken,
      body: { body: "Following up from collaborator." },
      expected: [201],
    });
    assert(commentedDiscussion.discussion.commentCount === 1, "discussion comments should increase comment count");
    assert(
      commentedDiscussion.discussion.comments.some((comment) => comment.author === collaboratorUsername && comment.body.includes("Following up")),
      "discussion detail should include comments"
    );
    await api(repoApiPath(username, repoName, "/fork"), {
      method: "POST",
      body: { name: `${repoName}-anonymous-fork` },
      expected: [401],
    });
    await expectForbidden(
      repoApiPath(username, repoName, "/releases"),
      {
        method: "POST",
        token: collaboratorSessionToken,
        body: { tagName: "v-forbidden-read-user", title: "Forbidden release", target: "main" },
      },
      "user without repository write permission should not create releases"
    );

    const releaseTag = `v-smoke-${Date.now()}`;
    const releaseResult = await api(repoApiPath(username, repoName, "/releases"), {
      method: "POST",
      token,
      body: {
        tagName: releaseTag,
        title: "Smoke release",
        target: "main",
        body: "Release created by API smoke.",
      },
      expected: [201],
    });
    assert(releaseResult.release?.tagName === releaseTag, "release API should create a release record");
    assert(
      releaseResult.releases.some((release) => release.tagName === releaseTag),
      "release list should include the newly created release"
    );
    const outsiderPublicReleases = await api(repoApiPath(username, repoName, "/releases"), { token: outsiderSessionToken });
    assert(
      outsiderPublicReleases.releases.some((release) => release.tagName === releaseTag),
      "public repository releases should be readable by logged-in users"
    );

    forkedRepo = await api(repoApiPath(username, repoName, "/fork"), {
      method: "POST",
      token,
      body: {
        name: `${repoName}-fork`,
        description: "Fork created by API smoke.",
        visibility: "public",
      },
      expected: [201],
    });
    assert(forkedRepo.owner === username && forkedRepo.name === `${repoName}-fork`, "fork API should create a repository under current user");
    assert(forkedRepo.httpCloneUrl, "forked repository should expose an HTTP clone URL");
    runGit(["ls-remote", forkedRepo.httpCloneUrl]);
    await api(repoApiPath(username, repoName, "/fork"), {
      method: "POST",
      token,
      body: { name: forkedRepo.name },
      expected: [409],
    });

    const restrictedGitTokenResult = await api("/api/user/tokens", {
      method: "POST",
      token,
      body: {
        name: "restricted repo smoke token",
        scope: "read",
        expiresIn: "7",
        repositoryScope: "selected",
        repositoryIds: [createdRepo.id],
      },
      expected: [201],
    });
    restrictedGitTokenRecord = restrictedGitTokenResult.record;
    restrictedGitToken = restrictedGitTokenResult.token;
    assert(restrictedGitTokenRecord.repositoryIds.includes(createdRepo.id), "restricted token should store selected repository id");
    assert(restrictedGitTokenRecord.expiresSoon === true, "restricted 7-day token should be marked as expiring soon");
    runGit(["ls-remote", authenticatedHttpUrl(createdRepo.httpCloneUrl, username, restrictedGitToken)]);
    const otherRepo = bootstrap.repositories.find((repo) => repo.id !== createdRepo.id && repo.httpCloneUrl);
    if (otherRepo) {
      const outOfScopeRead = await rawFetch(`${otherRepo.httpCloneUrl}/info/refs?service=git-upload-pack`, {
        headers: { Authorization: basicAuthHeader(username, restrictedGitToken) },
      });
      assert(outOfScopeRead.status === 401, "restricted token should not read repositories outside its scope");
      await outOfScopeRead.text();
    }

    const repoScopedNotification = await api("/api/notifications", {
      method: "POST",
      token: collaboratorSessionToken,
      body: {
        type: "system.smoke",
        repoId: createdRepo.id,
        title: "API smoke repo scoped notification",
        body: "Created by API smoke repo filter test.",
        url: `/${username}/${repoName}`,
      },
      expected: [201],
    });
    notificationIds.push({ id: repoScopedNotification.notification.id, recipient: collaboratorUsername });
    const repoScopedNotifications = await api(`/api/notifications?repoId=${encodeURIComponent(createdRepo.id)}&type=system.smoke&pageSize=10`, {
      token: collaboratorSessionToken,
    });
    assert(
      repoScopedNotifications.notifications.some((item) => item.id === repoScopedNotification.notification.id && item.repoId === createdRepo.id),
      "notification list should filter by repository"
    );

    const updatedSettings = await api(repoApiPath(username, repoName, "/settings"), {
      method: "PATCH",
      token,
      body: {
        description: "SQLite API smoke repository updated",
        topics: "sqlite, direct-sql",
        language: "TypeScript",
        license: "Apache-2.0",
        visibility: "public",
        protectDefaultBranch: true,
      },
      expected: [200],
    });
    assert(updatedSettings.description === "SQLite API smoke repository updated", "repository settings should update");
    assert(updatedSettings.topics.includes("direct-sql"), "repository topics should update");
    assert(
      updatedSettings.branchProtections?.some((item) => item.branch === updatedSettings.defaultBranch && item.blockDirectPush),
      "repository settings should enable default branch protection"
    );

    const collaboratorInvitationResult = await api(repoApiPath(username, repoName, "/collaborator-invitations"), {
      method: "POST",
      token,
      body: {
        username: collaboratorUsername,
        permission: "read",
      },
      expected: [201],
    });
    assert(collaboratorInvitationResult.invitation.status === "pending", "collaborator invitation should be pending");
    assert(
      collaboratorInvitationResult.invitations.some((item) => item.username === collaboratorUsername && item.permission === "read"),
      "repository settings should include pending collaborator invitation"
    );
    const collaboratorInvitations = await api("/api/user/collaborator-invitations", { token: collaboratorSessionToken });
    const pendingInvitation = collaboratorInvitations.invitations.find((item) => item.id === collaboratorInvitationResult.invitation.id);
    assert(pendingInvitation?.repo?.name === repoName, "invited user should see pending collaborator invitation");
    const acceptedInvitation = await api(`/api/user/collaborator-invitations/${encodeURIComponent(pendingInvitation.id)}`, {
      method: "PATCH",
      token: collaboratorSessionToken,
      body: { action: "accept" },
      expected: [200],
    });
    assert(acceptedInvitation.invitation.status === "accepted", "collaborator invitation should be accepted");
    const addedCollaborator = await api(repoApiPath(username, repoName, "/collaborators"), {
      token,
      expected: [200],
    });
    assert(
      addedCollaborator.collaborators.some((item) => item.username === collaboratorUsername && item.permission === "read"),
      "repository collaborator should be added with read permission"
    );

    const privateSettings = await api(repoApiPath(username, repoName, "/settings"), {
      method: "PATCH",
      token,
      body: {
        visibility: "private",
      },
      expected: [200],
    });
    assert(privateSettings.visibility === "private", "repository should switch to private");
    await api(`/api/activity-feed?repoId=${encodeURIComponent(createdRepo.id)}`, { expected: [401] });
    const outsiderPrivateDirectory = await api(`/api/repositories?q=${encodeURIComponent(repoName)}&visibility=private&pageSize=10`, {
      token: outsiderSessionToken,
    });
    assert(
      !outsiderPrivateDirectory.repositories.some((repo) => repo.id === createdRepo.id),
      "repository directory should not expose private repositories to unrelated users"
    );
    await expectForbidden(
      repoApiPath(username, repoName, "/releases"),
      { token: outsiderSessionToken },
      "unrelated user should not read private repository releases"
    );
    await expectForbidden(
      repoApiPath(username, repoName, "/fork"),
      { method: "POST", token: outsiderSessionToken, body: { name: `${repoName}-outsider-fork` } },
      "unrelated user should not fork a private repository"
    );
    await expectForbidden(
      repoApiPath(username, repoName, "/settings"),
      { token: outsiderSessionToken },
      "unrelated user should not read repository settings"
    );
    await expectForbidden(repoApiPath(username, repoName, "/settings"), { token: collaboratorSessionToken }, "read collaborator should not read repository settings");
    await expectForbidden(
      repoApiPath(username, repoName),
      { method: "DELETE", token: collaboratorSessionToken, body: { confirmName: repoName } },
      "regular user should not delete another user's repository"
    );
    await expectForbidden(
      repoApiPath(username, repoName, "/labels"),
      { method: "POST", token: collaboratorSessionToken, body: { name: "forbidden", color: "#0969da" } },
      "regular user should not manage another repository's labels"
    );
    await expectForbidden(
      repoApiPath(username, repoName, "/templates"),
      { method: "POST", token: collaboratorSessionToken, body: { title: "Forbidden template", body: "nope" } },
      "regular user should not manage another repository's issue templates"
    );
    const permissionIssue = await api(repoApiPath(username, repoName, "/issues"), {
      method: "POST",
      token,
      body: { title: "Permission smoke issue", body: "Owner-created issue for permission checks." },
      expected: [201],
    });
    await expectForbidden(
      repoApiPath(username, repoName, `/issues/${permissionIssue.number}`),
      { method: "PATCH", token: collaboratorSessionToken, body: { title: "forbidden edit" } },
      "read collaborator should not edit another user's issue"
    );
    await expectForbidden(
      repoApiPath(username, repoName, `/issues/${permissionIssue.number}`),
      { method: "DELETE", token: collaboratorSessionToken },
      "read collaborator should not delete another user's issue"
    );
    await api(repoApiPath(username, repoName, `/issues/${permissionIssue.number}`), {
      method: "DELETE",
      token,
      expected: [200],
    });
    await api(repoApiPath(username, repoName, `/issues/${permissionIssue.number}`), { token, expected: [404] });

    const organizationResult = await api("/api/orgs", {
      method: "POST",
      token,
      body: {
        slug: orgSlug,
        name: "Smoke Organization",
        description: "API smoke organization",
      },
      expected: [201],
    });
    assert(organizationResult.organization.slug === orgSlug, "organization should be created");
    assert(organizationResult.organization.canManage === true, "creator should be organization owner");
    const orgInvitationResult = await api(`/api/orgs/${encodeURIComponent(orgSlug)}/invitations`, {
      method: "POST",
      token,
      body: { username: collaboratorUsername, role: "member" },
      expected: [201],
    });
    assert(orgInvitationResult.invitation.status === "pending", "organization invitation should be pending");
    const userOrgInvitations = await api("/api/user/organization-invitations", { token: collaboratorSessionToken });
    const pendingOrgInvitation = userOrgInvitations.invitations.find((item) => item.id === orgInvitationResult.invitation.id);
    assert(pendingOrgInvitation?.organization?.slug === orgSlug, "invited user should see pending organization invitation");
    const acceptedOrgInvitation = await api(`/api/user/organization-invitations/${encodeURIComponent(pendingOrgInvitation.id)}`, {
      method: "PATCH",
      token: collaboratorSessionToken,
      body: { action: "accept" },
      expected: [200],
    });
    assert(acceptedOrgInvitation.invitation.status === "accepted", "organization invitation should be accepted");
    const orgDetailForMember = await api(`/api/orgs/${encodeURIComponent(orgSlug)}`, { token: collaboratorSessionToken });
    assert(orgDetailForMember.organization.role === "member", "organization member should read organization detail");
    await expectForbidden(
      `/api/orgs/${encodeURIComponent(orgSlug)}/invitations`,
      { method: "POST", token: collaboratorSessionToken, body: { username, role: "member" } },
      "organization member should not invite users"
    );
    await expectForbidden(
      `/api/orgs/${encodeURIComponent(orgSlug)}/teams`,
      { method: "POST", token: collaboratorSessionToken, body: { slug: "forbidden", name: "Forbidden Team" } },
      "organization member should not create teams"
    );
    const teamResult = await api(`/api/orgs/${encodeURIComponent(orgSlug)}/teams`, {
      method: "POST",
      token,
      body: { slug: "core", name: "Core Team", description: "Smoke team" },
      expected: [201],
    });
    assert(teamResult.team.slug === "core", "organization team should be created");
    const teamMemberResult = await api(`/api/orgs/${encodeURIComponent(orgSlug)}/teams/core/members`, {
      method: "POST",
      token,
      body: { username: collaboratorUsername },
      expected: [201],
    });
    assert(teamMemberResult.team.members.some((item) => item.username === collaboratorUsername), "team member should be added");
    await expectForbidden(
      `/api/orgs/${encodeURIComponent(orgSlug)}/teams/core/members`,
      { method: "POST", token: collaboratorSessionToken, body: { username } },
      "organization member should not manage team members"
    );
    await expectForbidden(
      `/api/orgs/${encodeURIComponent(orgSlug)}/teams/core/repos`,
      { method: "POST", token: collaboratorSessionToken, body: { repoId: createdRepo.id, permission: "read" } },
      "organization member should not manage team repositories"
    );
    const teamRepoGrant = await api(`/api/orgs/${encodeURIComponent(orgSlug)}/teams/core/repos`, {
      method: "POST",
      token,
      body: { repoId: createdRepo.id, permission: "write" },
      expected: [201],
    });
    assert(teamRepoGrant.grant.permission === "write", "team should receive write permission on repository");
    const collaboratorViaTeamSettings = await api(repoApiPath(username, repoName, "/settings"), { token: collaboratorSessionToken, expected: [403] });
    assert(collaboratorViaTeamSettings?.error, "team write member should not become repository admin");

    const starred = await api(repoApiPath(username, repoName, "/star"), {
      method: "POST",
      token,
      body: {},
      expected: [200],
    });
    assert(starred.stars === 1 && starred.starred === true, "repository stars should count current user's star");
    const unstarred = await api(repoApiPath(username, repoName, "/star"), {
      method: "DELETE",
      token,
      body: {},
      expected: [200],
    });
    assert(unstarred.stars === 0 && unstarred.starred === false, "repository unstar should remove current user's star");
    assert(unstarred.watched === true && unstarred.watchers === 1, "repository owner should watch newly-created repositories");
    const unwatched = await api(repoApiPath(username, repoName, "/watch"), {
      method: "DELETE",
      token,
      body: {},
      expected: [200],
    });
    assert(unwatched.watchers === 0 && unwatched.watched === false, "repository unwatch should remove current user's watch");
    const watched = await api(repoApiPath(username, repoName, "/watch"), {
      method: "POST",
      token,
      body: {},
      expected: [200],
    });
    assert(watched.watchers === 1 && watched.watched === true, "repository watch should count current user's watch");

    await requestSmsCode(`+8615${String(Date.now()).slice(-9)}`, "login");

    const smokeSshPublicKey = `ssh-ed25519 ${Buffer.from(`api-smoke-${Date.now()}-${crypto.randomBytes(8).toString("hex")}`).toString("base64")} api-smoke`;
    const sshKey = await api("/api/user/ssh-keys", {
      method: "POST",
      token,
      body: {
        name: "api smoke key",
        publicKey: smokeSshPublicKey,
      },
      expected: [201],
    });
    assert(sshKey.key?.fingerprint, "ssh key should store fingerprint");
    await api(`/api/user/ssh-keys/${encodeURIComponent(sshKey.key.id)}`, { method: "DELETE", token, expected: [200] });

    const assetGroupSlug = `asset-smoke-${Date.now()}`;
    smokeAssetGroupSlug = assetGroupSlug;
    const assetGroup = await api("/api/groups", {
      method: "POST",
      token,
      body: { name: "Asset Smoke Group", slug: assetGroupSlug, description: "Skill and Agent smoke group" },
      expected: [201],
    });
    assert(assetGroup.group?.memberCount === 1, "asset group should start with leader");
    const assetGroupMember = await api(`/api/groups/${encodeURIComponent(assetGroupSlug)}/members`, {
      method: "POST",
      token,
      body: { username: collaboratorUsername },
      expected: [201],
    });
    assert(assetGroupMember.group.members.some((item) => item.username === collaboratorUsername), "asset group should accept member");

    groupMemberAssetSlug = `member-skill-${Date.now()}`;
    const groupMemberAsset = await api("/api/marketplace", {
      method: "POST",
      token: collaboratorSessionToken,
      body: {
        type: "skill",
        title: "Member Group Skill",
        slug: groupMemberAssetSlug,
        summary: "Group member permission smoke",
        body: "Created by a group member before leaving the group.",
        groupId: assetGroup.group.id,
      },
      expected: [202],
    });
    assert(groupMemberAsset.asset.owner?.members?.some((item) => item.username === collaboratorUsername), "group member asset should belong to the group");
    const groupMemberEdit = await api(`/api/marketplace/${encodeURIComponent(groupMemberAssetSlug)}`, {
      method: "PATCH",
      token: collaboratorSessionToken,
      body: { summary: "Group member permission smoke v2" },
      expected: [202],
    });
    assert(groupMemberEdit.asset.status === "pending", "group asset author should edit while still a member");
    await expectForbidden(
      `/api/groups/${encodeURIComponent(assetGroupSlug)}/members/${encodeURIComponent(username)}`,
      { method: "DELETE", token: collaboratorSessionToken },
      "regular group member should not remove another member"
    );
    await api(`/api/groups/${encodeURIComponent(assetGroupSlug)}/members/${encodeURIComponent(collaboratorUsername)}`, {
      method: "DELETE",
      token: collaboratorSessionToken,
      expected: [200],
    });
    await api(`/api/marketplace/${encodeURIComponent(groupMemberAssetSlug)}`, {
      method: "PATCH",
      token: collaboratorSessionToken,
      body: { summary: "forbidden after leaving" },
      expected: [403],
    });
    await api(`/api/groups/${encodeURIComponent(assetGroupSlug)}/members`, {
      method: "POST",
      token,
      body: { username: collaboratorUsername },
      expected: [201],
    });

    const assetSlug = `skill-smoke-${Date.now()}`;
    smokeAssetSlug = assetSlug;
    const submittedAsset = await api("/api/marketplace", {
      method: "POST",
      token,
      body: {
        type: "skill",
        title: "API Smoke Skill",
        slug: assetSlug,
        summary: "Plain text smoke skill",
        body: "This skill is text only and should enter moderation.",
        installText: "npm install zhua-smoke-skill",
        runExample: "zhua-smoke-skill --demo",
        compatibility: "Node.js 20+",
        riskFlags: ["requires external link", "runs local command"],
        groupId: assetGroup.group.id,
      },
      expected: [202],
    });
    assert(submittedAsset.asset.status === "pending", "marketplace asset should start pending");
    assert(submittedAsset.asset.versions?.length === 1, "marketplace asset should create v1 version record");
    assert(submittedAsset.asset.versions?.[0]?.versionNumber === 1, "marketplace first version should be v1");
    const pendingModeration = await api("/api/admin/moderation?status=pending&pageSize=100", { token });
    assert(pendingModeration.meta?.version === "v0.1.0", "moderation admin meta should expose release version");
    assert(
      pendingModeration.meta.statuses.some((item) => item.value === "hidden") &&
        pendingModeration.meta.statuses.some((item) => item.value === "takedown"),
      "moderation admin meta should expose unified status taxonomy"
    );
    assert(pendingModeration.meta.rejectionReasons.length >= 3, "moderation admin meta should expose rejection reason templates");
    assert(pendingModeration.meta.operatingLines.length === 3, "moderation admin meta should expose product/safety/technical lines");
    const assetModeration = pendingModeration.moderation.find((item) => item.subjectType === "marketplace_asset" && item.subjectId === submittedAsset.asset.id);
    assert(assetModeration, "marketplace asset should create moderation record");
    await api(`/api/admin/moderation/${encodeURIComponent(assetModeration.id)}`, {
      method: "PATCH",
      token,
      body: { action: "approve" },
      expected: [200],
    });
    const moderationAudit = await api("/api/admin/audit?scope=moderation&pageSize=100", { token });
    assert(moderationAudit.meta?.scopes?.includes("moderation"), "admin audit endpoint should expose moderation scope");
    assert(
      moderationAudit.auditLogs.some((item) => item.action === "moderation.approved" && item.targetId === submittedAsset.asset.id),
      "admin audit endpoint should include moderation decisions"
    );
    const approvedAsset = await api(`/api/marketplace/${encodeURIComponent(assetSlug)}`, { token });
    assert(approvedAsset.asset.status === "approved", "approved marketplace asset should be visible");
    assert(approvedAsset.asset.versions?.[0]?.status === "approved", "moderation approval should sync latest asset version status");
    assert(approvedAsset.asset.installText.includes("npm install"), "marketplace asset should expose install instructions");
    assert(approvedAsset.asset.runExample.includes("--demo"), "marketplace asset should expose run example");
    assert(approvedAsset.asset.compatibility === "Node.js 20+", "marketplace asset should expose compatibility");
    assert(approvedAsset.asset.riskFlags.includes("runs local command"), "marketplace asset should expose risk flags");
    assert(approvedAsset.asset.manifest?.name === assetSlug, "marketplace asset should expose generated skill.json manifest");
    assert(/^[a-f0-9]{64}$/.test(approvedAsset.asset.packageSha256 || ""), "marketplace asset should expose package checksum");
    assert(["passed", "review", "blocked"].includes(approvedAsset.asset.securityStatus), "marketplace asset should expose security status");
    assert(typeof approvedAsset.asset.securityScore === "number", "marketplace asset should expose security score");
    const ratedAsset = await api(`/api/marketplace/${encodeURIComponent(assetSlug)}/rating`, {
      method: "POST",
      token,
      body: { rating: 5 },
      expected: [200],
    });
    assert(ratedAsset.asset.ratingAverage === 5 && ratedAsset.asset.ratingCount === 1 && ratedAsset.asset.userRating === 5, "marketplace rating should store current user's score");
    const reratedAsset = await api(`/api/marketplace/${encodeURIComponent(assetSlug)}/rating`, {
      method: "POST",
      token,
      body: { rating: 4 },
      expected: [200],
    });
    assert(reratedAsset.asset.ratingAverage === 4 && reratedAsset.asset.ratingCount === 1 && reratedAsset.asset.userRating === 4, "marketplace rating should update existing score");
    const unratedAsset = await api(`/api/marketplace/${encodeURIComponent(assetSlug)}/rating`, {
      method: "DELETE",
      token,
      expected: [200],
    });
    assert(unratedAsset.asset.ratingAverage === 0 && unratedAsset.asset.ratingCount === 0 && unratedAsset.asset.userRating === null, "marketplace rating delete should remove score");
    ownerOnlyAssetSlug = `owner-only-skill-${Date.now()}`;
    const ownerOnlyAsset = await api("/api/marketplace", {
      method: "POST",
      token,
      body: {
        type: "skill",
        title: "Owner Only Skill",
        slug: ownerOnlyAssetSlug,
        summary: "Owner-only permission smoke",
        body: "This owner-only skill is used for permission checks.",
      },
      expected: [202],
    });
    const ownerOnlyModerationList = await api("/api/admin/moderation?status=pending&pageSize=100", { token });
    const ownerOnlyModeration = ownerOnlyModerationList.moderation.find(
      (item) => item.subjectType === "marketplace_asset" && item.subjectId === ownerOnlyAsset.asset.id
    );
    assert(ownerOnlyModeration, "owner-only marketplace asset should create moderation record");
    await api(`/api/admin/moderation/${encodeURIComponent(ownerOnlyModeration.id)}`, {
      method: "PATCH",
      token,
      body: { action: "approve" },
      expected: [200],
    });
    const editedOwnerOnlyAsset = await api(`/api/marketplace/${encodeURIComponent(ownerOnlyAssetSlug)}`, {
      method: "PATCH",
      token,
      body: {
        summary: "Owner-only permission smoke v2",
        body: "This owner-only skill now has a second version.",
      },
      expected: [202],
    });
    assert(editedOwnerOnlyAsset.asset.status === "pending", "marketplace edit should return to pending review");
    assert(editedOwnerOnlyAsset.asset.versions?.[0]?.versionNumber === 2, "marketplace edit should create v2 version record");
    const forbiddenAssetEdit = await api(`/api/marketplace/${encodeURIComponent(ownerOnlyAssetSlug)}`, {
      method: "PATCH",
      token: collaboratorSessionToken,
      body: { summary: "forbidden edit" },
      expected: [403],
    });
    assert(forbiddenAssetEdit?.error, "regular user should not edit another user's Skill");
    const forbiddenAssetDelete = await api(`/api/marketplace/${encodeURIComponent(ownerOnlyAssetSlug)}`, {
      method: "DELETE",
      token: collaboratorSessionToken,
      expected: [403],
    });
    assert(forbiddenAssetDelete?.error, "regular user should not delete another user's Skill");
    const favoredAsset = await api(`/api/marketplace/${encodeURIComponent(assetSlug)}/favorite`, {
      method: "POST",
      token,
      body: {},
      expected: [200],
    });
    assert(favoredAsset.asset.stars === 1 && favoredAsset.asset.favorited, "marketplace favorite should count real rows");
    const submittedComment = await api(`/api/marketplace/${encodeURIComponent(assetSlug)}/comments`, {
      method: "POST",
      token: collaboratorSessionToken,
      body: { body: "Plain text marketplace comment" },
      expected: [202],
    });
    assert(submittedComment.comment.status === "pending", "marketplace comment should start pending");
    const pendingCommentModeration = await api("/api/admin/moderation?status=pending&pageSize=100", { token });
    const commentModeration = pendingCommentModeration.moderation.find(
      (item) => item.subjectType === "marketplace_comment" && item.subjectId === `${submittedAsset.asset.id}:${submittedComment.comment.id}`
    );
    assert(commentModeration, "marketplace comment should create moderation record");
    await api(`/api/admin/moderation/${encodeURIComponent(commentModeration.id)}`, {
      method: "PATCH",
      token,
      body: { action: "approve" },
      expected: [200],
    });
    await api(`/api/marketplace/${encodeURIComponent(assetSlug)}/comments/${encodeURIComponent(submittedComment.comment.id)}`, {
      method: "DELETE",
      token,
      expected: [200],
    });

    const pendingDeleteSlug = `delete-pending-skill-${Date.now()}`;
    const pendingDeleteAsset = await api("/api/marketplace", {
      method: "POST",
      token: collaboratorSessionToken,
      body: {
        type: "skill",
        title: "Pending Delete Skill",
        slug: pendingDeleteSlug,
        summary: "Pending deletion smoke",
        body: "This pending asset will be removed by moderation delete.",
      },
      expected: [202],
    });
    const pendingDeleteModerationList = await api("/api/admin/moderation?status=pending&pageSize=100", { token });
    const pendingDeleteModeration = pendingDeleteModerationList.moderation.find(
      (item) => item.subjectType === "marketplace_asset" && item.subjectId === pendingDeleteAsset.asset.id
    );
    assert(pendingDeleteModeration, "pending asset should create moderation record before admin deletion");
    await api(`/api/admin/moderation/${encodeURIComponent(pendingDeleteModeration.id)}`, {
      method: "DELETE",
      token,
      expected: [200],
    });
    await api(`/api/marketplace/${encodeURIComponent(pendingDeleteSlug)}`, { token: collaboratorSessionToken, expected: [404] });
    const rankings = await api("/api/rankings?limit=5", { token });
    assert(rankings.skills.some((item) => item.username === username), "skill ranking should count approved assets");

    const webhookSecret = "api-smoke-webhook-secret";
    webhookReceiver = await startWebhookReceiver(webhookSecret);
    const webhookResult = await api(repoApiPath(username, repoName, "/webhooks"), {
      method: "POST",
      token,
      body: {
        url: webhookReceiver.url,
        secret: webhookSecret,
        events: ["push"],
        active: true,
      },
      expected: [201],
    });
    createdWebhook = webhookResult.webhook;
    assert(createdWebhook?.id && createdWebhook.hasSecret, "repository webhook should be created without exposing secret");
    assert(createdWebhook.events.includes("push"), "repository webhook should store push event");
    await api(repoApiPath(username, repoName, "/webhooks"), { token: collaboratorSessionToken, expected: [403] });

    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "zhua-api-smoke-"));
    try {
      const pushRemote = authenticatedHttpUrl(createdRepo.httpCloneUrl, username, gitToken);
      runGit(["clone", "--quiet", createdRepo.clonePath, tempDir]);
      runGit(["config", "user.name", "SQLite Smoke"], { cwd: tempDir });
      runGit(["config", "user.email", "sqlite-smoke@zhua.local"], { cwd: tempDir });
      runGit(["remote", "set-url", "origin", pushRemote], { cwd: tempDir });
      fs.writeFileSync(path.join(tempDir, "protected-main.md"), `# Protected main\n\n${new Date().toISOString()}\n`, "utf8");
      runGit(["add", "protected-main.md"], { cwd: tempDir });
      runGit(["commit", "-m", "Try protected main push"], { cwd: tempDir });
      const protectedMainPush = runGitStatus(["push", "origin", "main"], { cwd: tempDir });
      assert(protectedMainPush.status !== 0, "protected default branch should reject direct HTTP push");
      assert(
        `${protectedMainPush.stderr}\n${protectedMainPush.stdout}`.includes("受保护分支"),
        "protected branch rejection should explain the branch protection"
      );
      runGit(["reset", "--hard", "origin/main"], { cwd: tempDir });
      runGit(["checkout", "-b", "smoke-branch"], { cwd: tempDir });
      fs.writeFileSync(path.join(tempDir, "sqlite-smoke.md"), `# SQLite smoke\n\n中文搜索烟测\n\n${new Date().toISOString()}\n`, "utf8");
      runGit(["add", "sqlite-smoke.md"], { cwd: tempDir });
      runGit(["commit", "-m", "Add SQLite smoke file"], { cwd: tempDir });
      runGit(["push", "origin", "smoke-branch"], { cwd: tempDir });
      runGit(["checkout", "main"], { cwd: tempDir });
      runGit(["checkout", "-b", "smoke-extra"], { cwd: tempDir });
      fs.writeFileSync(path.join(tempDir, "smoke-extra.md"), `# Extra branch\n\n${new Date().toISOString()}\n`, "utf8");
      runGit(["add", "smoke-extra.md"], { cwd: tempDir });
      runGit(["commit", "-m", "Add extra branch file"], { cwd: tempDir });
      runGit(["checkout", "main"], { cwd: tempDir });
      runGit(["checkout", "-b", "smoke-delete"], { cwd: tempDir });
      fs.writeFileSync(path.join(tempDir, "smoke-delete.md"), `# Delete branch\n\n${new Date().toISOString()}\n`, "utf8");
      runGit(["add", "smoke-delete.md"], { cwd: tempDir });
      runGit(["commit", "-m", "Add delete branch file"], { cwd: tempDir });
      runGit(["push", "origin", "smoke-extra", "smoke-delete"], { cwd: tempDir });
      runGit(["checkout", "smoke-extra"], { cwd: tempDir });
      runGit(["reset", "--hard", "main"], { cwd: tempDir });
      runGit(["push", "--force", "origin", "smoke-extra"], { cwd: tempDir });
      runGit(["push", "origin", "--delete", "smoke-delete"], { cwd: tempDir });

      const anonymousPrivateRead = await rawFetch(`${createdRepo.httpCloneUrl}/info/refs?service=git-upload-pack`);
      assert(anonymousPrivateRead.status === 401, "private repository should reject anonymous HTTP clone");
      await anonymousPrivateRead.text();
      runGit(["ls-remote", authenticatedHttpUrl(createdRepo.httpCloneUrl, collaboratorUsername, collaboratorReadToken)]);

      runGit(["checkout", "main"], { cwd: tempDir });
      runGit(["checkout", "-b", "collab-push"], { cwd: tempDir });
      fs.writeFileSync(path.join(tempDir, "collab-push.md"), `# Collaborator push\n\n${new Date().toISOString()}\n`, "utf8");
      runGit(["add", "collab-push.md"], { cwd: tempDir });
      runGit(["commit", "-m", "Add collaborator push file"], { cwd: tempDir });
      runGit(["remote", "set-url", "origin", authenticatedHttpUrl(createdRepo.httpCloneUrl, collaboratorUsername, collaboratorReadToken)], {
        cwd: tempDir,
      });
      const readOnlyPush = runGitStatus(["push", "origin", "collab-push"], { cwd: tempDir });
      assert(readOnlyPush.status !== 0, "read-only token should not be allowed to push");

      const collaboratorWriteTokenResult = await api("/api/user/tokens", {
        method: "POST",
        token: collaboratorSessionToken,
        body: { name: "team write smoke token", scope: "write", expiresIn: "7" },
        expected: [201],
      });
      collaboratorWriteTokenRecord = collaboratorWriteTokenResult.record;
      collaboratorWriteToken = collaboratorWriteTokenResult.token;
      runGit(["remote", "set-url", "origin", authenticatedHttpUrl(createdRepo.httpCloneUrl, collaboratorUsername, collaboratorWriteToken)], {
        cwd: tempDir,
      });
      runGit(["push", "origin", "collab-push"], { cwd: tempDir });

      await api(repoApiPath(username, repoName, "/collaborators"), {
        method: "POST",
        token,
        body: {
          username: collaboratorUsername,
          permission: "write",
        },
        expected: [201],
      });
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }

    await waitFor(
      () => webhookReceiver.requests.some((request) => request.payload?.repository?.fullName === `${username}/${repoName}`),
      "post-receive should deliver at least one push webhook"
    );
    const webhookRequest = webhookReceiver.requests.find((request) => request.payload?.repository?.fullName === `${username}/${repoName}`);
    assert(webhookRequest.method === "POST", "push webhook should use POST");
    assert(webhookRequest.headers["x-zhua-event"] === "push", "push webhook should include event header");
    assert(
      webhookRequest.headers["x-zhua-signature-256"] === webhookReceiver.expectedSignature(webhookRequest.rawBody),
      "push webhook should include HMAC signature"
    );
    assert(Array.isArray(webhookRequest.payload.refs) && webhookRequest.payload.refs.length >= 1, "push webhook payload should include ref changes");
    let webhookDeliveries = null;
    await waitFor(
      async () => {
        webhookDeliveries = await api(repoApiPath(username, repoName, `/webhooks/${encodeURIComponent(createdWebhook.id)}/deliveries`), { token });
        return webhookDeliveries.deliveries.some(
          (delivery) => delivery.webhookId === createdWebhook.id && delivery.event === "push" && delivery.status === "success"
        );
      },
      "push webhook delivery should be recorded as success"
    );
    const disabledWebhookResult = await api(repoApiPath(username, repoName, `/webhooks/${encodeURIComponent(createdWebhook.id)}`), {
      method: "PATCH",
      token,
      body: { active: false },
      expected: [200],
    });
    assert(disabledWebhookResult.webhook.active === false, "repository webhook should be disableable");

    const afterHttpPush = await api("/api/bootstrap", { token });
    const pushedRepo = afterHttpPush.repositories.find((repo) => repo.owner === username && repo.name === repoName);
    assert(pushedRepo, "pushed repository should remain visible after HTTP push");
    assert(new Date(pushedRepo.updatedAt) >= new Date(starred.updatedAt), "HTTP push should update repository updatedAt");
    const searchDb = openDatabase(DEFAULT_DB_PATH);
    try {
      const pushedRepoRow = searchDb.getRepository(username, repoName);
      const searchMeta = pushedRepoRow ? searchDb.getSearchIndexMeta(pushedRepoRow.id) : null;
      assert(searchMeta?.repo_updated_at === pushedRepoRow?.updatedAt, "post-receive should refresh the pushed repository search index");
    } finally {
      searchDb.close();
    }
    assert(
      afterHttpPush.activities.some((activity) => activity.target === `${username}/${repoName}` && activity.action.includes("Git HTTP")),
      "HTTP push should record an activity"
    );
    assert(
      afterHttpPush.commitActivities.some(
        (activity) => activity.repoId === pushedRepo.id && activity.branch === "smoke-branch" && activity.message === "Add SQLite smoke file"
      ),
      "HTTP push should record the pushed commit activity"
    );
    const pushRecords = await api(repoApiPath(username, repoName, `/pushes?branch=smoke-branch&author=${encodeURIComponent(username)}&pageSize=1`), { token });
    assert(pushRecords.pagination?.total >= 1, "push records should support pagination");
    assert(pushRecords.branches.includes("smoke-branch"), "push records should return pushed branches");
    assert(
      pushRecords.commitActivities.some((activity) => activity.message === "Add SQLite smoke file"),
      "push records should support branch and author filtering"
    );
    assert(
      pushRecords.refActivities.some((activity) => activity.branch === "smoke-branch" && activity.changeType === "create"),
      "push records should include ref creation"
    );
    const allPushRecords = await api(repoApiPath(username, repoName, `/pushes?author=${encodeURIComponent(username)}&pageSize=20`), { token });
    assert(
      allPushRecords.refActivities.some((activity) => activity.branch === "smoke-extra" && activity.changeType === "force"),
      "push records should include force push ref changes"
    );
    assert(
      allPushRecords.refActivities.some((activity) => activity.branch === "smoke-delete" && activity.changeType === "delete"),
      "push records should include deleted branch ref changes"
    );
    assert(
      allPushRecords.refActivities.filter((activity) => activity.changeType === "create").length >= 3,
      "push records should include multi-branch push ref changes"
    );
    const collaboratorPushRecords = await api(repoApiPath(username, repoName, `/pushes?author=${encodeURIComponent(collaboratorUsername)}&pageSize=20`), {
      token,
    });
    assert(
      collaboratorPushRecords.refActivities.some((activity) => activity.branch === "collab-push" && activity.actor === collaboratorUsername),
      "write collaborator push should record ref activity"
    );

    const issueMetaBefore = await api(repoApiPath(username, repoName, "/issue-meta"), { token });
    assert(issueMetaBefore.labels.some((label) => label.name === "缺陷"), "issue meta should include default labels");
    assert(issueMetaBefore.templates.some((template) => template.title === "缺陷反馈"), "issue meta should include default templates");
    assert(issueMetaBefore.assignees.some((account) => account.username === collaboratorUsername), "issue meta should include collaborators as assignees");

    const createdLabel = await api(repoApiPath(username, repoName, "/labels"), {
      method: "POST",
      token,
      body: { name: "烟测", color: "#0f766e", description: "API smoke label" },
      expected: [201],
    });
    assert(createdLabel.label.name === "烟测", "issue label should be created");
    const updatedLabel = await api(repoApiPath(username, repoName, `/labels/${createdLabel.label.id}`), {
      method: "PATCH",
      token,
      body: { description: "Updated API smoke label" },
      expected: [200],
    });
    assert(updatedLabel.label.description.includes("Updated"), "issue label should update");

    const createdTemplate = await api(repoApiPath(username, repoName, "/templates"), {
      method: "POST",
      token,
      body: {
        title: "烟测模板",
        type: "缺陷",
        body: "## Smoke template body",
        labels: ["烟测"],
        assignees: [collaboratorUsername],
      },
      expected: [201],
    });
    assert(createdTemplate.template.labels.includes("烟测"), "issue template should be created with labels");
    const updatedTemplate = await api(repoApiPath(username, repoName, `/templates/${createdTemplate.template.id}`), {
      method: "PATCH",
      token,
      body: { body: "## Updated smoke template body" },
      expected: [200],
    });
    assert(updatedTemplate.template.body.includes("Updated"), "issue template should update");

    const branchTree = await api(repoApiPath(username, repoName, "/tree?branch=smoke-branch"), { token });
    assert(branchTree.branch === "smoke-branch", "tree endpoint should read selected branch");
    const smokeTreeItem = branchTree.items.find((item) => item.name === "sqlite-smoke.md");
    assert(smokeTreeItem, "tree endpoint should show selected branch files");
    assert(smokeTreeItem.size > 0, "tree endpoint should include file size");
    assert(smokeTreeItem.lastCommit?.message === "Add SQLite smoke file", "tree endpoint should include last commit info");
    const branchFile = await api(repoApiPath(username, repoName, "/file?branch=smoke-branch&path=sqlite-smoke.md"), { token });
    assert(branchFile.content.includes("SQLite smoke"), "file endpoint should read selected branch file");
    assert(branchFile.size > 0, "file endpoint should include file size");
    assert(branchFile.lastCommit?.message === "Add SQLite smoke file", "file endpoint should include last commit info");
    const branchCommits = await api(repoApiPath(username, repoName, "/commits?branch=smoke-branch"), { token });
    assert(branchCommits.branch === "smoke-branch", "commits endpoint should read selected branch");
    const branchCommit = branchCommits.commits.find((commit) => commit.message === "Add SQLite smoke file");
    assert(branchCommit, "commits endpoint should list selected branch commits");
    assert(branchCommit.fullHash, "commits endpoint should include full hashes");
    const commitDetail = await api(repoApiPath(username, repoName, `/commits/${branchCommit.hash}`), { token });
    assert(commitDetail.hash === branchCommit.fullHash, "commit detail should resolve short hashes");
    assert(commitDetail.files.some((file) => file.path === "sqlite-smoke.md"), "commit detail should list changed files");
    assert(commitDetail.diff.includes("sqlite-smoke.md"), "commit detail should include patch diff");

    const issue = await api(repoApiPath(username, repoName, "/issues"), {
      method: "POST",
      token,
      body: {
        title: "SQLite smoke issue",
        type: "smoke",
        templateId: createdTemplate.template.id,
        labels: ["sqlite", "烟测"],
        assignees: [collaboratorUsername],
        body: `Created by API smoke test. @${collaboratorUsername} 请看一下。`,
      },
      expected: [201],
    });
    assert(issue.number === 1 && issue.comments.length === 1, "issue should be created with a first comment");
    assert(issue.labels.includes("烟测") && issue.assignees.includes(collaboratorUsername), "issue should store selected labels and assignees");
    const issueMentionNotification = await findUnreadNotification(collaboratorSessionToken, "issue.mention", issue.id);
    assert(issueMentionNotification?.url?.endsWith(`/issues/${issue.number}`), "issue @ mention should notify the mentioned collaborator");
    const collaboratorIssueDetail = await api(repoApiPath(username, repoName, `/issues/${issue.number}`), { token: collaboratorSessionToken });
    assert(collaboratorIssueDetail.subscription?.subscribed === true, "assignee should start subscribed to the issue");
    const unsubscribedIssue = await api(repoApiPath(username, repoName, `/issues/${issue.number}/subscription`), {
      method: "DELETE",
      token: collaboratorSessionToken,
      body: {},
      expected: [200],
    });
    assert(unsubscribedIssue.issue.subscription?.subscribed === false, "issue subscription endpoint should unsubscribe");
    const resubscribedIssue = await api(repoApiPath(username, repoName, `/issues/${issue.number}/subscription`), {
      method: "PUT",
      token: collaboratorSessionToken,
      body: {},
      expected: [200],
    });
    assert(resubscribedIssue.issue.subscription?.subscribed === true, "issue subscription endpoint should subscribe again");
    const collaboratorSubscriptions = await api("/api/user/subscriptions?type=issue&pageSize=50", { token: collaboratorSessionToken });
    assert(
      collaboratorSubscriptions.subscriptions.some((item) => item.type === "issue" && item.subjectId === issue.id),
      "user subscription list should include issue subscriptions"
    );
    const batchUnsubscribedIssue = await api("/api/user/subscriptions?type=issue&pageSize=50", {
      method: "DELETE",
      token: collaboratorSessionToken,
      body: { items: [{ type: "issue", subjectId: issue.id }] },
      expected: [200],
    });
    assert(
      !batchUnsubscribedIssue.subscriptions.some((item) => item.type === "issue" && item.subjectId === issue.id),
      "user subscription batch delete should remove the selected issue subscription"
    );
    const restoredIssueSubscription = await api(repoApiPath(username, repoName, `/issues/${issue.number}/subscription`), {
      method: "PUT",
      token: collaboratorSessionToken,
      body: {},
      expected: [200],
    });
    assert(restoredIssueSubscription.issue.subscription?.subscribed === true, "issue subscription should restore after batch delete");
    const collaboratorNotificationPreferences = await api("/api/user/notification-preferences", { token: collaboratorSessionToken });
    const issueCommentPreference = collaboratorNotificationPreferences.preferences.find((item) => item.key === "issue_comments");
    assert(issueCommentPreference?.enabled === true, "notification preferences should default to enabled");
    const mutedIssueComments = await api("/api/user/notification-preferences", {
      method: "PATCH",
      token: collaboratorSessionToken,
      body: { preferences: { issue_comments: false } },
      expected: [200],
    });
    assert(
      mutedIssueComments.preferences.find((item) => item.key === "issue_comments")?.enabled === false,
      "notification preferences should save disabled categories"
    );
    await api(repoApiPath(username, repoName, `/issues/${issue.number}/comments`), {
      method: "POST",
      token,
      body: { body: "SQLite suppressed issue comment." },
      expected: [201],
    });
    const suppressedIssueCommentNotification = await findUnreadNotification(collaboratorSessionToken, "issue.comment", issue.id);
    assert(!suppressedIssueCommentNotification, "disabled issue comment preference should suppress issue comment notifications");
    await api("/api/user/notification-preferences", {
      method: "PATCH",
      token: collaboratorSessionToken,
      body: { preferences: { issue_comments: true } },
      expected: [200],
    });
    const mutedRepository = await api("/api/user/repository-notification-mutes", {
      method: "POST",
      token: collaboratorSessionToken,
      body: { repoId: createdRepo.id },
      expected: [200],
    });
    assert(
      mutedRepository.mutedRepositories.some((item) => item.repoId === createdRepo.id),
      "repository notification mute should list muted repositories"
    );
    await api(repoApiPath(username, repoName, `/issues/${issue.number}/comments`), {
      method: "POST",
      token,
      body: { body: "SQLite muted repository issue comment." },
      expected: [201],
    });
    const mutedRepositoryIssueCommentNotification = await findUnreadNotification(collaboratorSessionToken, "issue.comment", issue.id);
    assert(!mutedRepositoryIssueCommentNotification, "muted repository should suppress issue comment notifications");
    const unmutedRepository = await api("/api/user/repository-notification-mutes", {
      method: "DELETE",
      token: collaboratorSessionToken,
      body: { repoId: createdRepo.id },
      expected: [200],
    });
    assert(
      !unmutedRepository.mutedRepositories.some((item) => item.repoId === createdRepo.id),
      "repository notification mute should be removable"
    );

    const issueDetail = await api(repoApiPath(username, repoName, `/issues/${issue.number}`), { token });
    assert(issueDetail.title === issue.title, "issue detail should be readable");

    const editedIssue = await api(repoApiPath(username, repoName, `/issues/${issue.number}`), {
      method: "PATCH",
      token,
      body: {
        title: "SQLite smoke issue edited",
        body: "Edited by API smoke test.",
        labels: ["sqlite", "烟测", "体验"],
        assignees: [username],
        type: "缺陷",
      },
      expected: [200],
    });
    assert(editedIssue.title.endsWith("edited"), "issue title should edit");
    assert(editedIssue.comments[0].body.includes("Edited"), "issue body should edit");
    assert(editedIssue.assignees.includes(username), "issue assignees should edit");

    const temporaryIssue = await api(repoApiPath(username, repoName, "/issues"), {
      method: "POST",
      token,
      body: {
        title: "Temporary deleted issue",
        labels: ["烟测"],
        body: "This issue will be deleted by smoke test.",
      },
      expected: [201],
    });
    const deletedIssue = await api(repoApiPath(username, repoName, `/issues/${temporaryIssue.number}`), {
      method: "DELETE",
      token,
      expected: [200],
    });
    assert(deletedIssue.deletedIssue === temporaryIssue.number, "issue should be deleted");
    await api(repoApiPath(username, repoName, `/issues/${temporaryIssue.number}`), { token, expected: [404] });

    const commentedIssue = await api(repoApiPath(username, repoName, `/issues/${issue.number}/comments`), {
      method: "POST",
      token,
      body: { body: "SQLite direct issue comment." },
      expected: [201],
    });
    assert(commentedIssue.comments.length >= 4, "issue comment should be appended");
    const issueComment = commentedIssue.comments.find((item) => item.body === "SQLite direct issue comment." && item.author === username);
    assert(issueComment?.id, "created issue comment should be returned");
    const editedIssueComment = await api(repoApiPath(username, repoName, `/issues/${issue.number}/comments/${issueComment.id}`), {
      method: "PATCH",
      token,
      body: { body: "SQLite edited issue comment." },
      expected: [200],
    });
    const editedIssueCommentRow = editedIssueComment.comments.find((item) => item.id === issueComment.id);
    assert(editedIssueCommentRow?.body === "SQLite edited issue comment.", "issue comments should be editable by their author");
    assert(editedIssueCommentRow?.updatedAt, "edited issue comments should expose updatedAt");
    const deletedIssueComment = await api(repoApiPath(username, repoName, `/issues/${issue.number}/comments/${issueComment.id}`), {
      method: "DELETE",
      token,
      body: {},
      expected: [200],
    });
    const deletedIssueCommentRow = deletedIssueComment.comments.find((item) => item.id === issueComment.id);
    assert(deletedIssueCommentRow?.deletedAt && deletedIssueCommentRow.body === "", "issue comments should soft delete");
    await api(repoApiPath(username, repoName, `/issues/${issue.number}/comments/${issueComment.id}`), {
      method: "PATCH",
      token,
      body: { body: "should stay deleted" },
      expected: [403],
    });
    const issueCommentNotification = await findUnreadNotification(collaboratorSessionToken, "issue.comment", issue.id);
    assert(issueCommentNotification?.title?.includes("评论了 Issue"), "issue comments should notify subscribers");

    const closedIssue = await api(repoApiPath(username, repoName, `/issues/${issue.number}`), {
      method: "PATCH",
      token,
      body: { status: "closed" },
      expected: [200],
    });
    assert(closedIssue.status === "closed", "issue should close");
    const issueClosedNotification = await findUnreadNotification(collaboratorSessionToken, "issue.closed", issue.id);
    assert(issueClosedNotification?.title?.includes("关闭了 Issue"), "issue close should notify subscribers");

    const reopenedIssue = await api(repoApiPath(username, repoName, `/issues/${issue.number}`), {
      method: "PATCH",
      token,
      body: { status: "open" },
      expected: [200],
    });
    assert(reopenedIssue.status === "open", "issue should reopen");
    const issueReopenedNotification = await findUnreadNotification(collaboratorSessionToken, "issue.open", issue.id);
    assert(issueReopenedNotification?.title?.includes("重开了 Issue"), "issue reopen should notify subscribers");

    const repoIssues = await api(repoApiPath(username, repoName, "/issues?status=all&label=sqlite&pageSize=1"), { token });
    assert(repoIssues.pagination?.total >= 1, "repository issue list should support pagination");
    assert(repoIssues.issues.some((item) => item.id === issue.id), "repository issue list should support label filtering");

    const globalIssues = await api(`/api/issues?status=all&author=${encodeURIComponent(username)}&label=sqlite&pageSize=1`, { token });
    assert(globalIssues.pagination?.total >= 1, "global issue list should support pagination");
    assert(globalIssues.issues.some((item) => item.id === issue.id), "global issue list should support author and label filtering");
    const globalRepoIssues = await api(
      `/api/issues?status=all&repoId=${encodeURIComponent(createdRepo.id)}&assignee=${encodeURIComponent(username)}&pageSize=1`,
      { token }
    );
    assert(globalRepoIssues.pagination?.total >= 1, "global issue list should support repository and assignee filtering");
    assert(globalRepoIssues.issues.some((item) => item.id === issue.id), "global issue list should only return matching repository issues");

    const bulkIssueUpdate = await api(repoApiPath(username, repoName, "/issues/bulk"), {
      method: "PATCH",
      token,
      body: { issueNumbers: [issue.number], labels: ["批量"], assignees: [collaboratorUsername] },
      expected: [200],
    });
    const bulkUpdatedIssue = bulkIssueUpdate.issues.find((item) => item.id === issue.id);
    assert(bulkIssueUpdate.updated === 1, "issue bulk update should report changed issue count");
    assert(bulkUpdatedIssue?.labels.includes("批量"), "issue bulk update should replace labels");
    assert(bulkUpdatedIssue?.assignees.includes(collaboratorUsername), "issue bulk update should replace assignees");
    await api(repoApiPath(username, repoName, "/issues/bulk"), {
      method: "PATCH",
      token: collaboratorReadToken,
      body: { issueNumbers: [issue.number], labels: ["只读不可改"], assignees: [] },
      expected: [401],
    });

    const pullListBefore = await api(repoApiPath(username, repoName, "/pulls"), { token });
    assert(Array.isArray(pullListBefore.branches), "pull list should return branches");

    const ownerParticipatingOnly = await api("/api/user/notification-preferences", {
      method: "PATCH",
      token,
      body: { participatingOnly: true },
      expected: [200],
    });
    assert(ownerParticipatingOnly.participatingOnly?.enabled === true, "participating-only preference should save enabled state");
    const pullRequest = await api(repoApiPath(username, repoName, "/pulls"), {
      method: "POST",
      token: collaboratorSessionToken,
      body: {
        title: "SQLite smoke pull request",
        body: "Created by API smoke test.",
        baseBranch: "main",
        headBranch: "smoke-branch",
        issueNumber: issue.number,
      },
      expected: [201],
    });
    assert(pullRequest.number === 1, "pull request should be created");
    assert(pullRequest.linkedIssues.some((item) => item.number === issue.number), "pull request should link to an issue");
    const pullOpenedNotification = await findUnreadNotification(token, "pull.opened", pullRequest.id);
    assert(!pullOpenedNotification, "participating-only preference should suppress owner-only pull request notifications");
    const ownerAllThreads = await api("/api/user/notification-preferences", {
      method: "PATCH",
      token,
      body: { participatingOnly: false },
      expected: [200],
    });
    assert(ownerAllThreads.participatingOnly?.enabled === false, "participating-only preference should save disabled state");
    const ownerPullDetail = await api(repoApiPath(username, repoName, `/pulls/${pullRequest.number}`), { token });
    assert(ownerPullDetail.subscription?.subscribed === true, "repository owner should start subscribed to the pull request");
    const unsubscribedPull = await api(repoApiPath(username, repoName, `/pulls/${pullRequest.number}/subscription`), {
      method: "DELETE",
      token,
      body: {},
      expected: [200],
    });
    assert(unsubscribedPull.pullRequest.subscription?.subscribed === false, "pull request subscription endpoint should unsubscribe");
    const resubscribedPull = await api(repoApiPath(username, repoName, `/pulls/${pullRequest.number}/subscription`), {
      method: "PUT",
      token,
      body: {},
      expected: [200],
    });
    assert(resubscribedPull.pullRequest.subscription?.subscribed === true, "pull request subscription endpoint should subscribe again");

    const repoPulls = await api(repoApiPath(username, repoName, `/pulls?status=all&author=${encodeURIComponent(collaboratorUsername)}&pageSize=1`), { token });
    assert(repoPulls.pagination?.total >= 1, "repository pull request list should support pagination");
    assert(repoPulls.pullRequests.some((item) => item.id === pullRequest.id), "repository pull request list should support author filtering");

    const pullDetail = await api(repoApiPath(username, repoName, `/pulls/${pullRequest.number}`), { token });
    assert(["clean", "conflict", "merged"].includes(pullDetail.mergeState), "pull request should expose merge state");
    assert(Array.isArray(pullDetail.compare?.commits), "pull request detail should include compare data");
    assert(pullDetail.compare?.diff?.includes("sqlite-smoke.md"), "pull request detail should include diff data");
    assert(Array.isArray(pullDetail.conflicts) || pullDetail.conflicts === null || typeof pullDetail.conflicts === "object", "pull request detail should expose conflict details when needed");

    const commentedPull = await api(repoApiPath(username, repoName, `/pulls/${pullRequest.number}/comments`), {
      method: "POST",
      token,
      body: { body: "SQLite direct pull request comment." },
      expected: [201],
    });
    assert(commentedPull.comments.length === 1, "pull request comment should be appended");
    const pullComment = commentedPull.comments[0];
    const editedPullComment = await api(repoApiPath(username, repoName, `/pulls/${pullRequest.number}/comments/${pullComment.id}`), {
      method: "PATCH",
      token,
      body: { body: "SQLite edited pull request comment." },
      expected: [200],
    });
    const editedPullCommentRow = editedPullComment.comments.find((item) => item.id === pullComment.id);
    assert(editedPullCommentRow?.body === "SQLite edited pull request comment.", "pull request comments should be editable by their author");
    const deletedPullComment = await api(repoApiPath(username, repoName, `/pulls/${pullRequest.number}/comments/${pullComment.id}`), {
      method: "DELETE",
      token,
      body: {},
      expected: [200],
    });
    const deletedPullCommentRow = deletedPullComment.comments.find((item) => item.id === pullComment.id);
    assert(deletedPullCommentRow?.deletedAt && deletedPullCommentRow.body === "", "pull request comments should soft delete");
    const pullCommentNotification = await findUnreadNotification(collaboratorSessionToken, "pull.comment", pullRequest.id);
    assert(pullCommentNotification?.title?.includes("评论了合并请求"), "pull request comments should notify subscribers");

    const linkedPull = await api(repoApiPath(username, repoName, `/pulls/${pullRequest.number}/issues`), {
      method: "POST",
      token,
      body: { issueNumber: issue.number },
      expected: [201],
    });
    assert(linkedPull.linkedIssues.length === 1, "pull request issue links should be idempotent");

    await api("/api/user/notification-preferences", {
      method: "PATCH",
      token: collaboratorSessionToken,
      body: { preferences: { pull_reviews: false } },
      expected: [200],
    });
    await api(repoApiPath(username, repoName, `/pulls/${pullRequest.number}/reviews`), {
      method: "POST",
      token,
      body: { state: "commented", body: "Suppressed smoke review." },
      expected: [201],
    });
    const suppressedPullReviewNotification = await findUnreadNotification(collaboratorSessionToken, "pull.review", pullRequest.id);
    assert(!suppressedPullReviewNotification, "disabled pull review preference should suppress review notifications");
    await api("/api/user/notification-preferences", {
      method: "PATCH",
      token: collaboratorSessionToken,
      body: { preferences: { pull_reviews: true } },
      expected: [200],
    });

    const reviewedPull = await api(repoApiPath(username, repoName, `/pulls/${pullRequest.number}/reviews`), {
      method: "POST",
      token,
      body: { state: "approved", body: "Smoke review approved." },
      expected: [201],
    });
    assert(reviewedPull.reviewSummary?.approved >= 1, "pull request review should record approval");
    const pullReviewNotification = await findUnreadNotification(collaboratorSessionToken, "pull.review", pullRequest.id);
    assert(pullReviewNotification?.title?.includes("批准了合并请求"), "pull request reviews should notify subscribers");
    const reviewedPulls = await api(repoApiPath(username, repoName, `/pulls?status=all&author=${encodeURIComponent(collaboratorUsername)}&pageSize=10`), {
      token,
    });
    const reviewedPullListItem = reviewedPulls.pullRequests.find((item) => item.id === pullRequest.id);
    assert(reviewedPullListItem?.reviewSummary?.approved >= 1, "pull request list should include review summary");
    const globalReviewedPulls = await api(
      `/api/pulls?status=all&author=${encodeURIComponent(collaboratorUsername)}&branch=main&review=approved&pageSize=1`,
      { token }
    );
    assert(globalReviewedPulls.pagination?.pageSize === 1, "global pull request directory should support pagination");
    assert(globalReviewedPulls.counts?.open >= 1, "global pull request directory should return status counts");
    assert(globalReviewedPulls.branches.includes("main"), "global pull request directory should return branch facets");
    assert(
      globalReviewedPulls.pullRequests.some((item) => item.id === pullRequest.id && item.reviewSummary?.approved >= 1),
      "global pull request directory should filter by author, branch and review state"
    );

    const lineCommentedPull = await api(repoApiPath(username, repoName, `/pulls/${pullRequest.number}/line-comments`), {
      method: "POST",
      token,
      body: { filePath: "sqlite-smoke.md", side: "right", newLine: 1, body: "Line-level smoke comment." },
      expected: [201],
    });
    assert(lineCommentedPull.lineComments.length === 1, "pull request should record line comments");
    assert(
      lineCommentedPull.lineComments.some((item) => item.filePath === "sqlite-smoke.md" && item.side === "right" && item.newLine === 1),
      "pull request line comments should preserve diff location"
    );
    const lineComment = lineCommentedPull.lineComments[0];
    const editedLineComment = await api(repoApiPath(username, repoName, `/pulls/${pullRequest.number}/line-comments/${lineComment.id}`), {
      method: "PATCH",
      token,
      body: { body: "Edited line-level smoke comment." },
      expected: [200],
    });
    const editedLineCommentRow = editedLineComment.lineComments.find((item) => item.id === lineComment.id);
    assert(editedLineCommentRow?.body === "Edited line-level smoke comment.", "pull request line comments should be editable");
    const deletedLineComment = await api(repoApiPath(username, repoName, `/pulls/${pullRequest.number}/line-comments/${lineComment.id}`), {
      method: "DELETE",
      token,
      body: {},
      expected: [200],
    });
    const deletedLineCommentRow = deletedLineComment.lineComments.find((item) => item.id === lineComment.id);
    assert(deletedLineCommentRow?.deletedAt && deletedLineCommentRow.body === "", "pull request line comments should soft delete");
    const pullLineCommentNotification = await findUnreadNotification(collaboratorSessionToken, "pull.line_comment", pullRequest.id);
    assert(pullLineCommentNotification?.title?.includes("行评论"), "pull request line comments should notify subscribers");

    const mergedPull = await api(repoApiPath(username, repoName, `/pulls/${pullRequest.number}`), {
      method: "PATCH",
      token,
      body: { action: "merge" },
      expected: [200],
    });
    assert(mergedPull.status === "merged", "pull request should merge");
    assert(mergedPull.mergeState === "merged", "pull request merge state should be merged");
    assert(mergedPull.mergeCommit, "pull request merge should record the real merge commit");
    assert((mergedPull.mergeStrategy || "merge") === "merge", "default pull request merge strategy should be merge");
    const pullMergedNotification = await findUnreadNotification(collaboratorSessionToken, "pull.merged", pullRequest.id);
    assert(pullMergedNotification?.title?.includes("合并了合并请求"), "pull request merge should notify subscribers");

    const squashTempDir = fs.mkdtempSync(path.join(os.tmpdir(), "zhua-api-smoke-squash-"));
    try {
      const pushRemote = authenticatedHttpUrl(createdRepo.httpCloneUrl, username, gitToken);
      runGit(["clone", "--quiet", createdRepo.clonePath, squashTempDir]);
      runGit(["config", "user.name", "SQLite Smoke"], { cwd: squashTempDir });
      runGit(["config", "user.email", "sqlite-smoke@zhua.local"], { cwd: squashTempDir });
      runGit(["remote", "set-url", "origin", pushRemote], { cwd: squashTempDir });
      runGit(["fetch", "origin"], { cwd: squashTempDir });
      runGit(["checkout", "-B", "main", "origin/main"], { cwd: squashTempDir });
      runGit(["checkout", "-b", "squash-branch"], { cwd: squashTempDir });
      fs.writeFileSync(path.join(squashTempDir, "squash-smoke.md"), `# Squash smoke\n\n${new Date().toISOString()}\n`, "utf8");
      runGit(["add", "squash-smoke.md"], { cwd: squashTempDir });
      runGit(["commit", "-m", "Add squash smoke file"], { cwd: squashTempDir });
      runGit(["push", "origin", "squash-branch"], { cwd: squashTempDir });
    } finally {
      fs.rmSync(squashTempDir, { recursive: true, force: true });
    }
    const squashPull = await api(repoApiPath(username, repoName, "/pulls"), {
      method: "POST",
      token: collaboratorSessionToken,
      body: {
        title: "SQLite squash pull request",
        body: "Created to verify squash merge strategy.",
        baseBranch: "main",
        headBranch: "squash-branch",
      },
      expected: [201],
    });
    const squashMergedPull = await api(repoApiPath(username, repoName, `/pulls/${squashPull.number}`), {
      method: "PATCH",
      token,
      body: { action: "merge", strategy: "squash" },
      expected: [200],
    });
    assert(squashMergedPull.status === "merged", "squash pull request should merge");
    assert(squashMergedPull.mergeStrategy === "squash", "squash pull request should store merge strategy");
    assert(squashMergedPull.mergeStrategyLabel, "squash pull request should expose merge strategy label");

    const mergedPulls = await api(repoApiPath(username, repoName, "/pulls?status=merged&pageSize=10"), { token });
    assert(mergedPulls.pullRequests.some((item) => item.id === pullRequest.id), "repository pull request list should support status filtering");

    const searchAll = await api(`/api/search?q=${encodeURIComponent("SQLite")}&pageSize=2`, { token });
    assert(searchAll.pagination?.total >= 3, "global search should return indexed results");
    assert(searchAll.counts.repository >= 1, "global search should count repository results");
    assert(searchAll.counts.issue >= 1, "global search should count issue results");
    assert(searchAll.counts.pull >= 1, "global search should count pull request results");
    assert(searchAll.pagination.pageSize === 2, "global search should support pagination size");

    const searchPageTwo = await api(`/api/search?q=${encodeURIComponent("SQLite")}&page=2&pageSize=1`, { token });
    assert(searchPageTwo.pagination?.page === 2, "global search should support pagination pages");

    const codeSearch = await api(`/api/search?q=${encodeURIComponent("SQLite smoke")}&type=code&pageSize=10`, { token });
    assert(
      codeSearch.results.some((item) => item.type === "code" && item.path === "sqlite-smoke.md"),
      "code search should find pushed file content"
    );
    const chineseCodeSearch = await api(`/api/search?q=${encodeURIComponent("搜索烟测")}&type=code&pageSize=10`, { token });
    assert(
      chineseCodeSearch.results.some((item) => item.type === "code" && item.path === "sqlite-smoke.md"),
      "code search should find pushed Chinese file content"
    );

    const issueSearch = await api(`/api/search?q=${encodeURIComponent("edited")}&type=issue&pageSize=10`, { token });
    assert(issueSearch.results.some((item) => item.type === "issue" && item.title.includes("edited")), "issue search should filter issue results");

    const pullSearch = await api(`/api/search?q=${encodeURIComponent("pull request")}&type=pull&pageSize=10`, { token });
    assert(pullSearch.results.some((item) => item.type === "pull" && item.title.includes("pull request")), "PR search should filter pull request results");

    const fullActivityFeed = await api(`/api/activity-feed?repoId=${encodeURIComponent(createdRepo.id)}&pageSize=100`, { token });
    const activityTypes = new Set(fullActivityFeed.activities.map((activity) => activity.eventType));
    assert(activityTypes.has("git.create") || activityTypes.has("git.update"), "activity feed should include Git push events");
    assert(activityTypes.has("issue.opened") && activityTypes.has("issue.comment"), "activity feed should include Issue events");
    assert(activityTypes.has("pull.opened") && activityTypes.has("pull.merged"), "activity feed should include Pull Request events");
    const issueActivityFeed = await api(`/api/activity-feed?repoId=${encodeURIComponent(createdRepo.id)}&type=issue.opened&pageSize=10`, { token });
    assert(issueActivityFeed.activities.every((activity) => activity.eventType === "issue.opened"), "activity feed should filter by event type");

    const settings = await api(repoApiPath(username, repoName, "/settings"), { token });
    assert(settings.canWrite === true, "owner should be able to read repository settings");
    assert(settings.canAdmin === true, "owner should be repository admin");
    assert(settings.collaborators.some((item) => item.username === collaboratorUsername && item.permission === "write"), "settings should include collaborators");
    await api(repoApiPath(username, repoName, "/settings"), { token: collaboratorSessionToken, expected: [403] });
    const repoAudit = await api(repoApiPath(username, repoName, "/audit?pageSize=100"), { token });
    assert(repoAudit.auditLogs.some((item) => item.action === "repository.created"), "repository audit should include creation");
    assert(repoAudit.auditLogs.some((item) => item.action === "collaborator.upserted"), "repository audit should include collaborator changes");
    assert(repoAudit.auditLogs.some((item) => item.action === "git.ref_updated"), "repository audit should include post-receive ref changes");
    await api(repoApiPath(username, repoName, "/audit"), { token: collaboratorSessionToken, expected: [403] });

    const deleted = await api(repoApiPath(username, repoName), {
      method: "DELETE",
      token,
      body: { confirmName: repoName },
      expected: [200],
    });
    deletedRepo = true;
    assert(deleted.removedIssues === 1, "repository deletion should report removed issues");
    assert(deleted.removedPullRequests === 2, "repository deletion should report removed pull requests");
    assertRepositoryDeleted(username, repoName);

    await api(repoApiPath(username, repoName, "/settings"), { token, expected: [404] });

    console.log(
      JSON.stringify(
        {
          ok: true,
          baseUrl,
          repository: `${username}/${repoName}`,
          issue: issue.number,
          pullRequest: pullRequest.number,
          cascadeDelete: deleted,
        },
        null,
        2
      )
    );
  } finally {
    if (forkedRepo) {
      await api(repoApiPath(forkedRepo.owner, forkedRepo.name), {
        method: "DELETE",
        token,
        body: { confirmName: forkedRepo.name },
        expected: [200, 404],
      }).catch(() => {});
    }
    if (createdRepo && !deletedRepo) {
      await api(repoApiPath(username, repoName), {
        method: "DELETE",
        token,
        body: { confirmName: repoName },
        expected: [200, 404],
      }).catch(() => {});
    }
    if (smokeAssetSlug) {
      await api(`/api/marketplace/${encodeURIComponent(smokeAssetSlug)}`, {
        method: "DELETE",
        token,
        expected: [200, 404],
      }).catch(() => {});
    }
    if (ownerOnlyAssetSlug) {
      await api(`/api/marketplace/${encodeURIComponent(ownerOnlyAssetSlug)}`, {
        method: "DELETE",
        token,
        expected: [200, 404],
      }).catch(() => {});
    }
    if (groupMemberAssetSlug) {
      await api(`/api/marketplace/${encodeURIComponent(groupMemberAssetSlug)}`, {
        method: "DELETE",
        token,
        expected: [200, 404],
      }).catch(() => {});
    }
    if (smokeAssetGroupSlug) {
      await api(`/api/groups/${encodeURIComponent(smokeAssetGroupSlug)}`, {
        method: "DELETE",
        token,
        expected: [200, 404],
      }).catch(() => {});
    }
    if (gitTokenRecord) {
      await api(`/api/user/tokens/${encodeURIComponent(gitTokenRecord.id)}`, {
        method: "DELETE",
        token,
        expected: [200, 404],
      }).catch(() => {});
    }
    if (restrictedGitTokenRecord) {
      await api(`/api/user/tokens/${encodeURIComponent(restrictedGitTokenRecord.id)}`, {
        method: "DELETE",
        token,
        expected: [200, 404],
      }).catch(() => {});
    }
    if (collaboratorReadTokenRecord && collaboratorSessionToken) {
      await api(`/api/user/tokens/${encodeURIComponent(collaboratorReadTokenRecord.id)}`, {
        method: "DELETE",
        token: collaboratorSessionToken,
        expected: [200, 404],
      }).catch(() => {});
    }
    if (collaboratorWriteTokenRecord && collaboratorSessionToken) {
      await api(`/api/user/tokens/${encodeURIComponent(collaboratorWriteTokenRecord.id)}`, {
        method: "DELETE",
        token: collaboratorSessionToken,
        expected: [200, 404],
      }).catch(() => {});
    }
    if (createdRepo) {
      deleteRepoNotifications(username, repoName);
    }
    deleteOrganization(orgSlug);
    if (webhookReceiver) {
      await webhookReceiver.close().catch(() => {});
    }
    if (collaboratorSessionToken) {
      await api("/api/auth/logout", { method: "POST", token: collaboratorSessionToken, body: {}, expected: [200, 401] }).catch(() => {});
      const db = openDatabase(DEFAULT_DB_PATH);
      try {
        db.deleteUser(collaboratorUsername);
      } finally {
        db.close();
      }
    }
    if (outsiderSessionToken) {
      await api("/api/auth/logout", { method: "POST", token: outsiderSessionToken, body: {}, expected: [200, 401] }).catch(() => {});
      const db = openDatabase(DEFAULT_DB_PATH);
      try {
        db.deleteUser(outsiderUsername);
      } finally {
        db.close();
      }
    }
    if (notificationIds.length) {
      const db = openDatabase(DEFAULT_DB_PATH);
      try {
        for (const notification of notificationIds) {
          db.db.prepare("DELETE FROM notifications WHERE id = ? AND recipient = ?").run(notification.id, notification.recipient);
        }
      } finally {
        db.close();
      }
    }
    restoreNotificationSettings(username, originalOwnerPreferenceRows, originalOwnerMuteRows);
    await api("/api/auth/logout", { method: "POST", token, body: {}, expected: [200, 401] }).catch(() => {});
  }
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exit(1);
});
