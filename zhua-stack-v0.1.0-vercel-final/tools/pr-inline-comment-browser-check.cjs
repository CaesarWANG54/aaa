const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const { chromium } = require("playwright-core");

const root = path.resolve(__dirname, "..");
const baseUrl = process.env.BASE_URL || "http://localhost:5177";
const username = process.env.SMOKE_USER || "caesarwang54";
const password = process.env.SMOKE_PASSWORD || process.env.ZHUA_DEFAULT_PASSWORD || "zhua123456";
const executablePath = process.env.PW_EXE || undefined;
const repoName = `inline-pr-${Date.now()}`;
const testCaptchaHeaders = { "X-Zhua-Test-Captcha": "1" };

let token = "";
let createdRepo = null;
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

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function repoApiPath(owner, name, suffix = "") {
  return `/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}${suffix}`;
}

async function api(pathname, options = {}) {
  const headers = { ...(options.headers || {}) };
  let body = options.body;
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (body && typeof body !== "string") {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(body);
  }

  const method = options.method || "GET";
  if (["POST", "PUT", "PATCH", "DELETE"].includes(method.toUpperCase())) {
    headers["X-CSRF-Token"] = await ensureCsrfToken();
    headers.Cookie = headers.Cookie ? `${headers.Cookie}; ${csrfCookie}` : csrfCookie;
  }
  const response = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers,
    body,
  });
  rememberCsrfCookie(response);
  const text = await response.text();
  const payload = text ? JSON.parse(text) : {};
  const expected = options.expected || [200];
  if (!expected.includes(response.status)) {
    throw new Error(`${options.method || "GET"} ${pathname} returned ${response.status}: ${text}`);
  }
  return payload;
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

  createdRepo = await api("/api/repos", {
    method: "POST",
    token,
    body: {
      name: repoName,
      description: "PR inline comment browser check",
      visibility: "public",
      topics: ["browser-check", "pull-request"],
      language: "JavaScript",
      license: "MIT",
    },
    expected: [201],
  });

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "zhua-pr-inline-"));
  try {
    runGit(["clone", "--quiet", createdRepo.clonePath, tempDir]);
    runGit(["config", "user.name", "PR Inline Check"], { cwd: tempDir });
    runGit(["config", "user.email", "pr-inline@zhua.local"], { cwd: tempDir });
    runGit(["checkout", "-b", "inline-comment"], { cwd: tempDir });
    fs.writeFileSync(path.join(tempDir, "inline-comment.md"), "# Inline comment\n\nA line that needs review.\n", "utf8");
    runGit(["add", "inline-comment.md"], { cwd: tempDir });
    runGit(["commit", "-m", "Add inline comment file"], { cwd: tempDir });
    runGit(["push", "origin", "inline-comment"], { cwd: tempDir });
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }

  const pullRequest = await api(repoApiPath(username, repoName, "/pulls"), {
    method: "POST",
    token,
    body: {
      title: "Inline comment browser check",
      body: "Verify that PR line comments render inside the diff.",
      baseBranch: "main",
      headBranch: "inline-comment",
    },
    expected: [201],
  });

  const commentText = `Inline diff comment ${Date.now()}`;
  const commentedPull = await api(repoApiPath(username, repoName, `/pulls/${pullRequest.number}/line-comments`), {
    method: "POST",
    token,
    body: {
      filePath: "inline-comment.md",
      side: "right",
      newLine: 1,
      body: commentText,
    },
    expected: [201],
  });
  const lineComment = commentedPull.lineComments.find((item) => item.body === commentText);
  assert(lineComment?.id, "line comment should be returned with an id");

  const browser = await chromium.launch({ executablePath });
  const page = await browser.newPage({ viewport: { width: 1366, height: 860 } });
  try {
    await attachSessionCookie(page, token);
    await page.goto(`${baseUrl}/${encodeURIComponent(username)}/${encodeURIComponent(repoName)}/pulls/${pullRequest.number}/files`, {
      waitUntil: "networkidle",
    });
    await page.waitForSelector(`#line-comment-${lineComment.id}`);
    const inlineText = await page.locator(`#line-comment-${lineComment.id}`).innerText();
    assert(inlineText.includes(commentText), "inline diff comment should render at the diff line");
    assert(inlineText.includes(username), "inline diff comment should show the author");
    const listText = await page.locator(".line-comment-list").innerText();
    assert(listText.includes("定位到 diff"), "line comment list should link back to the inline diff comment");
    await page.screenshot({ path: "browser-pr-inline-comment.png", fullPage: true });
  } finally {
    await browser.close();
  }

  const deleted = await api(repoApiPath(username, repoName), {
    method: "DELETE",
    token,
    body: { confirmName: repoName },
    expected: [200],
  });
  deletedRepo = true;

  console.log(
    JSON.stringify(
      {
        ok: true,
        repository: `${username}/${repoName}`,
        pullRequest: pullRequest.number,
        lineComment: lineComment.id,
        cascadeDelete: deleted,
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
    if (createdRepo && !deletedRepo) {
      await api(repoApiPath(username, repoName), {
        method: "DELETE",
        token,
        body: { confirmName: repoName },
        expected: [200, 404],
      }).catch(() => {});
    }
    if (token) {
      await fetch(`${baseUrl}/api/auth/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: "{}",
      }).catch(() => {});
    }
  });
