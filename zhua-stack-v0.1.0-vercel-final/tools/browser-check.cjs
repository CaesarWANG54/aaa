const { chromium } = require("playwright-core");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const baseUrl = process.env.BASE_URL || "http://localhost:5177";
const executablePath = process.env.PW_EXE || undefined;
const testCaptchaHeaders = { "X-Zhua-Test-Captcha": "1" };
const screenshotDir = path.join(process.cwd(), "artifacts", "browser-check");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function waitForAppReady(page) {
  await page.waitForTimeout(1300);
  await page
    .waitForFunction(() => !document.body.innerText.includes("正在打开"), null, { timeout: 5000 })
    .catch(() => {});
}

async function loginWithCaptcha(page) {
  const credentials = {
    username: process.env.SMOKE_USER || "caesarwang54",
    password: process.env.SMOKE_PASSWORD || process.env.ZHUA_DEFAULT_PASSWORD || "zhua123456",
  };
  return page.evaluate(
    async ({ credentials, testCaptchaHeaders }) => {
      const solve = (captcha) => {
        const match = String(captcha?.question || "").match(/(\d+)\s*\+\s*(\d+)/);
        if (!match) throw new Error(`Unsupported captcha question: ${captcha?.question || ""}`);
        return String(Number(match[1]) + Number(match[2]));
      };
      const csrfResponse = await fetch("/api/csrf", { credentials: "same-origin" });
      const csrfPayload = await csrfResponse.json();
      const captchaResponse = await fetch("/api/captcha?kind=login", {
        credentials: "same-origin",
        headers: testCaptchaHeaders,
      });
      const captchaPayload = await captchaResponse.json();
      const response = await fetch("/api/auth/login", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": csrfPayload.csrfToken,
        },
        body: JSON.stringify({
          username: credentials.username,
          password: credentials.password,
          captchaId: captchaPayload.captcha.id,
          captchaAnswer: solve(captchaPayload.captcha),
        }),
      });
      return response.json();
    },
    { credentials, testCaptchaHeaders }
  );
}

function solveCaptcha(captcha) {
  const match = String(captcha?.question || "").match(/(\d+)\s*\+\s*(\d+)/);
  if (!match) throw new Error(`Unsupported captcha question: ${captcha?.question || ""}`);
  return String(Number(match[1]) + Number(match[2]));
}

async function injectFormCaptcha(page, kind = "login") {
  const payload = await page.evaluate(
    async ({ kind, testCaptchaHeaders }) => {
      const response = await fetch(`/api/captcha?kind=${encodeURIComponent(kind)}`, {
        credentials: "same-origin",
        headers: testCaptchaHeaders,
      });
      return response.json();
    },
    { kind, testCaptchaHeaders }
  );
  await page.locator('input[name="captchaId"]').evaluate((input, id) => {
    input.value = id;
  }, payload.captcha.id);
  await page.fill('input[name="captchaAnswer"]', solveCaptcha(payload.captcha));
}

async function loginThroughUi(page, username, password) {
  await page.goto(`${baseUrl}/login?redirect=%2Fhome`, { waitUntil: "networkidle" });
  await waitForAppReady(page);
  await page.fill('input[name="username"]', username);
  await page.fill('input[name="password"]', password);
  await injectFormCaptcha(page, "login");
  await page.click('[data-login] button[type="submit"]');
  await waitForAppReady(page);
  await page.waitForSelector(".dashboard-head", { timeout: 7000 });
}

