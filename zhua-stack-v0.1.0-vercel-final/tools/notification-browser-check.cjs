const { chromium } = require("playwright-core");
const { openDatabase, DEFAULT_DB_PATH } = require("../db");

const baseUrl = process.env.BASE_URL || "http://localhost:5177";
const username = process.env.SMOKE_USER || "caesarwang54";
const password = process.env.SMOKE_PASSWORD || process.env.ZHUA_DEFAULT_PASSWORD || "zhua123456";
const executablePath = process.env.PW_EXE || undefined;
const testCaptchaHeaders = { "X-Zhua-Test-Captcha": "1" };

let token = "";
let notificationId = "";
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
  const title = `通知中心浏览器检查 ${Date.now()}`;
  const login = await loginWithCaptcha();
  token = login.token;

  const created = await api("/api/notifications", {
    method: "POST",
    token,
    body: {
      type: "system.browser-check",
      title,
      body: "这条通知用于浏览器检查，结束后会删除。",
      url: "/notifications",
      dedupeKey: `browser-check-${Date.now()}`,
    },
  });
  notificationId = created.notification.id;

  const browser = await chromium.launch({ executablePath });
  const page = await browser.newPage({ viewport: { width: 1366, height: 860 } });
  try {
    await attachSessionCookie(page, token);
    await page.goto(`${baseUrl}/notifications`, { waitUntil: "networkidle" });
    await page.waitForSelector(".notification-row.unread");
    const text = await page.locator("body").innerText();
    if (!text.includes(title)) throw new Error("notification title was not rendered");
    if (!text.includes("未读通知")) throw new Error("unread count panel was not rendered");
    await page.waitForSelector("form[data-bulk-notifications]");
    await page.screenshot({ path: "browser-notifications.png", fullPage: true });
    await page.locator(`[data-notification-action="read"][data-notification-id="${notificationId}"]`).click();
    await page.waitForFunction((id) => {
      const button = document.querySelector(`[data-notification-action="read"][data-notification-id="${id}"]`);
      return !button && document.body.innerText.includes("已读");
    }, notificationId);
    await page.locator(`input[name="notificationId"][value="${notificationId}"]`).check();
    await page.locator('form[data-bulk-notifications] button[value="archive"]').click();
    await page.waitForFunction((id) => !document.querySelector(`input[name="notificationId"][value="${id}"]`), notificationId);
    const archived = await api("/api/notifications?box=archived&type=system.browser-check&pageSize=10", { token });
    if (!archived.notifications.some((item) => item.id === notificationId && item.archivedAt)) {
      throw new Error("bulk archive did not move notification to archive box");
    }
  } finally {
    await browser.close();
  }

  console.log(JSON.stringify({ ok: true, notificationId, title }, null, 2));
}

main()
  .catch((error) => {
    console.error(error.stack || error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (notificationId) {
      const db = openDatabase(DEFAULT_DB_PATH);
      try {
        db.db.prepare("DELETE FROM notifications WHERE id = ?").run(notificationId);
      } finally {
        db.close();
      }
    }
    if (token) {
      await fetch(`${baseUrl}/api/auth/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: "{}",
      }).catch(() => {});
    }
  });
