const { chromium } = require("playwright-core");
const { openDatabase } = require("../db");

const baseUrl = process.env.BASE_URL || "http://localhost:5177";
const executablePath = process.env.PW_EXE || undefined;
const orgSlug = `invite-browser-${Date.now()}`;
const testCaptchaHeaders = { "X-Zhua-Test-Captcha": "1" };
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

async function api(pathname, token, options = {}) {
  const method = options.method || "GET";
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
  if (["POST", "PUT", "PATCH", "DELETE"].includes(method.toUpperCase())) {
    headers["X-CSRF-Token"] = await ensureCsrfToken();
    headers.Cookie = headers.Cookie ? `${headers.Cookie}; ${csrfCookie}` : csrfCookie;
  }
  const response = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  rememberCsrfCookie(response);
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(`${options.method || "GET"} ${pathname} returned ${response.status}: ${payload.error || "request failed"}`);
  }
  return payload;
}

function solveCaptcha(captcha) {
  const match = String(captcha?.question || "").match(/(\d+)\s*\+\s*(\d+)/);
  if (!match) throw new Error(`Unsupported captcha question: ${captcha?.question || ""}`);
  return String(Number(match[1]) + Number(match[2]));
}

async function loginWithCaptcha(username, password) {
  const captchaPayload = await api("/api/captcha?kind=login", "", { headers: testCaptchaHeaders });
  return api("/api/auth/login", "", {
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

async function acceptLegalIfNeeded(token) {
  const status = await api("/api/legal/consents", token);
  if (status.legalConsent?.hasAcceptedCurrent) return;
  const required = status.legalConsent?.required || [];
  const terms = required.find((item) => item.type === "terms");
  const privacy = required.find((item) => item.type === "privacy");
  await api("/api/legal/consents", token, {
    method: "POST",
    body: {
      termsVersion: terms?.version || "2026.06-local",
      privacyVersion: privacy?.version || "2026.06-local",
      agreeLegal: true,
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

function cleanup() {
  const db = openDatabase();
  try {
    const org = db.getOrganizationBySlug(orgSlug);
    if (org) {
      db.db.prepare("DELETE FROM notifications WHERE subject_type = 'organization_invitation' AND metadata_json LIKE ?").run(`%${orgSlug}%`);
      db.db.prepare("DELETE FROM organizations WHERE id = ?").run(org.id);
    }
  } finally {
    db.close();
  }
}

(async () => {
  let browser;
  try {
    const ownerLogin = await loginWithCaptcha("caesarwang54", "zhua123456");
    const memberLogin = await loginWithCaptcha("linhai", "zhua123456");
    await acceptLegalIfNeeded(memberLogin.token);

    await api("/api/orgs", ownerLogin.token, {
      method: "POST",
      body: { slug: orgSlug, name: "组织邀请浏览器检查", description: "临时组织邀请检查" },
    });
    const invited = await api(`/api/orgs/${encodeURIComponent(orgSlug)}/invitations`, ownerLogin.token, {
      method: "POST",
      body: { username: "linhai", role: "member" },
    });
    if (invited.invitation?.status !== "pending") {
      throw new Error("organization invitation should be pending");
    }

    browser = await chromium.launch({ executablePath });
    const page = await browser.newPage({ viewport: { width: 1360, height: 900 } });
    await attachSessionCookie(page, memberLogin.token);
    await page.goto(`${baseUrl}/settings/notifications`, { waitUntil: "networkidle" });
    await page.waitForSelector(`[data-respond-organization-invitation][data-id="${invited.invitation.id}"]`, { timeout: 10_000 });

    const text = await page.locator("body").innerText();
    const missing = ["组织邀请", "接受", "拒绝"].filter((item) => !text.includes(item));
    if (missing.length) {
      throw new Error(`organization invitation UI missing: ${missing.join(", ")}`);
    }

    await page.locator(`[data-respond-organization-invitation][data-id="${invited.invitation.id}"][data-action="accept"]`).click();
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(300);

    const detail = await api(`/api/orgs/${encodeURIComponent(orgSlug)}`, memberLogin.token);
    const accepted = detail.organization?.role === "member" && detail.members?.some((item) => item.username === "linhai");
    console.log(JSON.stringify({ ok: accepted, organization: orgSlug, role: detail.organization?.role }, null, 2));
    if (!accepted) process.exitCode = 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close();
    cleanup();
  }
})();