async function registerThroughUi(page) {
  const stamp = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const username = `browser${stamp}`;
  const password = "zhua123456";
  const phone = `+8617${stamp.slice(-9).padStart(9, "0")}`;

  await page.goto(`${baseUrl}/register?redirect=%2Fhome`, { waitUntil: "networkidle" });
  await waitForAppReady(page);
  await page.fill('input[name="username"]', username);
  await page.fill('input[name="displayName"]', `浏览器检查 ${stamp.slice(-4)}`);
  await page.fill('input[name="password"]', password);
  await page.fill('input[name="phone"]', phone);
  await page.click("[data-register-next]");
  await page.waitForSelector('[data-register-step="2"]', { timeout: 5000 });
  await page.waitForFunction(() => Boolean(document.querySelector('[data-register-step="2"] input[name="captchaId"]')?.value), null, { timeout: 7000 });
  const captchaIdBeforeCountdown = await page.locator('input[name="captchaId"]').inputValue();
  await page.click("[data-send-register-sms]");
  await page.waitForFunction(() => (document.querySelector('input[name="smsCode"]')?.value || "").length >= 4, null, { timeout: 7000 });
  const smsCodeBeforeCountdown = await page.locator('input[name="smsCode"]').inputValue();
  await page.fill('input[name="captchaAnswer"]', "0");
  await page.waitForTimeout(2200);
  assert((await page.locator('input[name="captchaId"]').inputValue()) === captchaIdBeforeCountdown, "register captcha should not refresh during SMS countdown");
  assert((await page.locator('input[name="smsCode"]').inputValue()) === smsCodeBeforeCountdown, "register SMS code should survive countdown re-render");
  assert((await page.locator('input[name="captchaAnswer"]').inputValue()) === "0", "register captcha answer should survive countdown re-render");
  await page.check('input[name="agreeLegal"]');
  await page.click('[data-register] button[type="submit"]');
  await page.waitForSelector(".form-message.error", { timeout: 7000 });
  assert((await page.locator('input[name="username"]').inputValue()) === username, "register failure should preserve username");
  assert((await page.locator('input[name="phone"]').inputValue()) === phone, "register failure should preserve phone");
  assert((await page.locator('input[name="smsCode"]').inputValue()) === smsCodeBeforeCountdown, "register captcha failure should preserve SMS code");
  await page.waitForFunction(
    (oldCaptchaId) => {
      const value = document.querySelector('[data-register-step="2"] input[name="captchaId"]')?.value || "";
      return value && value !== oldCaptchaId;
    },
    captchaIdBeforeCountdown,
    { timeout: 7000 }
  );
  await page.evaluate(() => {
    const lastInterval = window.setInterval(() => {}, 60_000);
    for (let id = 0; id <= lastInterval; id += 1) window.clearInterval(id);
  });
  await injectFormCaptcha(page, "register");
  await page.check('input[name="agreeLegal"]');
  await page.click('[data-register] button[type="submit"]');
  await waitForAppReady(page);
  await page.waitForSelector(".dashboard-head", { timeout: 7000 });
  return { username, password };
}

async function acceptLegalIfNeeded(page) {
  await page.evaluate(async () => {
    const csrfFromCookie = () =>
      decodeURIComponent(document.cookie.split("; ").find((item) => item.startsWith("zhua_csrf="))?.split("=")[1] || "");
    const statusResponse = await fetch("/api/legal/consents", { credentials: "same-origin" });
    if (statusResponse.status !== 200) return;
    const status = await statusResponse.json();
    if (status.legalConsent?.hasAcceptedCurrent) return;
    const terms = status.legalConsent?.required?.find((item) => item.type === "terms");
    const privacy = status.legalConsent?.required?.find((item) => item.type === "privacy");
    await fetch("/api/legal/consents", {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
        "X-CSRF-Token": csrfFromCookie(),
      },
      body: JSON.stringify({
        termsVersion: terms?.version || "2026.06-local",
        privacyVersion: privacy?.version || "2026.06-local",
        agreeLegal: true,
      }),
    });
  });
}

async function logout(page) {
  await page.evaluate(async () => {
    const csrfToken = decodeURIComponent(document.cookie.split("; ").find((item) => item.startsWith("zhua_csrf="))?.split("=")[1] || "");
    await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
      body: "{}",
    });
  });
}

async function csrfToken(page) {
  return page.evaluate(async () => {
    const response = await fetch("/api/csrf", { credentials: "same-origin" });
    const payload = await response.json();
    return payload.csrfToken;
  });
}

async function createRepoViaApi(page, owner) {
  const stamp = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const name = `browser-nav-${stamp}`;
  const token = await csrfToken(page);
  return page.evaluate(
    async ({ token, name }) => {
      const response = await fetch("/api/repos", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": token,
        },
        body: JSON.stringify({
          name,
          description: "浏览器验收临时仓库",
          language: "JavaScript",
          topics: "browser-check,qa",
          visibility: "public",
          license: "MIT",
        }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "create repo failed");
      return payload;
    },
    { token, name, owner }
  );
}

async function deleteRepoViaApi(page, repo) {
  if (!repo?.owner || !repo?.name) return;
  const token = await csrfToken(page);
  await page.evaluate(
    async ({ token, repo }) => {
      await fetch(`/api/repos/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.name)}`, {
        method: "DELETE",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": token,
        },
        body: JSON.stringify({ confirmName: repo.name }),
      });
    },
    { token, repo }
  );
}

async function createGitTokenViaApi(page, name = `browser-check-${Date.now()}`) {
  const token = await csrfToken(page);
  return page.evaluate(
    async ({ token, name }) => {
      const response = await fetch("/api/user/tokens", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": token,
        },
        body: JSON.stringify({
          name,
          scope: "write",
          expiresIn: "30",
        }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "create git token failed");
      return payload;
    },
    { token, name }
  );
}

async function deleteGitTokenViaApi(page, tokenId) {
  if (!tokenId) return;
  const token = await csrfToken(page);
  await page.evaluate(
    async ({ token, tokenId }) => {
      await fetch(`/api/user/tokens/${encodeURIComponent(tokenId)}`, {
        method: "DELETE",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": token,
        },
        body: JSON.stringify({}),
      });
    },
    { token, tokenId }
  );
}

async function createPullViaApi(page, repo, payload) {
  const token = await csrfToken(page);
  return page.evaluate(
    async ({ token, repo, payload }) => {
      const response = await fetch(`/api/repos/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.name)}/pulls`, {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": token,
        },
        body: JSON.stringify(payload),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "create pull request failed");
      return body;
    },
    { token, repo, payload }
  );
}

function authenticatedHttpUrl(url, username, token) {
  const parsed = new URL(url);
  parsed.username = username;
  parsed.password = token;
  return parsed.toString();
}

function runGit(args, options = {}) {
  const result = spawnSync("git", args, {
    cwd: options.cwd,
    encoding: "utf8",
  });
  if (result.status !== 0) {
    throw new Error(`git ${args.join(" ")} failed: ${(result.stderr || result.stdout || "unknown git error").trim()}`);
  }
  return (result.stdout || "").trim();
}

function seedPullRequestBranches(repo, username, token) {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "zhua-browser-check-"));
  const worktree = path.join(tempRoot, "repo");
  const featureBranch = `browser-merge-${Date.now()}`;
  const emptyBranch = `browser-empty-${Date.now()}`;
  try {
    runGit(["clone", "--quiet", repo.clonePath, worktree]);
    runGit(["config", "user.name", "Browser Check"], { cwd: worktree });
    runGit(["config", "user.email", "browser-check@zhua.local"], { cwd: worktree });
    runGit(["remote", "set-url", "origin", authenticatedHttpUrl(repo.httpCloneUrl, username, token)], { cwd: worktree });
    runGit(["fetch", "origin"], { cwd: worktree });
    runGit(["checkout", "-B", "main", "origin/main"], { cwd: worktree });

    runGit(["checkout", "-b", featureBranch], { cwd: worktree });
    fs.writeFileSync(path.join(worktree, "browser-merge-check.md"), `# Browser merge check\n\n${new Date().toISOString()}\n`, "utf8");
    runGit(["add", "browser-merge-check.md"], { cwd: worktree });
    runGit(["commit", "-m", "Add browser merge check file"], { cwd: worktree });
    runGit(["push", "origin", featureBranch], { cwd: worktree });

    runGit(["checkout", "-B", "main", "origin/main"], { cwd: worktree });
    runGit(["checkout", "-b", emptyBranch], { cwd: worktree });
    runGit(["push", "origin", emptyBranch], { cwd: worktree });

    return { featureBranch, emptyBranch };
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
}

async function checkKeyboardAndA11yBasics(page) {
  await page.goto(`${baseUrl}/login?redirect=%2Fhome`, { waitUntil: "networkidle" });
  await waitForAppReady(page);
  await page.keyboard.press("Tab");
  const firstFocused = await page.evaluate(() => document.activeElement?.tagName);
  assert(["A", "INPUT", "BUTTON", "SUMMARY"].includes(firstFocused), "tab should focus an interactive control");
  assert(await page.locator('label:has(input[name="username"])').count(), "login username input should have a label");
  assert(await page.locator('label:has(input[name="password"])').count(), "login password input should have a label");
  const captchaAlt = await page.locator(".captcha-field img").first().getAttribute("alt");
  assert(captchaAlt && captchaAlt.length > 0, "captcha image should expose alt text");
}

async function assertNoHorizontalOverflow(page, label) {
  const metrics = await page.evaluate(() => ({
    viewport: window.innerWidth,
    body: document.body.scrollWidth,
    document: document.documentElement.scrollWidth,
  }));
  const scrollWidth = Math.max(metrics.body, metrics.document);
  assert(scrollWidth <= metrics.viewport + 2, `${label} should not overflow horizontally: ${scrollWidth} > ${metrics.viewport}`);
}

async function checkProfileAvatarFlow(page, username) {
  await page.goto(`${baseUrl}/users/${encodeURIComponent(username)}`, { waitUntil: "networkidle" });
  await waitForAppReady(page);
  const draftDisplayName = `浏览器草稿 ${Date.now().toString().slice(-4)}`;
  const draftBio = "浏览器检查中的资料草稿";
  await page.fill('[data-update-profile] input[name="displayName"]', draftDisplayName);
  await page.fill('[data-update-profile] textarea[name="bio"]', draftBio);
  await page.click('.side-nav a[href="/settings"]');
  await waitForAppReady(page);
  await page.click(".account-menu > summary");
  await page.click(`.account-menu a[href="/users/${username}"]`);
  await waitForAppReady(page);
  assert((await page.locator('[data-update-profile] input[name="displayName"]').inputValue()) === draftDisplayName, "profile draft display name should persist across in-app navigation");
  assert((await page.locator('[data-update-profile] textarea[name="bio"]').inputValue()) === draftBio, "profile draft bio should persist across in-app navigation");

  const uploadInput = page.locator("[data-avatar-upload-input]");
  await uploadInput.setInputFiles(path.join(process.cwd(), "README.md"));
  await page.waitForSelector(".avatar-upload-message.error", { timeout: 7000 });
  const uploadedAfterInvalid = await page.locator("[data-profile-avatar-input]").inputValue();
  assert(!uploadedAfterInvalid.startsWith("/uploads/avatars/"), "invalid avatar file should not fill uploaded path");

  await uploadInput.setInputFiles(path.join(process.cwd(), "public", "assets", "paw-logo.jpg"));
  await page.waitForFunction(
    () => {
      const input = document.querySelector("[data-profile-avatar-input]");
      const message = document.querySelector("[data-avatar-upload-message]");
      return input?.value.startsWith("/uploads/avatars/") && message?.classList.contains("success");
    },
    null,
    { timeout: 10_000 }
  );

  await page.click('[data-update-profile] button[type="submit"]');
  await page.waitForFunction(
    () => Array.from(document.querySelectorAll(".form-message.success")).some((node) => node.textContent.includes("资料已提交审核")),
    null,
    { timeout: 10_000 }
  );
}

async function checkPullRequestMergeFlow(page, repo, username) {
  const createdGitToken = await createGitTokenViaApi(page);
  try {
    const branches = seedPullRequestBranches(repo, username, createdGitToken.token);
    const mergePull = await createPullViaApi(page, repo, {
      title: "Browser merge strategy check",
      body: "Created by browser regression check.",
      baseBranch: "main",
      headBranch: branches.featureBranch,
    });

    await page.goto(`${baseUrl}/${repo.owner}/${repo.name}/pulls/${mergePull.number}`, { waitUntil: "networkidle" });
    await waitForAppReady(page);
    await page.selectOption("[data-merge-strategy]", "squash");
    await page.click("[data-merge-pull]");
    await page.waitForFunction(
      () => {
        const message = document.querySelector(".pull-merge-panel [data-form-message]");
        return message?.classList.contains("success") && message.textContent.includes("压缩合并");
      },
      null,
      { timeout: 15_000 }
    );
    assert(await page.locator(".pull-merge-panel").textContent().then((text) => text.includes("已合并")), "merged pull should show merged status");
    assert(await page.locator(".pull-merge-panel").textContent().then((text) => text.includes("压缩合并")), "merged pull should show squash merge strategy");
  } finally {
    await deleteGitTokenViaApi(page, createdGitToken.record?.id).catch(() => {});
  }
}

async function checkLoginPage(page, path, expectedRedirect = "") {
  await page.goto(`${baseUrl}${path}`, { waitUntil: "networkidle" });
  await waitForAppReady(page);
  assert(await page.locator("[data-login]").count(), `${path} should show login form`);
  assert((await page.locator(".sidebar").count()) === 0, `${path} should not render main sidebar for guests`);
  if (expectedRedirect) {
    assert(page.url().includes(`/login?redirect=${encodeURIComponent(expectedRedirect)}`), `${path} should redirect to login with original target`);
  }
}

(async () => {
  fs.mkdirSync(screenshotDir, { recursive: true });
  const browser = await chromium.launch({ executablePath });
  const page = await browser.newPage({ viewport: { width: 1440, height: 920 } });
  const results = [];
  let registeredUser = null;
  let temporaryRepo = null;

  try {
    await checkLoginPage(page, "/", "/");
    await page.screenshot({ path: path.join(screenshotDir, "desktop-login.png"), fullPage: true });
    results.push({ path: "/", ok: true, redirected: true });

    await page.goto(`${baseUrl}/register`, { waitUntil: "networkidle" });
    await waitForAppReady(page);
    assert(await page.locator("[data-register]").count(), "/register should show register form");
    assert(await page.locator('[data-register-step="1"]').count(), "/register should start at step one");
    await page.screenshot({ path: path.join(screenshotDir, "desktop-register.png"), fullPage: true });
    results.push({ path: "/register", ok: true });
    await checkKeyboardAndA11yBasics(page);
    results.push({ path: "/login#keyboard-a11y", ok: true });

    for (const protectedPath of ["/home", "/explore", "/settings/security", "/notifications", "/users/caesarwang54", "/caesarwang54/agent-orchestrator"]) {
      await checkLoginPage(page, protectedPath, protectedPath);
      assert((await page.locator(".dashboard-head").count()) === 0, `${protectedPath} should not flash protected dashboard content`);
      results.push({ path: protectedPath, ok: true, redirected: true });
    }

    registeredUser = await registerThroughUi(page);
    assert(page.url().endsWith("/home"), "register should auto-login and redirect to /home");
    await page.screenshot({ path: path.join(screenshotDir, "desktop-home.png"), fullPage: true });
    const homeAlignment = await page.evaluate(() => {
      const head = document.querySelector(".dashboard-head")?.getBoundingClientRect();
      const wide = document.querySelector(".wide-panel")?.getBoundingClientRect();
      if (!head || !wide) return null;
      return {
        left: Math.abs(head.left - wide.left),
        right: Math.abs(head.right - wide.right),
        width: Math.abs(head.width - wide.width),
      };
    });
    assert(homeAlignment && homeAlignment.left <= 2 && homeAlignment.right <= 2 && homeAlignment.width <= 2, "home lower panel should align with dashboard container");
    results.push({ path: "/register#flow", ok: true, authenticated: true });

    await acceptLegalIfNeeded(page);

    await page.goto(`${baseUrl}/explore`, { waitUntil: "networkidle" });
    await waitForAppReady(page);
    assert(page.url().endsWith("/explore"), "login should allow /explore");
    await page.screenshot({ path: path.join(screenshotDir, "desktop-explore.png"), fullPage: true });
    results.push({ path: "/explore", ok: true, authenticated: true });

    await page.goto(`${baseUrl}/review`, { waitUntil: "networkidle" });
    await waitForAppReady(page);
    assert(await page.locator("text=没有审核后台权限").count(), "regular user should see moderation permission denial");
    assert((await page.locator("[data-review-content]").count()) === 0, "regular user should not render moderation action buttons");
    results.push({ path: "/review#regular-user", ok: true, forbidden: true });

    await page.click(".new-menu > summary");
    assert(await page.locator(".new-menu[open]").count(), "new menu should open from topbar");
    assert(await page.locator('.new-menu a[href="/new"]').count(), "new menu should include repository action");
    await page.keyboard.press("Escape").catch(() => {});
    results.push({ path: "/topbar#new-menu", ok: true });

    temporaryRepo = await createRepoViaApi(page, registeredUser.username);
    await page.goto(`${baseUrl}/${temporaryRepo.owner}/${temporaryRepo.name}`, { waitUntil: "networkidle" });
    await waitForAppReady(page);
    assert(await page.locator(".repo-head").count(), "repository page should render for screenshot");
    assert(await page.locator(`.repo-tabs a[href="/${temporaryRepo.owner}/${temporaryRepo.name}/releases"]`).count(), "repository tabs should include releases");
    assert(await page.locator(`.repo-tabs a[href="/${temporaryRepo.owner}/${temporaryRepo.name}/insights"]`).count(), "repository tabs should include insights");
    await page.screenshot({ path: path.join(screenshotDir, "desktop-repo.png"), fullPage: true });
    results.push({ path: "/:owner/:repo", ok: true, authenticated: true });

    for (const repoPath of ["releases", "insights", "fork"]) {
      await page.goto(`${baseUrl}/${temporaryRepo.owner}/${temporaryRepo.name}/${repoPath}`, { waitUntil: "networkidle" });
      await waitForAppReady(page);
      assert((await page.locator(".repo-head").count()) > 0, `repository ${repoPath} should keep repo header`);
      assert((await page.locator(".repo-tabs").count()) > 0, `repository ${repoPath} should keep repo tabs`);
      results.push({ path: `/:owner/:repo/${repoPath}`, ok: true, authenticated: true });
    }

    await checkPullRequestMergeFlow(page, temporaryRepo, registeredUser.username);
    results.push({ path: "/:owner/:repo/pulls/:number#merge", ok: true, authenticated: true });

    await page.goto(`${baseUrl}/home`, { waitUntil: "networkidle" });
    await waitForAppReady(page);
    assert(await page.locator(".sidebar").count(), "logged-in desktop app should render sidebar");
    assert(await page.locator('.side-nav a[aria-current="page"]').count(), "desktop sidebar should mark current page");
    assert(await page.locator('.side-nav a[href="/repositories"]').count(), "desktop sidebar should include all repositories");
    assert(await page.locator('.side-nav a[href="/pulls"]').count(), "desktop sidebar should include all pull requests");
    assert(await page.locator('.side-nav a[href="/skills"]').count(), "desktop sidebar should include skills");
    assert(await page.locator('.side-nav a[href="/agents"]').count(), "desktop sidebar should include agents");
    assert((await page.locator('.side-nav a[href="/review"]').count()) === 0, "regular user should not see review center in sidebar");
    await page.fill('[data-global-search] input[name="q"]', "unlikely-search-term-browser-check");
    assert(!(await page.locator("[data-clear-search]").first().getAttribute("hidden")), "search clear button should appear after typing");
    await page.click("[data-clear-search]");
    assert((await page.locator('[data-global-search] input[name="q"]').inputValue()) === "", "search clear button should clear input");
    await page.locator('[data-global-search] input[name="q"]').evaluate((element) => element.blur());
    await page.keyboard.press("/");
    assert(
      await page.evaluate(() => document.activeElement?.matches('[data-global-search] input[name="q"]')),
      "slash shortcut should focus global search"
    );
    await page.keyboard.type("shortcut-search");
    await page.keyboard.press("Escape");
    assert((await page.locator('[data-global-search] input[name="q"]').inputValue()) === "", "escape should clear focused global search");
    results.push({ path: "/home#search-and-nav", ok: true });

    await checkProfileAvatarFlow(page, registeredUser.username);
    results.push({ path: "/users/:username#avatar-upload", ok: true, authenticated: true });

    for (const directoryPath of ["/repositories", "/pulls", "/projects", "/discussions", "/skills", "/agents", "/groups", "/explore", "/notifications", "/settings"]) {
      await page.goto(`${baseUrl}${directoryPath}`, { waitUntil: "networkidle" });
      await waitForAppReady(page);
      assert((await page.locator(".page-head").count()) > 0, `${directoryPath} should render a page heading`);
      assert((await page.locator(".sidebar").count()) > 0, `${directoryPath} should keep the global sidebar`);
      assert((await page.locator('.side-nav a[aria-current="page"]').count()) === 1, `${directoryPath} should mark one sidebar entry active`);
      results.push({ path: directoryPath, ok: true, authenticated: true });
    }

    await logout(page);
    await page.goto(`${baseUrl}/home`, { waitUntil: "networkidle" });
    await waitForAppReady(page);
    assert(page.url().includes("/login?redirect=%2Fhome"), "logout should prevent browsing /home");
    assert(await page.locator("[data-login]").count(), "logout should show login form for /home");
    results.push({ path: "/home#after-logout", ok: true });

    await loginThroughUi(page, registeredUser.username, registeredUser.password);
    assert(page.url().endsWith("/home"), "UI login should redirect to /home");
    results.push({ path: "/login#flow", ok: true, authenticated: true });

    await logout(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await checkLoginPage(page, "/login");
    await assertNoHorizontalOverflow(page, "mobile login");
    await page.screenshot({ path: path.join(screenshotDir, "mobile-login.png"), fullPage: true });
    results.push({ path: "/login#mobile", ok: true });

    await page.goto(`${baseUrl}/register`, { waitUntil: "networkidle" });
    await waitForAppReady(page);
    assert(await page.locator('[data-register-step="1"]').count(), "mobile register should show step one");
    await assertNoHorizontalOverflow(page, "mobile register");
    await page.screenshot({ path: path.join(screenshotDir, "mobile-register.png"), fullPage: true });
    results.push({ path: "/register#mobile", ok: true });

    await loginThroughUi(page, registeredUser.username, registeredUser.password);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${baseUrl}/home`, { waitUntil: "networkidle" });
    await waitForAppReady(page);
    assert(await page.locator(".mobile-tabbar").count(), "mobile home should render text tabbar");
    assert((await page.locator(".mobile-tabbar span").count()) >= 5, "mobile tabbar should keep text labels");
    assert(await page.locator('.mobile-tabbar a[aria-current="page"]').count(), "mobile tabbar should mark current page");
    assert((await page.locator(".sidebar").count()) === 0 || !(await page.locator(".sidebar").first().isVisible()), "mobile should not show desktop sidebar");
    assert((await page.locator(".new-menu").count()) === 0 || !(await page.locator(".new-menu").first().isVisible()), "mobile topbar should not show desktop new menu");
    await assertNoHorizontalOverflow(page, "mobile home");
    await page.screenshot({ path: path.join(screenshotDir, "mobile-home.png"), fullPage: true });
    results.push({ path: "/home#mobile", ok: true });

    await page.click(".account-menu > summary");
    assert(await page.locator(".account-menu[open]").count(), "mobile account menu should open");
    await assertNoHorizontalOverflow(page, "mobile account menu");
    await page.screenshot({ path: path.join(screenshotDir, "mobile-nav-open.png"), fullPage: true });
    results.push({ path: "/home#mobile-nav-open", ok: true });
  } catch (error) {
    results.push({ path: "browser-check", ok: false, error: error.message });
  } finally {
    if (temporaryRepo) {
      await deleteRepoViaApi(page, temporaryRepo).catch(() => {});
    }
    await browser.close();
  }

  console.log(JSON.stringify(results, null, 2));
  const failed = results.filter((item) => !item.ok);
  if (failed.length) {
    process.exitCode = 1;
  }
})();
