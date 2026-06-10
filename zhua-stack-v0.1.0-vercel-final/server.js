const http = require("http");
const fs = require("fs");
const path = require("path");
const os = require("os");
const crypto = require("crypto");
const { spawnSync, spawn } = require("child_process");
const { openDatabase, DEFAULT_DB_PATH } = require("./db");

const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, "public");
const DATA_DIR = process.env.ZHUA_DATA_DIR ? path.resolve(process.env.ZHUA_DATA_DIR) : path.join(ROOT, "data");
const GIT_DIR = process.env.ZHUA_GIT_DIR ? path.resolve(process.env.ZHUA_GIT_DIR) : path.join(DATA_DIR, "git");
const TRASH_DIR = path.join(DATA_DIR, "trash");
const DB_FILE = process.env.ZHUA_JSON_DB_PATH ? path.resolve(process.env.ZHUA_JSON_DB_PATH) : path.join(DATA_DIR, "db.json");
const SQLITE_DB_FILE = DEFAULT_DB_PATH;
const PORT = Number(process.env.PORT || 5177);
const HOST = process.env.HOST || "";
const LOG_LEVEL = String(process.env.ZHUA_LOG_LEVEL || "info").toLowerCase();
const ACCESS_LOG_ENABLED = process.env.ZHUA_ACCESS_LOG !== "0";
const LOG_FILE = process.env.ZHUA_LOG_FILE ? path.resolve(process.env.ZHUA_LOG_FILE) : "";
const ERROR_LOG_FILE = process.env.ZHUA_ERROR_LOG_FILE ? path.resolve(process.env.ZHUA_ERROR_LOG_FILE) : "";
const DEFAULT_PASSWORD = process.env.ZHUA_DEFAULT_PASSWORD || "";
const IS_PRODUCTION = process.env.NODE_ENV === "production";
const DEMO_SEED_ENABLED = process.env.ZHUA_ENABLE_DEMO_SEED === "1";
const PRODUCTION_READY = process.env.ZHUA_PRODUCTION_READY === "1";
const WEAK_DEFAULT_PASSWORDS = new Set(["zhua123456", "password", "password123", "12345678", "123456789", "admin123456"]);
const SESSION_TTL_MS = envDays("ZHUA_SESSION_TTL_DAYS", 7);
const SESSION_IDLE_MS = envDays("ZHUA_SESSION_IDLE_DAYS", 3);
const SESSION_TOUCH_MS = envMinutes("ZHUA_SESSION_TOUCH_MINUTES", 5);
const SESSION_MAX_PER_USER = envPositiveInt("ZHUA_SESSION_MAX_PER_USER", 20);
const SESSION_MAX_GLOBAL = envPositiveInt("ZHUA_SESSION_MAX_TOTAL", envPositiveInt("ZHUA_SESSION_MAX_GLOBAL", 500));
const SESSION_COOKIE_NAME = "zhua_session";
const CSRF_COOKIE_NAME = "zhua_csrf";
const CSRF_TTL_MS = envMinutes("ZHUA_CSRF_TTL_MINUTES", 120);
const COOKIE_SECURE = IS_PRODUCTION || process.env.ZHUA_COOKIE_SECURE === "1";
const CSRF_SECRET =
  process.env.ZHUA_CSRF_SECRET ||
  process.env.ZHUA_SESSION_SECRET ||
  crypto.randomBytes(32).toString("hex");
const CAPTCHA_TTL_MS = envMinutes("ZHUA_CAPTCHA_TTL_MINUTES", 5);
const SMS_PHONE_WINDOW_LIMIT = envPositiveInt("ZHUA_SMS_PHONE_WINDOW_LIMIT", 3);
const SMS_IP_WINDOW_LIMIT = envPositiveInt("ZHUA_SMS_IP_WINDOW_LIMIT", 10);
const SMS_PHONE_DAILY_LIMIT = envPositiveInt("ZHUA_SMS_PHONE_DAILY_LIMIT", 8);
const SMS_GLOBAL_DAILY_LIMIT = envPositiveInt("ZHUA_SMS_GLOBAL_DAILY_LIMIT", 300);
const SMS_WINDOW_MS = envMinutes("ZHUA_SMS_WINDOW_MINUTES", 10);
const SMS_CODE_TTL_MS = envMinutes("ZHUA_SMS_CODE_TTL_MINUTES", 5);
const SMS_CODE_DIGITS = envPositiveInt("ZHUA_SMS_CODE_DIGITS", 6);
const ABUSE_WINDOW_MS = envMinutes("ZHUA_ABUSE_WINDOW_MINUTES", 10);
const ABUSE_LIMITS = {
  captcha: envPositiveInt("ZHUA_ABUSE_CAPTCHA_LIMIT", 120),
  authLogin: envPositiveInt("ZHUA_ABUSE_LOGIN_LIMIT", 30),
  authRegister: envPositiveInt("ZHUA_ABUSE_REGISTER_LIMIT", 12),
  smsSend: envPositiveInt("ZHUA_ABUSE_SMS_SEND_LIMIT", 30),
  profile: envPositiveInt("ZHUA_ABUSE_PROFILE_LIMIT", 20),
  marketplaceAsset: envPositiveInt("ZHUA_ABUSE_MARKETPLACE_ASSET_LIMIT", 20),
  marketplaceComment: envPositiveInt("ZHUA_ABUSE_MARKETPLACE_COMMENT_LIMIT", 40),
  issueCreate: envPositiveInt("ZHUA_ABUSE_ISSUE_CREATE_LIMIT", 40),
  issueComment: envPositiveInt("ZHUA_ABUSE_ISSUE_COMMENT_LIMIT", 80),
  pullCreate: envPositiveInt("ZHUA_ABUSE_PULL_CREATE_LIMIT", 40),
  pullComment: envPositiveInt("ZHUA_ABUSE_PULL_COMMENT_LIMIT", 100),
};
const SPAM_LINK_LIMIT = envPositiveInt("ZHUA_SPAM_LINK_LIMIT", 3);
const SPAM_KEYWORD_LIMIT = envPositiveInt("ZHUA_SPAM_KEYWORD_LIMIT", 4);
const MARKETPLACE_TITLE_LIMIT = envPositiveInt("ZHUA_MARKETPLACE_TITLE_LIMIT", 120);
const MARKETPLACE_SLUG_LIMIT = envPositiveInt("ZHUA_MARKETPLACE_SLUG_LIMIT", 64);
const MARKETPLACE_SUMMARY_LIMIT = envPositiveInt("ZHUA_MARKETPLACE_SUMMARY_LIMIT", 300);
const MARKETPLACE_BODY_LIMIT = envPositiveInt("ZHUA_MARKETPLACE_BODY_LIMIT", 8000);
const MARKETPLACE_COMMENT_LIMIT = envPositiveInt("ZHUA_MARKETPLACE_COMMENT_LIMIT", 2000);
const PROFILE_AVATAR_MAX_BYTES = envPositiveInt("ZHUA_PROFILE_AVATAR_MAX_BYTES", 2 * 1024 * 1024);
const PROFILE_AVATAR_TYPES = new Map([
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
  ["image/gif", ".gif"],
]);
const PROFILE_AVATAR_UPLOAD_DIR = path.join(PUBLIC_DIR, "uploads", "avatars");
const ASSET_GROUP_MEMBER_LIMIT = envPositiveInt("ZHUA_ASSET_GROUP_MEMBER_LIMIT", 7);
const SEARCH_CODE_FILE_LIMIT = envPositiveInt("ZHUA_SEARCH_CODE_FILE_LIMIT", 160);
const SEARCH_CODE_BYTES_LIMIT = envPositiveInt("ZHUA_SEARCH_CODE_BYTES_LIMIT", 180_000);
const SEARCH_CODE_BRANCH_LIMIT = envPositiveInt("ZHUA_SEARCH_CODE_BRANCH_LIMIT", 8);
const SEARCH_CODE_BODY_LIMIT = envPositiveInt("ZHUA_SEARCH_CODE_BODY_LIMIT", SEARCH_CODE_BYTES_LIMIT);
const SEARCH_TYPES = new Set(["all", "repository", "code", "issue", "pull"]);
const WEBHOOK_EVENTS = new Set(["push", "issues", "pull_request"]);
const MERGE_STRATEGIES = new Set(["merge", "squash", "rebase"]);
const REQUIRED_LEGAL_DOCUMENT_TYPES = ["terms", "privacy"];
const REPORT_TARGET_TYPES = new Set([
  "user",
  "repository",
  "file",
  "issue",
  "pull",
  "issue_comment",
  "pull_comment",
  "skill_agent",
  "skill_agent_comment",
  "webhook",
]);
const MODERATION_STATUS_META = [
  { value: "draft", label: "草稿", description: "作者编辑中，只有作者和维护者可见。" },
  { value: "pending", label: "待审核", description: "等待人工复核，暂不进入公开列表。" },
  { value: "approved", label: "已通过", description: "内容可以公开展示或应用到用户资料。" },
  { value: "rejected", label: "未通过", description: "作者可见拒绝原因，可调整后重新提交。" },
  { value: "hidden", label: "已隐藏", description: "维护者主动隐藏，通常用于风险处置或等待补充材料。" },
  { value: "takedown", label: "已下架", description: "因举报、版权、违法或高风险投诉而下架。" },
  { value: "archived", label: "已归档", description: "历史版本或历史审核记录，保留追溯信息。" },
];
const MODERATION_STATUSES = new Set(MODERATION_STATUS_META.map((item) => item.value));
const MODERATION_ACTION_STATUS = {
  approve: "approved",
  reject: "rejected",
  hide: "hidden",
  archive: "archived",
  takedown: "takedown",
};
const MODERATION_REJECTION_REASONS = [
  { code: "spam", label: "广告或引流", text: "内容疑似广告、引流或批量灌水，请删除无关推广信息后重新提交。" },
  { code: "unsafe_link", label: "危险链接", text: "内容包含不安全链接、可疑脚本或无法确认来源的外链，请替换为可信来源。" },
  { code: "copyright", label: "版权或许可风险", text: "内容可能涉及版权、商标或开源许可证风险，请补充授权、来源和许可证说明。" },
  { code: "impersonation", label: "冒充官方或他人", text: "内容存在冒充官方项目、他人账号或误导性描述，请调整命名和说明。" },
  { code: "privacy", label: "隐私或联系方式滥用", text: "内容包含隐私信息、联系方式滥用或二维码导流，请移除后重新提交。" },
  { code: "format", label: "格式不合规", text: "内容为空、超长或格式不符合发布要求，请按页面提示修改后重新提交。" },
  { code: "community", label: "社区规范不符", text: "内容不符合社区规范，请保持技术讨论克制、清晰、可复现。" },
];
const MODERATION_SUBJECT_META = [
  { value: "user_profile", label: "用户资料" },
  { value: "marketplace_asset", label: "Skill / Agent" },
  { value: "marketplace_comment", label: "Skill / Agent 评论" },
];
const TAKEDOWN_NOTICE = "内容因违反规则暂不可见";
const abuseBuckets = new Map();
const SEARCH_TEXT_EXTENSIONS = new Set([
  ".c",
  ".cc",
  ".conf",
  ".cpp",
  ".cs",
  ".css",
  ".go",
  ".h",
  ".hpp",
  ".html",
  ".java",
  ".js",
  ".json",
  ".jsx",
  ".kt",
  ".less",
  ".lua",
  ".md",
  ".mjs",
  ".php",
  ".ps1",
  ".py",
  ".rb",
  ".rs",
  ".scss",
  ".sh",
  ".sql",
  ".svelte",
  ".toml",
  ".ts",
  ".tsx",
  ".txt",
  ".vue",
  ".xml",
  ".yaml",
  ".yml",
]);

function envPositiveInt(name, fallback) {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
}

function envDays(name, fallbackDays) {
  return envPositiveInt(name, fallbackDays) * 24 * 60 * 60 * 1000;
}

function envMinutes(name, fallbackMinutes) {
  return envPositiveInt(name, fallbackMinutes) * 60 * 1000;
}

function assertStartupSecurityConfig() {
  if (!IS_PRODUCTION) return;
  const errors = [];
  if (!PRODUCTION_READY) {
    errors.push("生产环境必须显式设置 ZHUA_PRODUCTION_READY=1，确认已完成安全初始化。");
  }
  if (DEMO_SEED_ENABLED) {
    errors.push("生产环境禁止启用 ZHUA_ENABLE_DEMO_SEED。");
  }
  if (DEFAULT_PASSWORD) {
    errors.push("生产环境禁止设置 ZHUA_DEFAULT_PASSWORD，不能用默认密码初始化账号。");
  }
  if (WEAK_DEFAULT_PASSWORDS.has(String(process.env.ZHUA_DEFAULT_PASSWORD || "").toLowerCase())) {
    errors.push("生产环境检测到弱默认密码配置。");
  }
  if (errors.length) {
    throw new Error(errors.join("\n"));
  }
}

function assertProductionDataSafety(store) {
  if (!IS_PRODUCTION) return;
  const errors = [];
  const defaultSeedUsers = new Set(["caesarwang54", "linhai"]);
  for (const user of store.listUsers()) {
    const username = String(user.username || "").toLowerCase();
    if (defaultSeedUsers.has(username)) {
      errors.push(`生产环境检测到默认种子账号：${user.username}`);
    }
    if (!user.passwordHash) {
      errors.push(`生产环境账号 ${user.username} 没有密码哈希，禁止用默认密码补齐。`);
    }
  }
  if (errors.length) {
    throw new Error(errors.join("\n"));
  }
}

function envCsv(name) {
  return String(process.env[name] || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function normalizeSearchSkipPart(value) {
  const normalized = String(value || "").replace(/\\/g, "/").trim().toLowerCase();
  if (!normalized) return "";
  return normalized.startsWith("/") ? normalized : `/${normalized}`;
}

function shouldLog(level) {
  const order = { silent: 0, error: 1, warn: 2, info: 3, debug: 4 };
  return (order[LOG_LEVEL] ?? order.info) >= (order[level] ?? order.info);
}

function writeLog(level, event, fields = {}) {
  if (!shouldLog(level)) return;
  const payload = {
    level,
    event,
    time: new Date().toISOString(),
    ...fields,
  };
  const line = JSON.stringify(payload);
  if (level === "error") console.error(line);
  else console.log(line);
  if (LOG_FILE) appendLogFile(LOG_FILE, line);
  if (level === "error" && ERROR_LOG_FILE && ERROR_LOG_FILE !== LOG_FILE) appendLogFile(ERROR_LOG_FILE, line);
}

function appendLogFile(filePath, line) {
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.appendFileSync(filePath, `${line}\n`, "utf8");
  } catch (error) {
    if (levelAllowsConsoleFallback()) {
      console.error(JSON.stringify({ level: "error", event: "log.write_failed", time: new Date().toISOString(), filePath, error: error.message }));
    }
  }
}

function levelAllowsConsoleFallback() {
  return LOG_LEVEL !== "silent";
}
const SEARCH_BINARY_EXTENSIONS = new Set([
  ".7z",
  ".avif",
  ".bin",
  ".bmp",
  ".db",
  ".dll",
  ".exe",
  ".gif",
  ".gz",
  ".ico",
  ".jpeg",
  ".jpg",
  ".lock",
  ".mp3",
  ".mp4",
  ".pdf",
  ".png",
  ".sqlite",
  ".tar",
  ".webp",
  ".zip",
]);
const SEARCH_SKIP_PATH_PARTS = [
  "/.git/",
  "/node_modules/",
  "/dist/",
  "/build/",
  "/coverage/",
  "/vendor/",
  ...envCsv("ZHUA_SEARCH_SKIP_PATHS").map(normalizeSearchSkipPart),
].filter(Boolean);
let sqliteStore = null;

const DEFAULT_ISSUE_LABELS = [
  { name: "缺陷", color: "#d92d20", description: "功能错误、异常行为、回归问题。"},
  { name: "需求", color: "#2563eb", description: "新的能力、流程优化或使用场景。"},
  { name: "文档", color: "#7c3aed", description: "说明、教程、示例或文案调整。"},
  { name: "讨论", color: "#64748b", description: "还需要确认方向的问题。"},
  { name: "安全", color: "#b42318", description: "安全风险、权限和隐私问题。"},
  { name: "体验", color: "#0f766e", description: "界面、交互和中文化体验。"},
];

const DEFAULT_ISSUE_TEMPLATES = [
  {
    title: "缺陷反馈",
    type: "缺陷",
    body: "## 发生了什么\n\n\n## 复现步骤\n\n1. \n2. \n\n## 期望结果\n\n\n## 相关截图或日志\n\n",
    labels: ["缺陷"],
    assignees: [],
  },
  {
    title: "功能需求",
    type: "需求",
    body: "## 使用场景\n\n\n## 希望增加什么\n\n\n## 为什么现在需要\n\n",
    labels: ["需求"],
    assignees: [],
  },
  {
    title: "文档建议",
    type: "文档",
    body: "## 哪段说明不清楚\n\n\n## 建议怎样改\n\n\n## 相关页面或文件\n\n",
    labels: ["文档"],
    assignees: [],
  },
];

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml; charset=utf-8",
  ".ico": "image/x-icon",
};

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function now() {
  return new Date().toISOString();
}

function randomId(prefix) {
  return `${prefix}_${crypto.randomBytes(6).toString("hex")}`;
}

function randomToken(prefix) {
  return `${prefix}_${crypto.randomBytes(24).toString("base64url")}`;
}

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(String(password), salt, 32).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, expected] = storedHash.split(":");
  const actual = crypto.scryptSync(String(password), salt, 32);
  const expectedBuffer = Buffer.from(expected, "hex");
  return expectedBuffer.length === actual.length && crypto.timingSafeEqual(expectedBuffer, actual);
}

function safeSegment(value) {
  const text = String(value || "").trim();
  if (!/^[a-zA-Z0-9._-]+$/.test(text)) {
    throw new Error("名称只能包含字母、数字、点、横线和下划线。");
  }
  return text;
}

function normalizeGitPath(value) {
  const text = String(value || "").replace(/\\/g, "/").replace(/^\/+/, "");
  if (!text || text === ".") return "";
  if (text.split("/").some((part) => !part || part === "." || part === "..")) {
    throw new Error("文件路径不合法。");
  }
  return text;
}

function safeCommitHash(value) {
  const text = String(value || "").trim();
  if (!/^[0-9a-fA-F]{4,40}$/.test(text)) {
    throw new Error("提交 hash 不合法。");
  }
  return text;
}

function parseTopics(value) {
  const list = Array.isArray(value) ? value : String(value || "").split(",");
  return list
    .map((topic) => String(topic || "").trim())
    .filter(Boolean)
    .slice(0, 6);
}

function parseList(value, limit = 20) {
  const list = Array.isArray(value) ? value : String(value || "").split(",");
  return [...new Set(list.map((item) => String(item || "").trim()).filter(Boolean))].slice(0, limit);
}

function parseIssueLabels(value) {
  return parseList(value, 6);
}

function parseRiskFlags(value) {
  return parseList(value, 8).map((item) => plainText(item, 40)).filter(Boolean);
}

function normalizeColor(value) {
  const color = String(value || "").trim();
  return /^#[0-9a-fA-F]{6}$/.test(color) ? color.toLowerCase() : "#64748b";
}

function normalizeUsername(value) {
  return safeSegment(value).toLowerCase();
}

function normalizeSlug(value) {
  return safeSegment(value).toLowerCase();
}

function parseIssueNumbers(...values) {
  const numbers = [];
  const pushNumber = (value) => {
    const number = Number(value);
    if (Number.isInteger(number) && number > 0) numbers.push(number);
  };

  for (const value of values) {
    if (Array.isArray(value)) {
      value.forEach(pushNumber);
      continue;
    }
    const text = String(value || "").trim();
    if (!text) continue;
    if (/^\d+$/.test(text)) {
      pushNumber(text);
      continue;
    }
    for (const match of text.matchAll(/#(\d+)/g)) {
      pushNumber(match[1]);
    }
    for (const part of text.split(",")) {
      if (/^\s*\d+\s*$/.test(part)) pushNumber(part);
    }
  }

  return [...new Set(numbers)].slice(0, 10);
}

function runGit(args, options = {}) {
  const result = spawnSync("git", args, {
    cwd: options.cwd || ROOT,
    encoding: "utf8",
    windowsHide: true,
    env: options.env ? { ...process.env, ...options.env } : process.env,
  });

  if (result.status !== 0) {
    const message = (result.stderr || result.stdout || "").trim();
    throw new Error(message || `git ${args.join(" ")} 执行失败`);
  }

  return (result.stdout || "").trim();
}

function repoGitPath(repo) {
  return path.join(GIT_DIR, safeSegment(repo.owner), `${safeSegment(repo.name)}.git`);
}

function repoHttpPath(repo) {
  return `/git/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.name)}.git`;
}

function posixPath(filePath) {
  return path.resolve(filePath).replace(/\\/g, "/");
}

function shellQuote(value) {
  return `'${String(value).replaceAll("'", "'\"'\"'")}'`;
}

function writePostReceiveHook(repo) {
  const barePath = repoGitPath(repo);
  const hookPath = path.join(barePath, "hooks", "post-receive");
  const scriptPath = path.join(ROOT, "tools", "git-post-receive.cjs");
  const hook = `#!/bin/sh
ZHUA_ROOT=${shellQuote(posixPath(ROOT))} \\
ZHUA_REPO_ID=${shellQuote(repo.id)} \\
ZHUA_REPO_GIT_DIR=${shellQuote(posixPath(barePath))} \\
ZHUA_DB_PATH=${shellQuote(posixPath(SQLITE_DB_FILE))} \\
${shellQuote(posixPath(process.execPath))} ${shellQuote(posixPath(scriptPath))}
`;
  fs.writeFileSync(hookPath, hook, "utf8");
  try {
    fs.chmodSync(hookPath, 0o755);
  } catch (error) {
    // Git for Windows can still run the hook; chmod is best-effort on some filesystems.
  }
}

function writePreReceiveHook(repo) {
  const barePath = repoGitPath(repo);
  const hookPath = path.join(barePath, "hooks", "pre-receive");
  const scriptPath = path.join(ROOT, "tools", "git-pre-receive.cjs");
  const hook = `#!/bin/sh
ZHUA_ROOT=${shellQuote(posixPath(ROOT))} \\
ZHUA_REPO_ID=${shellQuote(repo.id)} \\
ZHUA_REPO_GIT_DIR=${shellQuote(posixPath(barePath))} \\
ZHUA_DB_PATH=${shellQuote(posixPath(SQLITE_DB_FILE))} \\
${shellQuote(posixPath(process.execPath))} ${shellQuote(posixPath(scriptPath))}
`;
  fs.writeFileSync(hookPath, hook, "utf8");
  try {
    fs.chmodSync(hookPath, 0o755);
  } catch (error) {
    // Git for Windows can still run the hook; chmod is best-effort on some filesystems.
  }
}

function ensureRepoHttpConfig(repo) {
  const barePath = repoGitPath(repo);
  if (!fs.existsSync(path.join(barePath, "HEAD"))) return;
  runGit(["--git-dir", barePath, "symbolic-ref", "HEAD", `refs/heads/${repo.defaultBranch || "main"}`]);
  runGit(["--git-dir", barePath, "config", "http.receivepack", "true"]);
  writePreReceiveHook(repo);
  writePostReceiveHook(repo);
}

function getBranches(repo) {
  const barePath = repoGitPath(repo);
  const output = runGit(["--git-dir", barePath, "for-each-ref", "--format=%(refname:short)", "refs/heads"]);
  return output ? output.split(/\r?\n/).filter(Boolean) : [];
}

function repoBranches(repo) {
  try {
    const branches = getBranches(repo);
    const current = repo.defaultBranch || "main";
    return branches.includes(current) ? branches : [current, ...branches];
  } catch (error) {
    return [repo.defaultBranch || "main"];
  }
}

function safeRepoGitDeletePath(repo) {
  const gitRoot = path.resolve(GIT_DIR);
  const barePath = path.resolve(repoGitPath(repo));
  const relative = path.relative(gitRoot, barePath);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error("仓库 Git 路径不安全，已拒绝删除。");
  }
  return barePath;
}

function moveRepoGitToTrash(repo) {
  const barePath = safeRepoGitDeletePath(repo);
  if (!fs.existsSync(barePath)) {
    return { barePath, trashPath: "", moved: false };
  }

  ensureDir(TRASH_DIR);
  const trashName = `${safeSegment(repo.owner)}-${safeSegment(repo.name)}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}.git`;
  const trashPath = path.join(TRASH_DIR, trashName);
  fs.renameSync(barePath, trashPath);
  return { barePath, trashPath, moved: true };
}

function restoreRepoGitFromTrash(moveState) {
  if (!moveState?.moved || !moveState.trashPath || !fs.existsSync(moveState.trashPath)) return;
  ensureDir(path.dirname(moveState.barePath));
  if (!fs.existsSync(moveState.barePath)) {
    fs.renameSync(moveState.trashPath, moveState.barePath);
  }
}

function finalizeRepoGitRemoval(moveState) {
  if (!moveState?.moved || !moveState.trashPath) return;
  try {
    fs.rmSync(moveState.trashPath, { recursive: true, force: true });
  } catch (error) {
    // The live bare repository path has already been moved away; a stale trash entry can be cleaned manually.
  }

  const ownerDir = path.dirname(moveState.barePath);
  const relativeOwnerDir = path.relative(path.resolve(GIT_DIR), path.resolve(ownerDir));
  if (!relativeOwnerDir || relativeOwnerDir.startsWith("..") || path.isAbsolute(relativeOwnerDir)) return;
  try {
    if (fs.existsSync(ownerDir) && fs.readdirSync(ownerDir).length === 0) {
      fs.rmdirSync(ownerDir);
    }
  } catch (error) {
    // Leaving an empty owner directory is harmless; the repository itself is already gone.
  }
}

function writeFileDeep(filePath, content) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, content, "utf8");
}

function createSeedFiles(repo) {
  const projectName = `${repo.owner}/${repo.name}`;
  return {
    "README.md": `# ${projectName}

${repo.description}

## 项目状态
- 开源协议：${repo.license || "MIT"}
- 默认分支：${repo.defaultBranch || "main"}
- 维护节奏：每周整理 Issue，优先处理中文反馈。
## 参与方式

1. 先阅读仓库说明和贡献指南。
2. 提 Issue 说明问题、需求或文档建议。
3. 提交分支时保持提交信息简短清楚。

这个仓库由爪栈本地样例生成，用来验证代码浏览、Issue 和本地 Git 托管流程。`,
    "CONTRIBUTING.md": `# 贡献指南

欢迎中文开发者参与。提 Issue 时请尽量说明背景、复现步骤和期望结果。
如果是新功能建议，请补充使用场景。维护者会把问题归类为缺陷、需求、文档或讨论。`,
    "src/index.js": `function hello() {
  return "欢迎来到 ${projectName}";
}

module.exports = { hello };
`,
    "docs/notes.md": `# 维护笔记

这里记录项目路线、讨论结论和版本变化。`,
    ".zhua/issue-template.md": `# Issue 模板

类型：缺陷 / 需求 / 文档 / 讨论 / 安全

请说明：

- 发生了什么
- 你希望怎样
- 相关截图或日志`,
  };
}

function ensureRepoGit(repo) {
  const barePath = repoGitPath(repo);
  if (fs.existsSync(path.join(barePath, "HEAD"))) {
    ensureRepoHttpConfig(repo);
    return;
  }

  ensureDir(path.dirname(barePath));
  runGit(["init", "--bare", barePath]);

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), `zhua-${repo.name}-`));
  try {
    const branch = repo.defaultBranch || "main";
    runGit(["init", "-b", branch], { cwd: tempDir });

    const seedFiles = createSeedFiles(repo);
    for (const [fileName, content] of Object.entries(seedFiles)) {
      writeFileDeep(path.join(tempDir, fileName), content);
    }

    runGit(["add", "."], { cwd: tempDir });
    runGit(
      [
        "-c",
        "user.name=爪栈初始化",
        "-c",
        "user.email=seed@zhua.local",
        "commit",
        "-m",
        repo.initialCommit || "初始化中文开源仓库",
      ],
      { cwd: tempDir }
    );
    runGit(["remote", "add", "origin", barePath], { cwd: tempDir });
    runGit(["push", "origin", branch], { cwd: tempDir });
    ensureRepoHttpConfig(repo);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

function defaultDb() {
  return {
    meta: {
      productName: "爪栈",
      tagline: "给中文开发者的开源代码托管平台",
      createdAt: "2026-06-03T00:00:00.000Z",
    },
    users: [
      {
        id: "u_caesar",
        username: "caesarwang54",
        displayName: "CaesarWANG54",
        role: "平台维护者",
        bio: "正在从零搭建一个面向中国程序员的开源代码协作平台。",
        location: "中国",
        joinedAt: "2026-06-03",
        avatar: "/assets/paw-logo.jpg",
        followers: 18,
        following: 6,
      },
      {
        id: "u_linhai",
        username: "linhai",
        displayName: "林海",
        role: "前端开发者",
        bio: "关注中文文档、组件体验和社区协作。",
        location: "杭州",
        joinedAt: "2026-06-03",
        avatar: "/assets/paw-logo.jpg",
        followers: 9,
        following: 4,
      },
    ],
    repositories: [
      {
        id: "r_agent",
        owner: "caesarwang54",
        name: "agent-orchestrator",
        description: "把多个本地开发代理编排在一起的实验项目。",
        visibility: "public",
        topics: ["本地代理", "自动化", "开源"],
        language: "JavaScript",
        stars: 128,
        forks: 12,
        watchers: 34,
        defaultBranch: "main",
        license: "MIT",
        initialCommit: "整理中文贡献指南",
        createdAt: "2026-06-01T10:00:00.000Z",
        updatedAt: "2026-06-03T08:20:00.000Z",
      },
      {
        id: "r_leader",
        owner: "linhai",
        name: "leader-skill",
        description: "面向团队负责人的协作技能与复盘模板。",
        visibility: "public",
        topics: ["团队协作", "模板", "中文文档"],
        language: "Markdown",
        stars: 43,
        forks: 5,
        watchers: 11,
        defaultBranch: "main",
        license: "CC-BY-4.0",
        initialCommit: "加入中文模板",
        createdAt: "2026-05-20T09:30:00.000Z",
        updatedAt: "2026-06-01T11:10:00.000Z",
      },
    ],
    issues: [
      {
        id: "i_agent_1",
        repoId: "r_agent",
        number: 1,
        title: "支持中文 Issue 模板的分类入口",
        status: "open",
        type: "需求",
        author: "linhai",
        labels: ["体验", "中文化"],
        assignees: ["caesarwang54"],
        comments: [
          {
            author: "linhai",
            body: "希望新用户打开 Issue 时能先选择缺陷、需求、文档或讨论。",
            createdAt: "2026-06-02T09:15:00.000Z",
          },
        ],
        createdAt: "2026-06-02T09:15:00.000Z",
        updatedAt: "2026-06-03T08:30:00.000Z",
      },
      {
        id: "i_agent_2",
        repoId: "r_agent",
        number: 2,
        title: "仓库页需要显示本地 clone 路径",
        status: "open",
        type: "缺陷",
        author: "caesarwang54",
        labels: ["代码托管"],
        assignees: ["caesarwang54"],
        comments: [],
        createdAt: "2026-06-03T07:20:00.000Z",
        updatedAt: "2026-06-03T07:40:00.000Z",
      },
    ],
    pullRequests: [],
    activities: [
      {
        id: "a_1",
        actor: "caesarwang54",
        action: "推送了提交",
        target: "agent-orchestrator",
        detail: "整理中文贡献指南",
        createdAt: "2026-06-03T08:20:00.000Z",
      },
      {
        id: "a_2",
        actor: "linhai",
        action: "提出 Issue",
        target: "agent-orchestrator",
        detail: "支持中文 Issue 模板的分类入口",
        createdAt: "2026-06-02T09:15:00.000Z",
      },
    ],
  };
}

function ensureSqliteDb() {
  ensureDir(DATA_DIR);
  ensureDir(GIT_DIR);

  if (fs.existsSync(SQLITE_DB_FILE)) return;

  if (!fs.existsSync(DB_FILE)) {
    if (!DEMO_SEED_ENABLED) {
      const emptyStore = openDatabase(SQLITE_DB_FILE);
      emptyStore.close();
      return;
    }
    if (!DEFAULT_PASSWORD) {
      throw new Error("启用 ZHUA_ENABLE_DEMO_SEED=1 时必须同时设置 ZHUA_DEFAULT_PASSWORD，用于本地 demo 账号。");
    }
    fs.writeFileSync(DB_FILE, `${JSON.stringify(defaultDb(), null, 2)}\n`, "utf8");
  }

  const migrationScript = path.join(ROOT, "tools", "migrate-json-to-sqlite.cjs");
  const result = spawnSync(process.execPath, [migrationScript, "--force"], {
    cwd: ROOT,
    encoding: "utf8",
    windowsHide: true,
  });

  if (result.status !== 0) {
    const message = (result.stderr || result.stdout || "").trim();
    throw new Error(message || "SQLite 数据库初始化失败。");
  }
}

function getStore() {
  ensureSqliteDb();
  if (!sqliteStore) {
    sqliteStore = openDatabase(SQLITE_DB_FILE);
  }
  return sqliteStore;
}

function initializeData() {
  ensureDir(DATA_DIR);
  ensureDir(GIT_DIR);

  const store = getStore();
  assertProductionDataSafety(store);
  for (const user of store.listUsers()) {
    if (!user.passwordHash) {
      if (!DEFAULT_PASSWORD) {
        throw new Error(`账号 ${user.username} 没有密码哈希。请先设置安全密码或迁移账号后再启动。`);
      }
      store.updateUserPassword(user.username, hashPassword(DEFAULT_PASSWORD));
    }
  }
  for (const repo of store.listRepositories()) {
    ensureRepoGit(repo);
  }
  ensureLegalDocuments(store);
}

function publicUser(user) {
  if (!user) return null;
  const { passwordHash, ...safeUser } = user;
  const takedown = activeTakedown("user", safeUser.username);
  if (takedown) {
    return {
      ...safeUser,
      displayName: TAKEDOWN_NOTICE,
      bio: TAKEDOWN_NOTICE,
      avatar: "/assets/paw-logo.jpg",
      takedown: publicTakedown(takedown),
    };
  }
  return safeUser;
}

function createSession(user, req = null) {
  const token = crypto.randomBytes(24).toString("hex");
  const createdAt = now();
  const session = {
    id: randomId("s"),
    token,
    username: user.username,
    userAgent: req?.headers?.["user-agent"] || "",
    ip: req?.socket?.remoteAddress || "",
    createdAt,
    lastSeenAt: createdAt,
    expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
  };
  const store = getStore();
  cleanupSessions(store, user.username);
  const savedSession = store.createSession(session);
  store.trimSessions(user.username, SESSION_MAX_PER_USER);
  return savedSession;
}

function cleanupSessions(store = getStore(), username = "") {
  const current = now();
  store.pruneExpiredSessions(current);
  store.pruneInactiveSessions(new Date(Date.now() - SESSION_IDLE_MS).toISOString());
  if (username) store.trimSessions(username, SESSION_MAX_PER_USER);
  store.trimAllSessions(SESSION_MAX_GLOBAL);
}

function publicSession(session, currentToken = "") {
  return {
    id: session.id,
    username: session.username,
    userAgent: session.userAgent || "未知客户端",
    ip: session.ip || "",
    createdAt: session.createdAt,
    lastSeenAt: session.lastSeenAt || session.createdAt,
    expiresAt: session.expiresAt,
    current: Boolean(currentToken && session.token === currentToken),
  };
}

function parseCookies(req) {
  const cookies = {};
  const header = req?.headers?.cookie || "";
  for (const pair of header.split(";")) {
    const index = pair.indexOf("=");
    if (index === -1) continue;
    const key = pair.slice(0, index).trim();
    const rawValue = pair.slice(index + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(rawValue);
    } catch (error) {
      cookies[key] = rawValue;
    }
  }
  return cookies;
}

function cookieValue(req, name) {
  return parseCookies(req)[name] || "";
}

function serializeCookie(name, value, options = {}) {
  const segments = [`${name}=${encodeURIComponent(value || "")}`];
  if (options.maxAge !== undefined) segments.push(`Max-Age=${Math.max(0, Math.floor(Number(options.maxAge) || 0))}`);
  if (options.path) segments.push(`Path=${options.path}`);
  if (options.httpOnly) segments.push("HttpOnly");
  if (options.secure) segments.push("Secure");
  if (options.sameSite) segments.push(`SameSite=${options.sameSite}`);
  return segments.join("; ");
}

function sessionCookie(session) {
  const expiresAt = new Date(session.expiresAt).getTime();
  const maxAge = Number.isFinite(expiresAt) ? Math.max(0, Math.floor((expiresAt - Date.now()) / 1000)) : Math.floor(SESSION_TTL_MS / 1000);
  return serializeCookie(SESSION_COOKIE_NAME, session.token, {
    httpOnly: true,
    secure: COOKIE_SECURE,
    sameSite: "Lax",
    path: "/",
    maxAge,
  });
}

function clearSessionCookie() {
  return serializeCookie(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    secure: COOKIE_SECURE,
    sameSite: "Lax",
    path: "/",
    maxAge: 0,
  });
}

function createCsrfToken() {
  const issuedAt = Date.now().toString(36);
  const nonce = crypto.randomBytes(18).toString("hex");
  const payload = `${issuedAt}.${nonce}`;
  const signature = crypto.createHmac("sha256", CSRF_SECRET).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

function validCsrfToken(value) {
  const token = String(value || "");
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [issuedAtRaw, nonce, signature] = parts;
  if (!issuedAtRaw || !nonce || !signature) return false;
  const issuedAt = Number.parseInt(issuedAtRaw, 36);
  if (!Number.isFinite(issuedAt) || Date.now() - issuedAt > CSRF_TTL_MS || issuedAt > Date.now() + 60_000) return false;
  const payload = `${issuedAtRaw}.${nonce}`;
  const expected = crypto.createHmac("sha256", CSRF_SECRET).update(payload).digest("base64url");
  const expectedBuffer = Buffer.from(expected);
  const actualBuffer = Buffer.from(signature);
  return expectedBuffer.length === actualBuffer.length && crypto.timingSafeEqual(expectedBuffer, actualBuffer);
}

function csrfCookie(token) {
  return serializeCookie(CSRF_COOKIE_NAME, token, {
    httpOnly: false,
    secure: COOKIE_SECURE,
    sameSite: "Lax",
    path: "/",
    maxAge: Math.floor(CSRF_TTL_MS / 1000),
  });
}

function shouldReturnSessionToken(req) {
  return !IS_PRODUCTION && req?.headers?.["x-zhua-return-token"] === "1";
}

function tokenScope(value) {
  return value === "read" ? "read" : "write";
}

function tokenExpiresAt(value) {
  const text = String(value || "30").trim();
  if (text === "never" || text === "0") return null;
  const days = Number(text);
  if (!Number.isFinite(days) || days < 1) return new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  return new Date(Date.now() + Math.min(Math.floor(days), 365) * 24 * 60 * 60 * 1000).toISOString();
}

function createGitToken(user, name, scope = "write", expiresIn = "30", repositoryIds = []) {
  const token = randomToken("zt");
  const record = {
    id: randomId("gt"),
    username: user.username,
    name: String(name || "Git 访问令牌").trim() || "Git 访问令牌",
    tokenHash: hashPassword(token),
    scope: tokenScope(scope),
    repositoryIds,
    createdAt: now(),
    lastUsedAt: null,
    expiresAt: tokenExpiresAt(expiresIn),
    revokedAt: null,
  };
  return { record: getStore().createGitToken(record), token };
}

function publicGitToken(token) {
  const expired = Boolean(token.expiresAt && new Date(token.expiresAt).getTime() <= Date.now());
  const expiresSoon = Boolean(
    token.expiresAt &&
      !expired &&
      new Date(token.expiresAt).getTime() - Date.now() <= 7 * 24 * 60 * 60 * 1000
  );
  const scopedRepositories = (token.repositoryIds || [])
    .map((repoId) => getStore().getRepositoryById(repoId))
    .filter(Boolean)
    .map((repo) => ({
      id: repo.id,
      owner: repo.owner,
      name: repo.name,
      visibility: repo.visibility,
    }));
  return {
    id: token.id,
    username: token.username,
    name: token.name,
    scope: token.scope || "write",
    repositoryIds: token.repositoryIds || [],
    repositories: scopedRepositories,
    createdAt: token.createdAt,
    lastUsedAt: token.lastUsedAt || null,
    expiresAt: token.expiresAt || null,
    expired,
    expiresSoon,
  };
}

function requestIp(req) {
  return req?.socket?.remoteAddress || "";
}

function requestUserAgent(req) {
  return req?.headers?.["user-agent"] || "";
}

function repoTargetName(repo) {
  return repo ? `${repo.owner}/${repo.name}` : "";
}

function recordAuditLog(options = {}) {
  try {
    const actor = options.actor || options.user?.username || "anonymous";
    const repo = options.repo || null;
    return getStore().createAuditLog({
      id: randomId("al"),
      actor,
      action: options.action,
      scope: options.scope || "system",
      repoId: options.repoId || repo?.id || null,
      targetType: options.targetType || (repo ? "repository" : ""),
      targetId: options.targetId || repo?.id || "",
      targetName: options.targetName || repoTargetName(repo),
      detail: options.detail || "",
      metadata: options.metadata || {},
      ip: requestIp(options.req),
      userAgent: requestUserAgent(options.req),
      createdAt: options.createdAt || now(),
    });
  } catch (error) {
    console.warn(`Audit log write failed: ${error.message}`);
    return null;
  }
}

function publicAuditLog(log) {
  return {
    id: log.id,
    actor: log.actor,
    action: log.action,
    scope: log.scope,
    repoId: log.repoId,
    targetType: log.targetType,
    targetId: log.targetId,
    targetName: log.targetName,
    detail: log.detail,
    metadata: log.metadata || {},
    ip: log.ip,
    userAgent: log.userAgent,
    createdAt: log.createdAt,
  };
}

function normalizeWebhookUrl(value) {
  const text = String(value || "").trim();
  let parsed;
  try {
    parsed = new URL(text);
  } catch (error) {
    throw new Error("Webhook URL 不合法。");
  }
  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new Error("Webhook URL 只支持 http 或 https。");
  }
  return parsed.toString();
}

function normalizeWebhookEvents(value) {
  const events = parseList(value, 10).filter((event) => WEBHOOK_EVENTS.has(event));
  return events.length ? [...new Set(events)] : ["push"];
}

function publicRepositoryWebhook(webhook) {
  return {
    id: webhook.id,
    repoId: webhook.repoId,
    url: webhook.url,
    events: webhook.events || ["push"],
    active: Boolean(webhook.active),
    hasSecret: Boolean(webhook.hasSecret || webhook.secret),
    createdBy: webhook.createdBy,
    createdAt: webhook.createdAt,
    updatedAt: webhook.updatedAt,
    lastDeliveryAt: webhook.lastDeliveryAt || "",
  };
}

function publicWebhookDelivery(delivery) {
  return {
    id: delivery.id,
    webhookId: delivery.webhookId,
    repoId: delivery.repoId,
    event: delivery.event,
    status: delivery.status,
    statusCode: delivery.statusCode,
    responseBody: String(delivery.responseBody || "").slice(0, 500),
    error: String(delivery.error || "").slice(0, 500),
    durationMs: delivery.durationMs || 0,
    createdAt: delivery.createdAt,
    completedAt: delivery.completedAt || "",
  };
}

function canManageOrganization(org, user) {
  return Boolean(user && org && getStore().getOrganizationMember(org.id, user.username)?.role === "owner");
}

function organizationRoleLabel(role) {
  return role === "owner" ? "Owner" : "成员";
}

function publicOrganization(org, user = null) {
  const store = getStore();
  const member = user ? store.getOrganizationMember(org.id, user.username) : null;
  return {
    ...org,
    role: member?.role || "",
    canManage: member?.role === "owner",
    memberCount: store.listOrganizationMembers(org.id).length,
    teamCount: store.listTeams(org.id).length,
  };
}

function publicTeam(team, user = null) {
  const store = getStore();
  const repositories = store
    .listTeamRepositories(team.id)
    .filter((item) => !user || !item.repo || canReadRepo(item.repo, user));
  return {
    ...team,
    members: store.listTeamMembers(team.id),
    repositories,
  };
}

function organizationInvitationOrg(org, viewer = null) {
  return {
    ...publicOrganization(org, viewer),
    canManage: viewer ? canManageOrganization(org, viewer) : false,
  };
}

function publicOrganizationInvitation(invitation, viewer = null) {
  const org = invitation?.orgId ? getStore().getOrganizationById(invitation.orgId) : null;
  return {
    id: invitation.id,
    orgId: invitation.orgId,
    username: invitation.username,
    role: invitation.role,
    invitedBy: invitation.invitedBy,
    status: invitation.status,
    createdAt: invitation.createdAt,
    updatedAt: invitation.updatedAt,
    respondedAt: invitation.respondedAt || "",
    organization: org ? organizationInvitationOrg(org, viewer) : null,
  };
}

function publicNotification(notification) {
  return {
    id: notification.id,
    recipient: notification.recipient,
    actor: notification.actor,
    type: notification.type,
    repoId: notification.repoId,
    subjectType: notification.subjectType,
    subjectId: notification.subjectId,
    subjectNumber: notification.subjectNumber,
    title: notification.title,
    body: notification.body,
    url: notification.url,
    metadata: notification.metadata || {},
    isRead: notification.isRead,
    createdAt: notification.createdAt,
    readAt: notification.readAt,
    archivedAt: notification.archivedAt,
  };
}

function collaboratorInvitationRepo(repo, viewer = null, host = "") {
  const permission = repoPermission(repo, viewer);
  return {
    id: repo.id,
    owner: repo.owner,
    name: repo.name,
    description: repo.description,
    visibility: repo.visibility,
    permission,
    canRead: ["read", "write", "admin"].includes(permission),
    canWrite: ["write", "admin"].includes(permission),
    canAdmin: permission === "admin",
    httpClonePath: repoHttpPath(repo),
    httpCloneUrl: host ? `${host}${repoHttpPath(repo)}` : repoHttpPath(repo),
  };
}

function publicCollaboratorInvitation(invitation, viewer = null, host = "") {
  const repo = invitation?.repoId ? getStore().getRepositoryById(invitation.repoId) : null;
  return {
    id: invitation.id,
    repoId: invitation.repoId,
    username: invitation.username,
    permission: invitation.permission,
    invitedBy: invitation.invitedBy,
    status: invitation.status,
    createdAt: invitation.createdAt,
    updatedAt: invitation.updatedAt,
    respondedAt: invitation.respondedAt || "",
    repo: repo ? collaboratorInvitationRepo(repo, viewer, host) : null,
  };
}

function createCollaboratorInvitationNotification(invitation, repo, actor, event = "invited") {
  const store = getStore();
  const recipient = event === "invited" ? invitation.username : repo.owner;
  const statusLabel = event === "accepted" ? "接受" : event === "declined" ? "拒绝" : "邀请";
  const title =
    event === "invited"
      ? `${actor.username} 邀请你协作 ${repo.owner}/${repo.name}`
      : `${invitation.username} ${statusLabel} ${repo.owner}/${repo.name} 的协作邀请`;
  const body =
    event === "invited"
      ? `权限${invitation.permission === "write" ? "读写" : "只读"}。接受后即可访问这个仓库。`
      : `邀请权限：${invitation.permission === "write" ? "读写" : "只读"}。`;
  return store.createNotification({
    id: randomId("ntf"),
    recipient,
    actor: actor.username,
    type: `collaborator.${event}`,
    repoId: repo.id,
    subjectType: "collaborator_invitation",
    subjectId: invitation.id,
    subjectNumber: null,
    title,
    body,
    url: event === "invited" ? "/settings/notifications" : `${repoPublicPath(repo)}/settings`,
    metadata: {
      invitationId: invitation.id,
      permission: invitation.permission,
      status: invitation.status,
    },
    dedupeKey: `collaborator.${event}:${invitation.id}:${invitation.updatedAt}`,
    createdAt: now(),
  });
}

function createOrganizationInvitationNotification(invitation, org, actor, event = "invited") {
  const store = getStore();
  const recipient = event === "invited" ? invitation.username : invitation.invitedBy;
  const statusLabel = event === "accepted" ? "接受" : event === "declined" ? "拒绝" : "邀请";
  const title =
    event === "invited"
      ? `${actor.username} 邀请你加入组织 ${org.name || org.slug}`
      : `${invitation.username} ${statusLabel}组织 ${org.name || org.slug} 的邀请`;
  const body =
    event === "invited"
      ? `角色${organizationRoleLabel(invitation.role)}。接受后即可查看组织、加入团队并继承团队仓库权限。`
      : `邀请角色：${organizationRoleLabel(invitation.role)}。`;
  return store.createNotification({
    id: randomId("ntf"),
    recipient,
    actor: actor.username,
    type: `organization.${event}`,
    repoId: null,
    subjectType: "organization_invitation",
    subjectId: invitation.id,
    subjectNumber: null,
    title,
    body,
    url: event === "invited" ? "/settings/notifications" : `/orgs/${encodeURIComponent(org.slug)}`,
    metadata: {
      invitationId: invitation.id,
      organization: org.slug,
      role: invitation.role,
      status: invitation.status,
    },
    dedupeKey: `organization.${event}:${invitation.id}:${invitation.updatedAt}`,
    createdAt: now(),
  });
}

function tokenAllows(token, requiredScope = "read") {
  if (!token) return false;
  if (token.revokedAt) return false;
  if (token.expiresAt && new Date(token.expiresAt).getTime() <= Date.now()) return false;
  if (requiredScope === "write" && token.scope !== "write") return false;
  return true;
}

function tokenAllowsRepository(token, repo) {
  const repositoryIds = token?.repositoryIds || [];
  if (!repositoryIds.length) return true;
  return repositoryIds.includes(repo.id);
}

function normalizeGitTokenRepositoryIds(user, body = {}) {
  const mode = String(body.repositoryScope || "all").trim();
  if (mode !== "selected") return [];
  const store = getStore();
  const scope = tokenScope(body.scope);
  const rawIds = Array.isArray(body.repositoryIds)
    ? body.repositoryIds
    : String(body.repositoryIds || "")
        .split(",")
        .map((item) => item.trim());
  const ids = [...new Set(rawIds.map((item) => String(item || "").trim()).filter(Boolean))];
  if (!ids.length) {
    throw new Error("请选择至少一个仓库，或者把仓库范围改为全部。");
  }
  if (ids.length > 20) {
    throw new Error("一个 Git token 最多限定 20 个仓库。");
  }
  for (const repoId of ids) {
    const repo = store.getRepositoryById(repoId);
    if (!repo || !canReadRepo(repo, user)) {
      throw new Error("仓库范围里有当前账号不可读取的仓库。");
    }
    if (scope === "write" && !canWriteRepo(repo, user)) {
      throw new Error("读写 token 只能选择当前账号可写入的仓库。");
    }
  }
  return ids;
}

function verifyGitToken(user, value, requiredScope = "read") {
  const store = getStore();
  for (const token of store.listGitTokens(user.username)) {
    if (!tokenAllows(token, requiredScope)) continue;
    if (token.username !== user.username) continue;
    if (verifyPassword(value, token.tokenHash)) {
      store.updateGitTokenLastUsed(token.id, now());
      return token;
    }
  }
  return null;
}

function userByUsername(db, username) {
  if (!db) return getStore().getUserByUsername(username);
  return (db.users || []).find((user) => user.username.toLowerCase() === String(username || "").toLowerCase());
}

function bearerToken(req) {
  const header = req.headers.authorization || "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : "";
}

function cookieSessionToken(req) {
  return cookieValue(req, SESSION_COOKIE_NAME);
}

function sessionToken(req) {
  return bearerToken(req) || cookieSessionToken(req);
}

function authUser(req) {
  const token = sessionToken(req);
  if (!token) return null;
  const store = getStore();
  const session = store.getSessionByToken(token);
  if (!session) return null;
  if (new Date(session.expiresAt).getTime() <= Date.now()) {
    store.deleteSession(session.id);
    return null;
  }
  const lastSeen = new Date(session.lastSeenAt || session.createdAt).getTime();
  if (!Number.isFinite(lastSeen) || Date.now() - lastSeen >= SESSION_TOUCH_MS) {
    store.updateSessionLastSeen(token, now());
  }
  const currentUser = store.getUserByUsername(session.username);
  if (isSuspendedUser(currentUser)) {
    store.deleteSession(session.id);
    return null;
  }
  return currentUser;
}

function basicGitAuth(req, requiredScope = "read") {
  const header = req.headers.authorization || "";
  const match = header.match(/^Basic\s+(.+)$/i);
  if (!match) return null;

  let decoded = "";
  try {
    decoded = Buffer.from(match[1], "base64").toString("utf8");
  } catch (error) {
    return null;
  }

  const index = decoded.indexOf(":");
  if (index === -1) return null;
  const username = decoded.slice(0, index);
  const passwordOrToken = decoded.slice(index + 1);
  const user = userByUsername(null, username);
  if (!user) return null;
  if (isSuspendedUser(user)) return null;
  if (verifyPassword(passwordOrToken, user.passwordHash)) return { user, method: "password", scope: "write" };
  const gitToken = verifyGitToken(user, passwordOrToken, requiredScope);
  if (gitToken) return { user, method: "token", scope: gitToken.scope, token: gitToken };

  const session = getStore().getSessionByToken(passwordOrToken);
  if (
    session &&
    session.username === user.username &&
    new Date(session.expiresAt).getTime() > Date.now()
  ) {
    return { user, method: "session", scope: "write" };
  }
  return null;
}

function repoPermission(repo, user) {
  if (!repo) return "none";
  if (repo.visibility !== "private") {
    if (!user) return "read";
  } else if (!user) {
    return "none";
  }
  if (user && repo.owner.toLowerCase() === user.username.toLowerCase()) return "admin";
  if (user) {
    const collaborator = getStore().getRepositoryCollaborator(repo.id, user.username);
    const teamPermission = getStore().getBestTeamRepositoryPermission(repo.id, user.username);
    if (collaborator?.permission === "write" || teamPermission === "write") return "write";
    if (collaborator?.permission === "read" || teamPermission === "read") return "read";
  }
  return repo.visibility !== "private" ? "read" : "none";
}

function canReadRepo(repo, user) {
  return ["read", "write", "admin"].includes(repoPermission(repo, user));
}

function canWriteRepo(repo, user) {
  return ["write", "admin"].includes(repoPermission(repo, user));
}

function canAdminRepo(repo, user) {
  return repoPermission(repo, user) === "admin";
}

function usernameKey(value) {
  return String(value || "").trim().toLowerCase();
}

function canEditComment(comment, user) {
  return Boolean(user && comment && !comment.deletedAt && usernameKey(comment.author) === usernameKey(user.username));
}

function canDeleteComment(repo, comment, user) {
  return Boolean(user && comment && !comment.deletedAt && (canEditComment(comment, user) || canWriteRepo(repo, user)));
}

function isAdminUser(user) {
  const role = String(user?.role || "");
  return Boolean(user && (role.includes("维护") || role.toLowerCase().includes("admin")));
}

function isSuspendedUser(user) {
  return String(user?.status || "active") === "suspended";
}

function captchaImageDataUri(left, right) {
  const jitter = Array.from({ length: 4 }, () => crypto.randomInt(-4, 5));
  const lines = Array.from({ length: 4 }, (_, index) => {
    const y = 18 + index * 13 + crypto.randomInt(-5, 6);
    return `<line x1="${crypto.randomInt(6, 28)}" y1="${y}" x2="${crypto.randomInt(125, 158)}" y2="${y + crypto.randomInt(-7, 8)}" stroke="#f2a6bd" stroke-width="2" opacity="0.45"/>`;
  }).join("");
  const dots = Array.from({ length: 18 }, () => {
    return `<circle cx="${crypto.randomInt(8, 160)}" cy="${crypto.randomInt(8, 62)}" r="${crypto.randomInt(1, 3)}" fill="#93a4b8" opacity="0.4"/>`;
  }).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="168" height="70" viewBox="0 0 168 70" role="img" aria-label="captcha">
  <rect width="168" height="70" rx="8" fill="#fff6f8"/>
  ${lines}
  ${dots}
  <text x="26" y="${44 + jitter[0]}" fill="#24292f" font-family="Consolas, Menlo, monospace" font-size="28" font-weight="700" transform="rotate(${jitter[1]} 46 42)">${left}</text>
  <text x="68" y="${44 + jitter[2]}" fill="#d45d80" font-family="Consolas, Menlo, monospace" font-size="26" font-weight="700">+</text>
  <text x="100" y="${44 + jitter[3]}" fill="#24292f" font-family="Consolas, Menlo, monospace" font-size="28" font-weight="700" transform="rotate(${crypto.randomInt(-5, 6)} 118 42)">${right}</text>
  <text x="138" y="44" fill="#6b7280" font-family="Consolas, Menlo, monospace" font-size="24" font-weight="700">?</text>
</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

function createCaptcha(req, kind = "login", username = "") {
  const store = getStore();
  const createdAt = now();
  store.pruneCaptchaChallenges(createdAt);
  const left = 2 + crypto.randomInt(8);
  const right = 2 + crypto.randomInt(8);
  const question = `请计算：${left} + ${right}`;
  const showDebugQuestion = isNonProductionTestRequest(req);
  const challenge = store.createCaptchaChallenge({
    id: randomId("cap"),
    kind,
    question,
    answerHash: hashPassword(String(left + right)),
    ip: requestIp(req),
    username,
    createdAt,
    expiresAt: new Date(Date.now() + CAPTCHA_TTL_MS).toISOString(),
  });
  return {
    id: challenge.id,
    kind: challenge.kind,
    question: showDebugQuestion ? challenge.question : "请输入图中结果",
    image: captchaImageDataUri(left, right),
    expiresAt: challenge.expires_at,
  };
}

function isNonProductionTestRequest(req) {
  return !IS_PRODUCTION && req.headers["x-zhua-test-captcha"] === "1";
}

function verifyCaptcha(body = {}, req, kind = "login") {
  const id = String(body.captchaId || body.captcha_id || "").trim();
  const answer = String(body.captchaAnswer || body.captcha_answer || "").trim();
  if (!id || !answer) {
    throw new Error("请先完成人机验证。");
  }
  const store = getStore();
  const challenge = store.getCaptchaChallenge(id);
  if (!challenge || challenge.kind !== kind || challenge.used_at) {
    throw new Error("人机验证已失效，请刷新后重试。");
  }
  if (new Date(challenge.expires_at).getTime() <= Date.now()) {
    store.markCaptchaUsed(id, now());
    throw new Error("人机验证已过期，请重新获取。");
  }
  store.markCaptchaUsed(id, now());
  if (!verifyPassword(answer, challenge.answer_hash)) {
    throw new Error("人机验证答案不正确。");
  }
  return true;
}

function normalizePhone(value) {
  const phone = String(value || "").replace(/[\s-]/g, "").trim();
  if (!/^\+?[0-9]{6,20}$/.test(phone)) {
    throw new Error("手机号格式不正确。");
  }
  return phone;
}

function normalizeSmsPurpose(value) {
  const purpose = String(value || "login")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "")
    .slice(0, 40);
  return purpose || "login";
}

function maskPhone(phone) {
  const value = String(phone || "");
  if (value.length <= 7) return value.replace(/\d(?=\d{2})/g, "*");
  return `${value.slice(0, 3)}****${value.slice(-4)}`;
}

function generateSmsCode() {
  const digits = Math.min(Math.max(SMS_CODE_DIGITS, 4), 8);
  return String(crypto.randomInt(10 ** digits)).padStart(digits, "0");
}

function sendSmsCode({ code }) {
  return {
    provider: "local_dry_run",
    status: "accepted",
    devCode: IS_PRODUCTION ? "" : code,
  };
}

function verifySmsCode(body = {}, req, purpose = "login") {
  const phone = normalizePhone(body.phone);
  const code = String(body.smsCode || body.sms_code || "").replace(/\s/g, "");
  if (!code) {
    throw new Error("请输入短信验证码。");
  }
  if (!/^[0-9]{4,8}$/.test(code)) {
    throw new Error("短信验证码格式不正确。");
  }

  const store = getStore();
  const verifiedAt = now();
  const normalizedPurpose = normalizeSmsPurpose(purpose);
  store.pruneSmsCodes(verifiedAt);
  const record = store.getLatestSmsCode(phone, normalizedPurpose);
  if (!record) {
    throw new Error("短信验证码已失效，请重新获取。");
  }
  if (new Date(record.expires_at).getTime() <= Date.now()) {
    store.markSmsCodeUsed(record.id, verifiedAt);
    throw new Error("短信验证码已过期，请重新获取。");
  }
  store.markSmsCodeUsed(record.id, verifiedAt);
  if (!verifyPassword(code, record.code_hash)) {
    throw new Error("短信验证码不正确，请重新获取后再试。");
  }
  return phone;
}

function evaluateSmsBudget(phone, ip) {
  const store = getStore();
  const windowStart = new Date(Date.now() - SMS_WINDOW_MS).toISOString();
  const dayStart = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const budgetOptions = { status: "accepted", excludeReason: "test_budget_bypass" };
  const phoneWindow = store.countSmsAttempts({ ...budgetOptions, phone, since: windowStart });
  const ipWindow = store.countSmsAttempts({ ...budgetOptions, ip, since: windowStart });
  const phoneDaily = store.countSmsAttempts({ ...budgetOptions, phone, since: dayStart });
  const globalDaily = store.countSmsAttempts({ ...budgetOptions, since: dayStart });
  const checks = [
    { ok: phoneWindow < SMS_PHONE_WINDOW_LIMIT, reason: "same_phone_window", current: phoneWindow, limit: SMS_PHONE_WINDOW_LIMIT },
    { ok: ipWindow < SMS_IP_WINDOW_LIMIT, reason: "same_ip_window", current: ipWindow, limit: SMS_IP_WINDOW_LIMIT },
    { ok: phoneDaily < SMS_PHONE_DAILY_LIMIT, reason: "same_phone_daily", current: phoneDaily, limit: SMS_PHONE_DAILY_LIMIT },
    { ok: globalDaily < SMS_GLOBAL_DAILY_LIMIT, reason: "global_daily_budget", current: globalDaily, limit: SMS_GLOBAL_DAILY_LIMIT },
  ];
  return checks.find((check) => !check.ok) || { ok: true, reason: "", current: 0, limit: 0 };
}

function abuseBucketKey(req, scope, actor = "") {
  return `${scope}:${requestIp(req)}:${String(actor || "").toLowerCase().slice(0, 120)}`;
}

function evaluateAbuseBudget(req, scope, limit, actor = "", windowMs = ABUSE_WINDOW_MS) {
  const key = abuseBucketKey(req, scope, actor);
  const nowMs = Date.now();
  const windowStart = nowMs - windowMs;
  const hits = (abuseBuckets.get(key) || []).filter((timestamp) => timestamp > windowStart);
  hits.push(nowMs);
  abuseBuckets.set(key, hits);
  if (abuseBuckets.size > 5000) {
    for (const [bucketKey, bucketHits] of abuseBuckets.entries()) {
      const liveHits = bucketHits.filter((timestamp) => timestamp > windowStart);
      if (liveHits.length) abuseBuckets.set(bucketKey, liveHits);
      else abuseBuckets.delete(bucketKey);
    }
  }
  return { ok: hits.length <= limit, current: hits.length, limit, scope, windowMs };
}

function enforceAbuseBudget(req, res, { scope, limit, actor = "", detail = "接口触发高频限制" }) {
  const budget = evaluateAbuseBudget(req, scope, limit, actor);
  if (budget.ok) return true;
  const metadata = { ...budget, ip: requestIp(req), actor: actor || "anonymous" };
  writeLog("warn", "security.rate_limited", metadata);
  recordAuditLog({
    req,
    actor: actor || "anonymous",
    action: "security.rate_limited",
    scope: "security",
    targetType: "abuse_budget",
    targetName: scope,
    detail,
    metadata,
  });
  sendError(res, 429, "操作过于频繁，请稍后再试。");
  return false;
}

function textHasImageReference(text) {
  const source = String(text || "");
  return /!\[[^\]]*]\(/.test(source) || /<\s*img\b/i.test(source) || /data:image\//i.test(source) || /\.(png|jpe?g|gif|webp|svg)(\?|#|\s|$)/i.test(source);
}

function plainText(value, maxLength = 4000) {
  return String(value || "").replace(/\r\n/g, "\n").trim().slice(0, maxLength);
}

function safeAvatarValue(value) {
  const avatar = plainText(value, 500);
  if (!avatar) return "";
  if (/[\r\n<>]/.test(avatar) || /^(?:data|javascript|vbscript|file):/i.test(avatar)) {
    throw new Error("头像地址不安全，请使用 http(s) 或站内资源地址。");
  }
  if (avatar.startsWith("/assets/") || avatar.startsWith("/uploads/avatars/")) {
    if (avatar.includes("..")) throw new Error("头像地址不安全，请使用站内资源地址。");
    return avatar;
  }
  let parsed;
  try {
    parsed = new URL(avatar);
  } catch (error) {
    throw new Error("头像地址必须是 http(s) 或 /assets/ 开头的站内资源。");
  }
  if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) {
    throw new Error("头像地址不安全，请使用普通 http(s) 图片地址。");
  }
  return avatar;
}

function profileAvatarExtension(contentType) {
  return PROFILE_AVATAR_TYPES.get(String(contentType || "").toLowerCase()) || "";
}

function profileAvatarUploadTypeFromFilename(fileName) {
  const normalized = String(fileName || "").trim().toLowerCase();
  if (!normalized) return "";
  for (const [contentType, extension] of PROFILE_AVATAR_TYPES.entries()) {
    if (normalized.endsWith(extension)) return contentType;
  }
  return "";
}

function saveUploadedAvatar(user, buffer, extension) {
  ensureDir(PROFILE_AVATAR_UPLOAD_DIR);
  const safeUser = normalizeSlug(user.username || "user") || "user";
  const fileName = `${safeUser}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}${extension}`;
  const targetPath = path.join(PROFILE_AVATAR_UPLOAD_DIR, fileName);
  fs.writeFileSync(targetPath, buffer);
  return `/uploads/avatars/${fileName}`;
}

function suspiciousTextReason(text) {
  const source = String(text || "");
  const compact = source.replace(/\s+/g, "");
  const links = source.match(/https?:\/\/|www\.|(?:^|[\s(])[a-z0-9.-]+\.(?:com|cn|net|org|io|dev|top|xyz)(?:[\/\s)]|$)/gi) || [];
  if (links.length > SPAM_LINK_LIMIT) return "链接过多";
  if (compact.length > 80 && /(.)(?:\1){18,}/u.test(compact)) return "重复字符过多";
  const keywords = source.match(/微信|薇信|VX|QQ|telegram|电报|加群|兼职|刷单|返利|推广|代发|彩票|博彩|赌博/gi) || [];
  if (keywords.length >= SPAM_KEYWORD_LIMIT) return "疑似广告关键词过多";
  return "";
}

function rejectSuspiciousText(res, text, label = "内容") {
  const reason = suspiciousTextReason(text);
  if (!reason) return false;
  sendError(res, 400, `${label}疑似广告或灌水（${reason}），请调整后再提交。`);
  return true;
}

function limitedPlainText(value, maxLength, label = "内容") {
  const text = String(value || "").replace(/\r\n/g, "\n").trim();
  if (text.length > maxLength) {
    throw new Error(`${label}最多 ${maxLength} 个字符。`);
  }
  return text;
}

function marketplaceSlug(value) {
  const slug = String(value || "").trim();
  if (!slug) return "";
  if (slug.length > MARKETPLACE_SLUG_LIMIT) {
    throw new Error(`短链接最多 ${MARKETPLACE_SLUG_LIMIT} 个字符。`);
  }
  return normalizeSlug(slug);
}

function assetType(value) {
  return value === "agent" ? "agent" : "skill";
}

const MARKETPLACE_PERMISSION_SET = new Set(["file.read", "file.write", "network", "shell", "browser", "clipboard", "secrets"]);
const MARKETPLACE_COMPATIBILITY_SET = new Set(["openclaw", "codex", "mcp", "node", "python", "browser", "windows", "macos", "linux"]);
const DANGEROUS_MARKETPLACE_PATTERNS = [
  { pattern: /\brm\s+-rf\b/i, reason: "包含强制删除命令", score: 45, block: true },
  { pattern: /\bdel\s+\/[sq]\b/i, reason: "包含 Windows 强制删除命令", score: 40, block: true },
  { pattern: /\bcurl\b[\s\S]{0,80}\|\s*(sh|bash|powershell|pwsh)\b/i, reason: "下载远程脚本后直接执行", score: 50, block: true },
  { pattern: /\bwget\b[\s\S]{0,80}\|\s*(sh|bash|powershell|pwsh)\b/i, reason: "下载远程脚本后直接执行", score: 50, block: true },
  { pattern: /\b(eval|Function)\s*\(/i, reason: "包含动态执行代码", score: 25 },
  { pattern: /\bprocess\.env\b[\s\S]{0,120}\b(fetch|axios|request|http|https)\b/i, reason: "疑似上传环境变量", score: 45, block: true },
  { pattern: /(\.ssh|id_rsa|\.aws|\.npmrc|\.env)/i, reason: "读取敏感配置路径", score: 30 },
  { pattern: /(base64|atob|fromCharCode)[\s\S]{0,120}(eval|Function|spawn|exec)/i, reason: "疑似混淆后执行代码", score: 35 },
];

function parseMarketplaceManifestInput(body, fallback) {
  const raw = Object.hasOwn(body, "manifest")
    ? body.manifest
    : Object.hasOwn(body, "manifestText")
      ? body.manifestText
      : null;
  if (raw && typeof raw === "object" && !Array.isArray(raw)) return raw;
  if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
    } catch (error) {
      throw new Error("skill.json 不是合法 JSON。");
    }
  }
  const compatibilityText = String(fallback.compatibility || "").toLowerCase();
  const fallbackCompatibility = [];
  if (compatibilityText.includes("openclaw")) fallbackCompatibility.push("openclaw");
  if (compatibilityText.includes("codex")) fallbackCompatibility.push("codex");
  if (compatibilityText.includes("mcp")) fallbackCompatibility.push("mcp");
  if (compatibilityText.includes("node")) fallbackCompatibility.push("node");
  if (compatibilityText.includes("python")) fallbackCompatibility.push("python");
  if (compatibilityText.includes("browser") || compatibilityText.includes("浏览器")) fallbackCompatibility.push("browser");
  if (compatibilityText.includes("windows")) fallbackCompatibility.push("windows");
  if (compatibilityText.includes("mac")) fallbackCompatibility.push("macos");
  if (compatibilityText.includes("linux")) fallbackCompatibility.push("linux");
  return {
    name: fallback.slug || slugFromText(fallback.title, fallback.type),
    version: "1.0.0",
    type: fallback.type,
    description: fallback.summary,
    entry: "index.js",
    permissions: [],
    compatibility: fallbackCompatibility.length ? [...new Set(fallbackCompatibility)] : ["codex"],
    license: "MIT",
    displayName: fallback.title,
    tags: fallback.riskFlags || [],
  };
}

function validateMarketplaceManifest(manifest, expectedType) {
  const errors = [];
  const normalized = {
    name: String(manifest.name || "").trim(),
    version: String(manifest.version || "").trim(),
    type: assetType(manifest.type || expectedType),
    description: String(manifest.description || "").trim(),
    entry: String(manifest.entry || "").trim(),
    permissions: Array.isArray(manifest.permissions) ? manifest.permissions.map((item) => String(item || "").trim()).filter(Boolean) : [],
    compatibility: Array.isArray(manifest.compatibility) ? manifest.compatibility.map((item) => String(item || "").trim()).filter(Boolean) : [],
    license: String(manifest.license || "").trim(),
  };
  for (const key of ["name", "version", "type", "description", "entry", "license"]) {
    if (!normalized[key]) errors.push(`${key} 不能为空`);
  }
  if (!/^[a-z0-9][a-z0-9._-]{1,63}$/i.test(normalized.name)) {
    errors.push("name 只能包含字母、数字、点、下划线和短横线，长度 2-64。");
  }
  if (!/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(normalized.version)) {
    errors.push("version 必须符合 semver，例如 1.0.0。");
  }
  if (normalized.type !== expectedType) errors.push(`type 必须是 ${expectedType}。`);
  if (!Array.isArray(manifest.permissions)) errors.push("permissions 必须显式声明；没有权限也请填写 []。");
  for (const permission of normalized.permissions) {
    if (!MARKETPLACE_PERMISSION_SET.has(permission)) errors.push(`permissions 不支持 ${permission}。`);
  }
  if (!normalized.compatibility.length) errors.push("compatibility 至少声明一个兼容环境。");
  for (const compatibility of normalized.compatibility) {
    if (!MARKETPLACE_COMPATIBILITY_SET.has(compatibility.toLowerCase())) {
      errors.push(`compatibility 不支持 ${compatibility}。`);
    }
  }
  if (normalized.entry.includes("..") || path.isAbsolute(normalized.entry) || /[<>:"|?*]/.test(normalized.entry)) {
    errors.push("entry 必须是包内相对路径。");
  }
  if (errors.length) throw new Error(`skill.json 校验失败：${errors.join("；")}`);
  return {
    ...manifest,
    ...normalized,
    permissions: [...new Set(normalized.permissions)],
    compatibility: [...new Set(normalized.compatibility.map((item) => item.toLowerCase()))],
  };
}

function scanMarketplaceAsset({ manifest, title, summary, body, installText, runExample, compatibility, riskFlags }) {
  const source = [JSON.stringify(manifest), title, summary, body, installText, runExample, compatibility, ...(riskFlags || [])].join("\n");
  const findings = [];
  let score = 0;
  let blocked = false;
  for (const item of DANGEROUS_MARKETPLACE_PATTERNS) {
    if (item.pattern.test(source)) {
      findings.push(item.reason);
      score += item.score;
      if (item.block) blocked = true;
    }
  }
  const dangerousPermissions = (manifest.permissions || []).filter((permission) => ["file.write", "shell", "secrets"].includes(permission));
  if (dangerousPermissions.length) {
    findings.push(`申请高危权限：${dangerousPermissions.join("、")}`);
    score += dangerousPermissions.length * 15;
  }
  if ((manifest.permissions || []).includes("network")) score += 8;
  score = Math.min(100, score);
  const status = blocked ? "blocked" : score >= 40 ? "review" : "passed";
  return {
    status,
    score,
    report: {
      findings,
      permissions: manifest.permissions || [],
      dangerousPermissions,
      scannedAt: now(),
    },
  };
}

function marketplaceChecksum(manifest, bodyText) {
  return crypto
    .createHash("sha256")
    .update(JSON.stringify(manifest))
    .update("\n")
    .update(String(bodyText || ""))
    .digest("hex");
}

function slugFromText(value, fallbackPrefix = "asset") {
  const source = String(value || "")
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return source || `${fallbackPrefix}-${crypto.randomBytes(3).toString("hex")}`;
}

function uniqueMarketplaceSlug(store, desired, excludeId = "") {
  const base = normalizeSlug(desired || `asset-${crypto.randomBytes(3).toString("hex")}`).slice(0, MARKETPLACE_SLUG_LIMIT);
  let slug = base;
  for (let index = 2; index <= 100; index += 1) {
    const existing = store.getMarketplaceAssetBySlug(slug);
    if (!existing || existing.id === excludeId) return slug;
    slug = `${base}-${index}`;
  }
  throw new Error("短链接已被占用，请换一个。");
}

function canReviewContent(user) {
  return isAdminUser(user);
}

function canManageAssetGroup(group, user) {
  return Boolean(user && group && (isAdminUser(user) || usernameKey(group.leader) === usernameKey(user.username)));
}

function canManageMarketplaceAsset(asset, user) {
  if (!user || !asset) return false;
  if (canReviewContent(user)) return true;
  if (asset.ownerType === "group" && asset.groupId) {
    const group = getStore().getAssetGroupById(asset.groupId);
    if (!group) return false;
    const member = getStore().getAssetGroupMember(asset.groupId, user.username);
    return Boolean(
      canManageAssetGroup(group, user) ||
        (member && usernameKey(asset.author) === usernameKey(user.username))
    );
  }
  return usernameKey(asset.ownerUsername || asset.author) === usernameKey(user.username);
}

function canEditMarketplaceAsset(asset, user) {
  return canManageMarketplaceAsset(asset, user);
}

function canViewMarketplaceAsset(asset, user) {
  if (!asset) return false;
  return asset.status === "approved" || canEditMarketplaceAsset(asset, user) || canReviewContent(user);
}

function publicAssetGroup(group, viewer = null) {
  if (!group) return null;
  const store = getStore();
  const members = store.listAssetGroupMembers(group.id);
  return {
    ...group,
    members,
    memberCount: members.length,
    canManage: canManageAssetGroup(group, viewer),
  };
}

function publicMarketplaceAsset(asset, viewer = null, options = {}) {
  if (!asset) return null;
  const store = getStore();
  const takedown = activeTakedown("skill_agent", asset.id);
  if (takedown && !canReviewContent(viewer)) {
    return {
      ...asset,
      title: TAKEDOWN_NOTICE,
      summary: "",
      body: "",
      owner: { type: asset.ownerType, username: asset.ownerUsername || asset.author },
      favorited: viewer ? store.isMarketplaceAssetFavorited(asset.id, viewer.username) : false,
      canEdit: false,
      canReview: false,
      comments: options.includeComments ? [] : undefined,
      versions: options.includeVersions ? [] : undefined,
      takedown: publicTakedown(takedown),
    };
  }
  const comments = options.includeComments
    ? store
        .listMarketplaceAssetComments(asset.id, canEditMarketplaceAsset(asset, viewer) || canReviewContent(viewer) ? {} : { status: "approved" })
        .map((comment) => {
          const commentTakedown = activeTakedown("skill_agent_comment", comment.id);
          return {
            ...comment,
            body: commentTakedown && !canReviewContent(viewer) ? "" : comment.body,
            canEdit: canReviewContent(viewer) || usernameKey(comment.author) === usernameKey(viewer?.username),
            takedown: commentTakedown ? publicTakedown(commentTakedown) : null,
          };
        })
    : undefined;
  const group = asset.groupId ? store.getAssetGroupById(asset.groupId) : null;
  return {
    ...asset,
    body: options.includeBody ? asset.body : "",
    owner: asset.ownerType === "group" ? publicAssetGroup(group, viewer) : { type: "user", username: asset.ownerUsername || asset.author },
    favorited: viewer ? store.isMarketplaceAssetFavorited(asset.id, viewer.username) : false,
    userRating: viewer ? store.getMarketplaceAssetRating(asset.id, viewer.username) : null,
    canEdit: canEditMarketplaceAsset(asset, viewer),
    canReview: canReviewContent(viewer),
    comments,
    versions: options.includeVersions ? store.listMarketplaceAssetVersions(asset.id) : undefined,
  };
}

function createModerationEntry(subjectType, subjectId, fieldName, author, contentText) {
  return getStore().createModerationRecord({
    id: randomId("mod"),
    subjectType,
    subjectId,
    fieldName,
    author,
    contentText,
    status: "pending",
    createdAt: now(),
    updatedAt: now(),
  });
}

function moderationTargetForRecord(record) {
  if (!record) return null;
  if (record.subjectType === "user_profile") return { targetType: "user", targetId: record.subjectId };
  if (record.subjectType === "marketplace_asset") return { targetType: "skill_agent", targetId: record.subjectId };
  if (record.subjectType === "marketplace_comment") {
    const [, commentId] = String(record.subjectId || "").split(":");
    return commentId ? { targetType: "skill_agent_comment", targetId: commentId } : null;
  }
  return null;
}

function applyModerationDecision(record, decision, reviewer, rejectReason = "") {
  const store = getStore();
  const status = MODERATION_STATUSES.has(decision) ? decision : decision === "approved" ? "approved" : "rejected";
  const reviewedAt = now();
  const reason = ["rejected", "hidden", "takedown"].includes(status) ? rejectReason : "";
  const updatedRecord = store.updateModerationRecord(record.id, {
    status,
    reviewedBy: reviewer.username,
    reviewedAt,
    rejectReason: reason,
    updatedAt: reviewedAt,
  });
  if (record.subjectType === "marketplace_asset") {
    store.updateMarketplaceAsset(record.subjectId, {
      status,
      reviewedBy: reviewer.username,
      reviewedAt,
      rejectReason: reason,
      updatedAt: reviewedAt,
    });
  }
  if (record.subjectType === "marketplace_comment") {
    const [assetId, commentId] = String(record.subjectId || "").split(":");
    if (assetId && commentId) {
      store.updateMarketplaceAssetComment(assetId, commentId, {
        status,
        reviewedBy: reviewer.username,
        reviewedAt,
        rejectReason: reason,
        updatedAt: reviewedAt,
      });
    }
  }
  if (status === "takedown") {
    const target = moderationTargetForRecord(record);
    if (target && !store.getActiveTakedown(target.targetType, target.targetId)) {
      store.createTakedown({
        id: randomId("td"),
        targetType: target.targetType,
        targetId: target.targetId,
        reason: reason || "审核处理下架",
        status: "active",
        createdBy: reviewer.username,
        createdAt: reviewedAt,
      });
    }
  }
  if (record.subjectType === "user_profile" && status === "approved") {
    const profileUser = store.getUserByUsername(record.subjectId);
    if (profileUser && ["displayName", "bio", "avatar"].includes(record.fieldName)) {
      store.upsertUser({
        ...profileUser,
        [record.fieldName]: record.contentText,
        passwordHash: profileUser.passwordHash,
      });
    }
  }
  return updatedRecord;
}

function moderationAdminMeta(store) {
  return {
    version: "v0.1.0",
    operatingLines: [
      { key: "product", title: "产品运营", text: "发布节奏、内容入口、榜单和新用户引导按版本维护。" },
      { key: "safety", title: "内容审核", text: "用户资料、Skill、Agent、评论、举报和下架进入同一套状态机。" },
      { key: "technical", title: "技术维护", text: "SQLite 迁移、备份、日志、Git hook 和检查脚本一起纳入发布流程。" },
    ],
    statuses: MODERATION_STATUS_META,
    subjectTypes: MODERATION_SUBJECT_META,
    rejectionReasons: MODERATION_REJECTION_REASONS,
    summary: store.getModerationSummary(),
    releaseChecks: ["npm run check", "npm run db:check", "npm run db:integrity", "npm run api:smoke", "npm run browser:check"],
  };
}

function publicModerationRecord(record) {
  return {
    ...record,
    contentText: notificationSnippet(record.contentText, ""),
  };
}

function publicModerationReport(report) {
  return {
    id: report.id,
    reporter: report.reporter || "",
    targetType: report.targetType,
    targetId: report.targetId,
    reason: report.reason,
    detail: report.detail,
    status: report.status,
    handledBy: report.handledBy || "",
    handledAt: report.handledAt || "",
    createdAt: report.createdAt,
  };
}

function publicTakedown(takedown) {
  if (!takedown) return null;
  return {
    id: takedown.id,
    targetType: takedown.targetType,
    targetId: takedown.targetId,
    reason: takedown.reason,
    status: takedown.status,
    createdBy: takedown.createdBy,
    createdAt: takedown.createdAt,
    liftedBy: takedown.liftedBy || "",
    liftedAt: takedown.liftedAt || "",
    notice: TAKEDOWN_NOTICE,
  };
}

function activeTakedown(targetType, targetId) {
  if (!targetType || !targetId) return null;
  return getStore().getActiveTakedown(targetType, String(targetId));
}

function redactCommentForTakedown(comment, targetType) {
  const takedown = activeTakedown(targetType, comment.id);
  if (!takedown) return comment;
  return {
    ...comment,
    body: "",
    takedown: publicTakedown(takedown),
  };
}

function redactIssueForTakedown(issue, user = null) {
  const takedown = activeTakedown("issue", issue.id);
  const comments = (issue.comments || []).map((comment) => redactCommentForTakedown(comment, "issue_comment"));
  if (!takedown) {
    return {
      ...issue,
      comments,
      subscription: issueSubscriptionSummary(issue, user),
    };
  }
  return {
    ...issue,
    title: TAKEDOWN_NOTICE,
    labels: [],
    assignees: [],
    comments: [],
    takedown: publicTakedown(takedown),
    subscription: issueSubscriptionSummary(issue, user),
  };
}

function redactPullRequestForTakedown(viewer, repo, pullRequest, includeDetails = false) {
  const takedown = activeTakedown("pull", pullRequest.id);
  if (!takedown) return pullRequestSummary(viewer, repo, pullRequest, includeDetails);
  return {
    ...pullRequest,
    title: TAKEDOWN_NOTICE,
    body: "",
    comments: [],
    linkedIssues: [],
    reviews: [],
    lineComments: [],
    mergeState: "closed",
    mergeStateLabel: TAKEDOWN_NOTICE,
    commentCount: 0,
    reviewSummary: { approved: 0, changesRequested: 0, commented: 0 },
    subscription: pullRequestSubscriptionSummary(pullRequest, viewer),
    conflicts: null,
    compare: null,
    takedown: publicTakedown(takedown),
  };
}

function redactRepoForTakedown(repo, summary) {
  const takedown = activeTakedown("repository", repo.id);
  if (!takedown) return summary;
  return {
    ...summary,
    description: TAKEDOWN_NOTICE,
    topics: [],
    readme: "",
    takedown: publicTakedown(takedown),
  };
}

function fileTakedownId(repoId, filePath) {
  return `${repoId}:${String(filePath || "").replace(/\\/g, "/")}`;
}

function filterSearchResultsForTakedowns(results = []) {
  const store = getStore();
  return results.filter((result) => {
    if (activeTakedown("repository", result.repoId)) return false;
    if (result.type === "code" && activeTakedown("file", fileTakedownId(result.repoId, result.path))) return false;
    if (result.type === "issue") {
      const repo = store.getRepositoryById(result.repoId);
      const match = String(result.path || "").match(/^#(\d+)/);
      const issue = repo && match ? store.getIssue(repo.id, Number(match[1])) : null;
      return !issue || !activeTakedown("issue", issue.id);
    }
    if (result.type === "pull") {
      const repo = store.getRepositoryById(result.repoId);
      const match = String(result.path || "").match(/^#(\d+)/);
      const pullRequest = repo && match ? store.getPullRequest(repo.id, Number(match[1])) : null;
      return !pullRequest || !activeTakedown("pull", pullRequest.id);
    }
    return true;
  });
}

function sshFingerprint(publicKey) {
  const parts = String(publicKey || "").trim().split(/\s+/);
  const normalized = parts.length >= 2 ? `${parts[0]} ${parts[1]}` : parts.join(" ");
  return `SHA256:${crypto.createHash("sha256").update(normalized).digest("base64").replace(/=+$/g, "")}`;
}

function safeTagName(value) {
  const tag = String(value || "").trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9._/-]{0,127}$/.test(tag) || tag.includes("..") || tag.endsWith("/") || tag.includes("//")) {
    throw new Error("标签名不合法。");
  }
  return tag;
}

function extractMentions(text) {
  const mentions = new Set();
  const source = String(text || "");
  for (const match of source.matchAll(/(^|[^\w.-])@([A-Za-z0-9][A-Za-z0-9._-]{0,38})/g)) {
    mentions.add(match[2].toLowerCase());
  }
  return [...mentions];
}

function notificationSnippet(text, fallback = "") {
  const compact = String(text || fallback || "").replace(/\s+/g, " ").trim();
  return compact.length > 160 ? `${compact.slice(0, 157)}...` : compact;
}

const notificationPreferenceGroups = [
  {
    key: "mentions",
    label: "@ 提及",
    description: "别人用 @用户名 提到你时提醒。",
    types: ["issue.mention", "pull.mention"],
  },
  {
    key: "issue_comments",
    label: "Issue 评论",
    description: "你订阅的 Issue 有新评论时提醒。",
    types: ["issue.comment"],
  },
  {
    key: "issue_status",
    label: "Issue 状态变化",
    description: "你订阅的 Issue 被关闭、重开时提醒。",
    types: ["issue.closed", "issue.open"],
  },
  {
    key: "pull_comments",
    label: "PR 评论",
    description: "你订阅的合并请求有普通评论或行评论时提醒。",
    types: ["pull.comment", "pull.line_comment"],
  },
  {
    key: "pull_reviews",
    label: "PR 审阅",
    description: "你订阅的合并请求收到批准、请求修改或审阅评论时提醒。",
    types: ["pull.review"],
  },
  {
    key: "pull_merges",
    label: "PR 合并",
    description: "你订阅的合并请求被合并时提醒。",
    types: ["pull.merged"],
  },
  {
    key: "new_threads",
    label: "新建议题 / PR",
    description: "仓库里出现新 Issue 或合并请求时提醒。",
    types: ["issue.opened", "pull.opened"],
  },
];

const participatingOnlyPreferenceKey = "participating_only";
const threadParticipantReasons = new Set(["author", "assignee", "participant", "reviewer", "manual"]);
const notificationPreferenceKeys = new Set(notificationPreferenceGroups.map((group) => group.key));
const notificationTypePreferenceMap = new Map(
  notificationPreferenceGroups.flatMap((group) => group.types.map((type) => [type, group.key]))
);

function notificationPreferenceCategory(type) {
  return notificationTypePreferenceMap.get(type) || "";
}

function publicNotificationPreference(group, stored = null) {
  return {
    key: group.key,
    label: group.label,
    description: group.description,
    types: group.types,
    enabled: stored ? stored.enabled : true,
    updatedAt: stored?.updatedAt || "",
  };
}

function userNotificationPreferences(username) {
  const stored = new Map(getStore().listNotificationPreferences(username).map((preference) => [preference.category, preference]));
  return notificationPreferenceGroups.map((group) => publicNotificationPreference(group, stored.get(group.key)));
}

function publicParticipatingOnlyPreference(username) {
  const stored = getStore().getNotificationPreference(username, participatingOnlyPreferenceKey);
  return {
    key: participatingOnlyPreferenceKey,
    label: "只接收我参与过的线程",
    description: "开启后，订阅通知只保留你创建、负责、评论、审阅或手动订阅过的 Issue / PR；@ 提及仍会提醒。",
    enabled: stored ? stored.enabled : false,
    updatedAt: stored?.updatedAt || "",
  };
}

function publicMutedRepository(item) {
  return {
    repoId: item.repoId,
    mutedAt: item.mutedAt,
    repo: item.repo,
  };
}

function notificationPreferencePayload(username, viewer = null) {
  const mutedRepositories = getStore()
    .listRepositoryNotificationMutes(username)
    .filter((item) => item.repo && canReadRepo(item.repo, viewer))
    .map(publicMutedRepository);
  return {
    preferences: userNotificationPreferences(username),
    participatingOnly: publicParticipatingOnlyPreference(username),
    mutedRepositories,
  };
}

function parseNotificationPreferenceUpdates(body = {}) {
  const source = body.preferences && typeof body.preferences === "object" && !Array.isArray(body.preferences)
    ? body.preferences
    : body;
  const updates = {};
  for (const [key, value] of Object.entries(source || {})) {
    if (!notificationPreferenceKeys.has(key)) continue;
    updates[key] = Boolean(value);
  }
  const hasParticipatingOnly = Object.hasOwn(body, "participatingOnly");
  if (hasParticipatingOnly) {
    updates[participatingOnlyPreferenceKey] = Boolean(body.participatingOnly);
  }
  return updates;
}

function isMentionNotification(type) {
  return type === "issue.mention" || type === "pull.mention";
}

function hasParticipatedInNotificationSubject(recipient, options = {}) {
  const store = getStore();
  let subscription = null;
  if (options.subjectType === "issue" && options.subjectId) {
    subscription = store.getIssueSubscription(options.subjectId, recipient);
  } else if (options.subjectType === "pull" && options.subjectId) {
    subscription = store.getPullRequestSubscription(options.subjectId, recipient);
  }
  return Boolean(subscription && threadParticipantReasons.has(subscription.reason));
}

function shouldCreateNotificationForRecipient(recipient, options = {}) {
  const store = getStore();
  if (options.repo?.id && store.isRepositoryNotificationMuted(recipient, options.repo.id)) return false;

  const category = notificationPreferenceCategory(options.type);
  if (category && !store.isNotificationCategoryEnabled(recipient, category, true)) return false;

  if (isMentionNotification(options.type)) return true;
  if (store.isNotificationCategoryEnabled(recipient, participatingOnlyPreferenceKey, false)) {
    return hasParticipatedInNotificationSubject(recipient, options);
  }
  return true;
}

function issuePublicPath(repo, issue) {
  return `${repoPublicPath(repo)}/issues/${issue.number}`;
}

function pullRequestPublicPath(repo, pullRequest) {
  return `${repoPublicPath(repo)}/pulls/${pullRequest.number}`;
}

function resolveNotificationRecipients(repo, actor, candidates = [], skip = new Set()) {
  const store = getStore();
  const actorKey = usernameKey(actor?.username || actor);
  const resolved = [];
  const seen = new Set();
  for (const candidate of candidates) {
    const key = usernameKey(candidate);
    if (!key || seen.has(key) || key === actorKey || skip.has(key)) continue;
    const user = store.getUserByUsername(key);
    if (!user || !canReadRepo(repo, user)) continue;
    seen.add(key);
    resolved.push(user.username);
  }
  return resolved;
}

function createEventNotifications(options = {}) {
  const store = getStore();
  const recipients = resolveNotificationRecipients(options.repo, options.actor, options.recipients, options.skip || new Set());
  const notified = new Set();
  for (const recipient of recipients) {
    const key = usernameKey(recipient);
    if (!shouldCreateNotificationForRecipient(recipient, options)) continue;
    try {
      const notification = store.createNotification({
        id: randomId("ntf"),
        recipient,
        actor: options.actor?.username || options.actor || "",
        type: options.type,
        repoId: options.repo?.id || null,
        subjectType: options.subjectType,
        subjectId: options.subjectId,
        subjectNumber: options.subjectNumber,
        title: options.title,
        body: options.body || "",
        url: options.url || "",
        metadata: options.metadata || {},
        dedupeKey: options.dedupeKey,
        createdAt: options.createdAt || now(),
      });
      if (notification) notified.add(key);
    } catch (error) {
      console.warn(`Notification write failed for ${recipient}: ${error.message}`);
    }
  }
  return notified;
}

function notifyMentionedUsers(options = {}) {
  const mentioned = extractMentions(options.text);
  if (!mentioned.length) return new Set();
  const subjectLabel = options.subjectType === "pull" ? `合并请求 #${options.subject.number}` : `Issue #${options.subject.number}`;
  return createEventNotifications({
    repo: options.repo,
    actor: options.actor,
    recipients: mentioned,
    type: `${options.subjectType}.mention`,
    subjectType: options.subjectType,
    subjectId: options.subject.id,
    subjectNumber: options.subject.number,
    title: `${options.actor.username} 在 ${subjectLabel} 提到了你`,
    body: notificationSnippet(options.text, options.subject.title),
    url: options.url,
    metadata: {
      eventId: options.eventId,
      reason: "mention",
    },
    dedupeKey: `${options.subjectType}.mention:${options.subject.id}:${options.eventId}`,
    createdAt: options.createdAt,
  });
}

function syncIssueSubscriptions(repo, issue, createdAt) {
  const store = getStore();
  store.subscribeIssue(issue.id, repo.owner, "owner", createdAt);
  store.subscribeIssue(issue.id, issue.author, "author", createdAt);
  store.subscribeIssueUsers(issue.id, issue.assignees || [], "assignee", createdAt);
}

function syncPullRequestSubscriptions(repo, pullRequest, createdAt) {
  const store = getStore();
  store.subscribePullRequest(pullRequest.id, repo.owner, "owner", createdAt);
  store.subscribePullRequest(pullRequest.id, pullRequest.author, "author", createdAt);
}

function issueSubscriptionSummary(issue, user = null) {
  const store = getStore();
  const subscriptions = store.listIssueSubscriptionRows(issue.id);
  const current = user ? store.getIssueSubscription(issue.id, user.username) : null;
  return {
    subscribed: Boolean(current && current.reason !== "muted"),
    reason: current?.reason || "",
    subscriberCount: subscriptions.length,
    subscribers: subscriptions.map((subscription) => subscription.username),
  };
}

function pullRequestSubscriptionSummary(pullRequest, user = null) {
  const store = getStore();
  const subscriptions = store.listPullRequestSubscriptionRows(pullRequest.id);
  const current = user ? store.getPullRequestSubscription(pullRequest.id, user.username) : null;
  return {
    subscribed: Boolean(current && current.reason !== "muted"),
    reason: current?.reason || "",
    subscriberCount: subscriptions.length,
    subscribers: subscriptions.map((subscription) => subscription.username),
  };
}

function publicUserSubscription(item) {
  const base = `/${encodeURIComponent(item.repo.owner)}/${encodeURIComponent(item.repo.name)}`;
  return {
    type: item.type,
    subjectId: item.subjectId,
    reason: item.reason,
    subscribedAt: item.subscribedAt,
    repoId: item.repoId,
    repo: item.repo,
    number: item.number,
    title: item.title,
    status: item.status,
    author: item.author,
    updatedAt: item.updatedAt,
    baseBranch: item.baseBranch || "",
    headBranch: item.headBranch || "",
    url: `${base}/${item.type === "pull" ? "pulls" : "issues"}/${item.number}`,
  };
}

function userSubscriptionList(username, viewer, searchParams = new URLSearchParams()) {
  const store = getStore();
  const type = ["issue", "pull"].includes(searchParams.get("type")) ? searchParams.get("type") : "all";
  const page = pageNumber(searchParams);
  const pageSize = pageSizeNumber(searchParams);
  const offset = (page - 1) * pageSize;
  const allVisible = store
    .listUserSubscriptions(username)
    .filter((item) => item.repo && canReadRepo(item.repo, viewer));
  const counts = {
    all: allVisible.length,
    issue: allVisible.filter((item) => item.type === "issue").length,
    pull: allVisible.filter((item) => item.type === "pull").length,
  };
  const filtered = type === "all" ? allVisible : allVisible.filter((item) => item.type === type);
  return {
    type,
    counts,
    subscriptions: filtered.slice(offset, offset + pageSize).map(publicUserSubscription),
    pagination: {
      page,
      pageSize,
      total: filtered.length,
      totalPages: Math.max(1, Math.ceil(filtered.length / pageSize)),
    },
  };
}

function issueSummary(issue, user = null) {
  return redactIssueForTakedown(issue, user);
}

function notifyIssueSubscribers(repo, issue, options = {}) {
  const recipients = getStore().listIssueSubscribers(issue.id);
  return createEventNotifications({
    repo,
    actor: options.actor,
    recipients,
    skip: options.skip || new Set(),
    type: options.type,
    subjectType: "issue",
    subjectId: issue.id,
    subjectNumber: issue.number,
    title: options.title,
    body: options.body,
    url: issuePublicPath(repo, issue),
    metadata: options.metadata || {},
    dedupeKey: `${options.type}:${issue.id}:${options.eventId}`,
    createdAt: options.createdAt,
  });
}

function notifyPullRequestSubscribers(repo, pullRequest, options = {}) {
  const recipients = getStore().listPullRequestSubscribers(pullRequest.id);
  return createEventNotifications({
    repo,
    actor: options.actor,
    recipients,
    skip: options.skip || new Set(),
    type: options.type,
    subjectType: "pull",
    subjectId: pullRequest.id,
    subjectNumber: pullRequest.number,
    title: options.title,
    body: options.body,
    url: pullRequestPublicPath(repo, pullRequest),
    metadata: options.metadata || {},
    dedupeKey: `${options.type}:${pullRequest.id}:${options.eventId}`,
    createdAt: options.createdAt,
  });
}

function issueStatusText(status) {
  return status === "closed" ? "关闭了" : "重开了";
}

function pullReviewStateText(state) {
  if (state === "approved") return "批准了";
  if (state === "changes_requested") return "请求修改";
  return "评论了";
}

function issueAssigneeUsers(repo) {
  const store = getStore();
  const usernames = new Set([repo.owner.toLowerCase()]);
  for (const collaborator of store.listRepositoryCollaborators(repo.id)) {
    usernames.add(collaborator.username.toLowerCase());
  }
  return [...usernames]
    .map((username) => store.getUserByUsername(username))
    .filter(Boolean)
    .map(publicUser);
}

function allowedIssueAssignees(repo) {
  return new Set(issueAssigneeUsers(repo).map((account) => account.username.toLowerCase()));
}

function normalizeIssueAssignees(repo, value) {
  const assignees = parseList(value, 10);
  const allowed = allowedIssueAssignees(repo);
  for (const assignee of assignees) {
    if (!allowed.has(assignee.toLowerCase())) {
    throw new Error(`负责人 ${assignee} 不是仓库 owner 或协作者。`);
    }
  }
  return assignees;
}

function ensureIssueLabels(repo, labels) {
  const store = getStore();
  const createdAt = now();
  for (const label of labels) {
    if (!store.getRepositoryIssueLabelByName(repo.id, label)) {
      store.createRepositoryIssueLabel({
        repoId: repo.id,
        name: label,
        color: "#64748b",
        description: "Issue 中自动加入的标签。",
        createdAt,
        updatedAt: createdAt,
      });
    }
  }
}

function copyRepoGitForFork(sourceRepo, targetRepo) {
  const sourcePath = repoGitPath(sourceRepo);
  const targetPath = repoGitPath(targetRepo);
  if (!fs.existsSync(path.join(sourcePath, "HEAD"))) {
    ensureRepoGit(sourceRepo);
  }
  if (fs.existsSync(targetPath)) {
    throw new Error("目标 Git 仓库路径已经存在。");
  }
  ensureDir(path.dirname(targetPath));
  fs.cpSync(sourcePath, targetPath, { recursive: true });
  ensureRepoHttpConfig(targetRepo);
}

function seedDefaultIssueExperience(repo) {
  const store = getStore();
  const createdAt = now();
  for (const label of DEFAULT_ISSUE_LABELS) {
    if (!store.getRepositoryIssueLabelByName(repo.id, label.name)) {
      store.createRepositoryIssueLabel({
        repoId: repo.id,
        ...label,
        createdAt,
        updatedAt: createdAt,
      });
    }
  }
  const existingTemplateTitles = new Set(store.listRepositoryIssueTemplates(repo.id).map((template) => template.title));
  for (const template of DEFAULT_ISSUE_TEMPLATES) {
    if (existingTemplateTitles.has(template.title)) continue;
    store.createRepositoryIssueTemplate({
      repoId: repo.id,
      ...template,
      createdAt,
      updatedAt: createdAt,
    });
  }
}

function issueMeta(repo) {
  const store = getStore();
  return {
    labels: store.listRepositoryIssueLabels(repo.id),
    templates: store.listRepositoryIssueTemplates(repo.id),
    assignees: issueAssigneeUsers(repo),
  };
}

function requireLogin(res, message = "请先登录。") {
  sendError(res, 401, message);
}

function requireForbidden(res, message = "你没有权限执行这个操作。") {
  sendError(res, 403, message);
}

function isPublicApiRequest(req, pathname) {
  if (req.method === "GET" && pathname === "/api/csrf") return true;
  if (req.method === "GET" && pathname === "/api/captcha") return true;
  if (req.method === "GET" && pathname === "/api/auth/me") return true;
  if (req.method === "GET" && pathname === "/api/bootstrap") return true;
  if (req.method === "POST" && (pathname === "/api/auth/login" || pathname === "/api/auth/register")) return true;
  if (req.method === "POST" && pathname === "/api/sms/send-code") return true;
  return false;
}

function repoSummaryFromStore(repo, user = null, host = "") {
  const store = getStore();
  const issues = store.listIssues({ repoId: repo.id });
  const openIssues = issues.filter((issue) => issue.status === "open").length;
  const closedIssues = issues.filter((issue) => issue.status === "closed").length;
  const pullRequests = store.listPullRequests({ repoId: repo.id });
  const openPullRequests = pullRequests.filter((pullRequest) => pullRequest.status === "open").length;
  const permission = repoPermission(repo, user);
  const canAdmin = permission === "admin";
  const summary = {
    ...repo,
    clonePath: repoGitPath(repo),
    httpClonePath: repoHttpPath(repo),
    httpCloneUrl: host ? `${host}${repoHttpPath(repo)}` : repoHttpPath(repo),
    permission,
    canRead: ["read", "write", "admin"].includes(permission),
    canWrite: ["write", "admin"].includes(permission),
    canAdmin,
    starred: user ? store.isRepositoryStarred(repo.id, user.username) : false,
    watched: user ? store.isRepositoryWatched(repo.id, user.username) : false,
    notificationMuted: user ? store.isRepositoryNotificationMuted(user.username, repo.id) : false,
    branchProtections: canAdmin ? store.listBranchProtections(repo.id) : [],
    collaborators: canAdmin ? store.listRepositoryCollaborators(repo.id) : [],
    collaboratorInvitations: canAdmin ? store.listRepositoryCollaboratorInvitations(repo.id) : [],
    webhooks: canAdmin ? store.listRepositoryWebhooks(repo.id).map(publicRepositoryWebhook) : [],
    webhookDeliveries: canAdmin ? store.listWebhookDeliveries(repo.id, { limit: 20 }).map(publicWebhookDelivery) : [],
    branches: repoBranches(repo),
    issueCount: issues.length,
    openIssues,
    closedIssues,
    pullRequestCount: pullRequests.length,
    openPullRequests,
  };
  return redactRepoForTakedown(repo, summary);
}

function repoSummaryFromStats(repo, repoStats, user = null, host = "") {
  const stats = repoStats[repo.id] || {};
  const store = getStore();
  const permission = repoPermission(repo, user);
  const canAdmin = permission === "admin";
  const summary = {
    ...repo,
    clonePath: repoGitPath(repo),
    httpClonePath: repoHttpPath(repo),
    httpCloneUrl: host ? `${host}${repoHttpPath(repo)}` : repoHttpPath(repo),
    permission,
    canRead: ["read", "write", "admin"].includes(permission),
    canWrite: ["write", "admin"].includes(permission),
    canAdmin,
    starred: user ? store.isRepositoryStarred(repo.id, user.username) : false,
    watched: user ? store.isRepositoryWatched(repo.id, user.username) : false,
    notificationMuted: user ? store.isRepositoryNotificationMuted(user.username, repo.id) : false,
    branchProtections: canAdmin ? store.listBranchProtections(repo.id) : [],
    collaborators: canAdmin ? store.listRepositoryCollaborators(repo.id) : [],
    collaboratorInvitations: canAdmin ? store.listRepositoryCollaboratorInvitations(repo.id) : [],
    webhooks: canAdmin ? store.listRepositoryWebhooks(repo.id).map(publicRepositoryWebhook) : [],
    webhookDeliveries: canAdmin ? store.listWebhookDeliveries(repo.id, { limit: 20 }).map(publicWebhookDelivery) : [],
    branches: repoBranches(repo),
    issueCount: stats.issueCount || 0,
    openIssues: stats.openIssues || 0,
    closedIssues: stats.closedIssues || 0,
    pullRequestCount: stats.pullRequestCount || 0,
    openPullRequests: stats.openPullRequests || 0,
  };
  return redactRepoForTakedown(repo, summary);
}

function publicProject(project, user = null, host = "") {
  if (!project) return null;
  const store = getStore();
  const repo = project.repoId ? store.getRepositoryById(project.repoId) : null;
  return {
    ...project,
    canManage: Boolean(user && usernameKey(project.owner) === usernameKey(user.username)),
    repo: repo && canReadRepo(repo, user) ? repoSummaryFromStats(repo, store.listRepositoryStats(), user, host) : null,
  };
}

function publicDiscussion(discussion, user = null, host = "") {
  if (!discussion) return null;
  const store = getStore();
  const repo = discussion.repoId ? store.getRepositoryById(discussion.repoId) : null;
  return {
    ...discussion,
    commentCount: Array.isArray(discussion.comments) ? discussion.comments.filter((comment) => !comment.deletedAt).length : 0,
    canComment: Boolean(user && repo && canReadRepo(repo, user) && !discussion.locked),
    canManage: Boolean(user && repo && repoPermission(repo, user) === "admin"),
    repo: repo && canReadRepo(repo, user) ? repoSummaryFromStats(repo, store.listRepositoryStats(), user, host) : null,
    url: `/discussions/${encodeURIComponent(discussion.id)}`,
  };
}

function legalMeta() {
  return {
    termsVersion: process.env.ZHUA_TERMS_VERSION || "2026.06-local",
    privacyVersion: process.env.ZHUA_PRIVACY_VERSION || "2026.06-local",
    communityRulesVersion: process.env.ZHUA_COMMUNITY_RULES_VERSION || "2026.06-local",
    copyrightVersion: process.env.ZHUA_COPYRIGHT_VERSION || "2026.06-local",
    reportVersion: process.env.ZHUA_REPORT_VERSION || "2026.06-local",
    companyName: process.env.ZHUA_COMPANY_NAME || "公司主体待填写",
    icpRecord: process.env.ZHUA_ICP_RECORD || "ICP备案号待填写",
    policeRecord: process.env.ZHUA_POLICE_RECORD || "公安备案号待填写",
    contactEmail: process.env.ZHUA_LEGAL_EMAIL || "legal@example.com",
  };
}

function legalDocumentDefinitions() {
  const meta = legalMeta();
  const effectiveAt = "2026-06-08T00:00:00.000Z";
  return [
    {
      type: "terms",
      version: meta.termsVersion,
      title: "用户协议",
      content: "使用爪栈前，你需要理解账号安全、代码托管、内容发布、审核处理和服务边界等基础条款。",
    },
    {
      type: "privacy",
      version: meta.privacyVersion,
      title: "隐私政策",
      content: "爪栈会保存账号、会话、仓库、Issue、PR、评论、通知、审核和安全日志，用于提供服务与安全审计。",
    },
    {
      type: "community-rules",
      version: meta.communityRulesVersion,
      title: "社区规范",
      content: "社区内容需要遵守法律法规、尊重开源许可和他人权益，禁止广告灌水、恶意代码、钓鱼诈骗和绕过审核。",
    },
    {
      type: "copyright",
      version: meta.copyrightVersion,
      title: "版权与开源侵权投诉",
      content: "权利人可以提交被投诉链接、权属证明、侵权说明和联系方式，平台会记录审计并按规则处理。",
    },
    {
      type: "report",
      version: meta.reportVersion,
      title: "违法信息举报",
      content: "任何人发现违法违规、恶意代码、隐私泄露、广告黑产或攻击服务的内容，都可以提交举报。",
    },
  ].map((document) => ({
    id: `legal_${document.type}_${document.version}`.replace(/[^a-zA-Z0-9_-]/g, "_"),
    effectiveAt,
    createdAt: effectiveAt,
    ...document,
  }));
}

function ensureLegalDocuments(store = getStore()) {
  for (const document of legalDocumentDefinitions()) {
    store.upsertLegalDocument(document);
  }
}

function currentLegalRequirements() {
  const meta = legalMeta();
  return [
    { type: "terms", version: meta.termsVersion, title: "用户协议", path: "/terms" },
    { type: "privacy", version: meta.privacyVersion, title: "隐私政策", path: "/privacy" },
  ];
}

function legalConsentStatus(user = null) {
  const requirements = currentLegalRequirements();
  if (!user) {
    return { required: requirements, consents: [], pending: requirements, hasAcceptedCurrent: false };
  }
  const consents = getStore().listUserLegalConsents(user.username);
  const accepted = new Set(consents.map((consent) => `${consent.documentType}:${consent.documentVersion}`));
  const pending = requirements.filter((document) => !accepted.has(`${document.type}:${document.version}`));
  return {
    required: requirements,
    consents,
    pending,
    hasAcceptedCurrent: pending.length === 0,
  };
}

function userNeedsLegalConsent(user = null) {
  return Boolean(user && !legalConsentStatus(user).hasAcceptedCurrent);
}

function legalConsentGateExempt(pathname) {
  return pathname === "/api/auth/logout" || pathname === "/api/legal/consents";
}

function enforceLegalConsentGate(req, res, user, pathname) {
  if (!user || !["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) return true;
  if (legalConsentGateExempt(pathname)) return true;
  if (!userNeedsLegalConsent(user)) return true;
  recordAuditLog({
    req,
    user,
    action: "legal.consent.required",
    scope: "account",
    targetType: "user",
    targetName: user.username,
    detail: "用户未确认当前协议版本，写操作被拦截。",
  });
  sendError(res, 403, "请先确认最新用户协议和隐私政策。");
  return false;
}

function isMutatingApiMethod(method) {
  return ["POST", "PUT", "PATCH", "DELETE"].includes(method);
}

function enforceCsrf(req, res, user, pathname) {
  if (!isMutatingApiMethod(req.method)) return true;
  const headerToken = String(req.headers["x-csrf-token"] || "").trim();
  const cookieToken = cookieValue(req, CSRF_COOKIE_NAME);
  if (headerToken && cookieToken && headerToken === cookieToken && validCsrfToken(headerToken)) {
    return true;
  }
  recordAuditLog({
    req,
    actor: user?.username || "anonymous",
    action: "security.csrf_rejected",
    scope: "security",
    targetType: "request",
    targetName: pathname,
    detail: "写接口缺少有效 CSRF token。",
  });
  sendError(res, 403, "CSRF 校验失败，请刷新页面后重试。");
  return false;
}

function publicLegalDocument(document) {
  if (!document) return null;
  return {
    type: document.type,
    version: document.version,
    title: document.title,
    effectiveAt: document.effectiveAt,
  };
}

function publicLegalConsentStatus(user = null) {
  const status = legalConsentStatus(user);
  return {
    ...status,
    required: status.required.map((item) => ({ ...item })),
    consents: status.consents.map((consent) => ({
      documentType: consent.documentType,
      documentVersion: consent.documentVersion,
      consentedAt: consent.consentedAt,
      source: consent.source,
    })),
  };
}

function isTruthyAgreement(value) {
  return value === true || ["1", "true", "yes", "on"].includes(String(value || "").trim().toLowerCase());
}

function validateLegalAgreementBody(body = {}) {
  const requirements = currentLegalRequirements();
  if (!isTruthyAgreement(body.agreeLegal)) {
    throw new Error("请先阅读并同意用户协议和隐私政策。");
  }
  const terms = requirements.find((item) => item.type === "terms");
  const privacy = requirements.find((item) => item.type === "privacy");
  if (String(body.termsVersion || "") !== terms.version || String(body.privacyVersion || "") !== privacy.version) {
    throw new Error("协议版本已更新，请刷新页面后重新确认。");
  }
  return requirements;
}

function recordRequiredLegalConsents(user, req, source = "") {
  const store = getStore();
  const acceptedAt = now();
  const consents = currentLegalRequirements().map((document) =>
    store.createLegalConsent({
      id: randomId("lc"),
      username: user.username,
      documentType: document.type,
      documentVersion: document.version,
      consentedAt: acceptedAt,
      ip: requestIp(req),
      userAgent: requestUserAgent(req),
      source,
    })
  );
  recordAuditLog({
    req,
    user,
    action: "legal.consent.accepted",
    scope: "account",
    targetType: "user",
    targetName: user.username,
    detail: "用户确认当前用户协议和隐私政策。",
    metadata: { source, documents: consents.map((consent) => `${consent.documentType}:${consent.documentVersion}`) },
  });
  return consents;
}

function bootstrapData(user = null, host = "") {
  const store = getStore();
  const repositories = store.listRepositories();
  const visibleRepositories = repositories.filter((repo) => canReadRepo(repo, user));
  const readableRepoIds = new Set(visibleRepositories.map((repo) => repo.id));
  const repoStats = store.listRepositoryStats();

  return {
    meta: store.getMeta(),
    users: store.listUsers().map(publicUser),
    repositories: visibleRepositories.map((repo) => repoSummaryFromStats(repo, repoStats, user, host)),
    issues: store
      .listIssues()
      .filter((issue) => readableRepoIds.has(issue.repoId))
      .map((issue) => issueSummary(issue, user)),
    pullRequests: store
      .listPullRequests()
      .filter((pullRequest) => readableRepoIds.has(pullRequest.repoId))
      .map((pullRequest) => redactPullRequestForTakedown(user, store.getRepositoryById(pullRequest.repoId), pullRequest, false)),
    activities: store.listActivities({ repoIds: [...readableRepoIds], limit: 20 }).map(publicActivity),
    commitActivities: store.listCommitActivities({ repoIds: [...readableRepoIds], limit: 20 }),
    marketplace: store
      .queryMarketplaceAssets({ status: "approved", pageSize: 12 })
      .assets.map((asset) => publicMarketplaceAsset(asset, user)),
    rankings: store.getMarketplaceRankings(10),
    assetGroups: store.listAssetGroups().map((group) => publicAssetGroup(group, user)),
    legalMeta: legalMeta(),
    legalConsent: publicLegalConsentStatus(user),
    currentUser: publicUser(user),
  };
}

function publicBootstrapData() {
  const store = getStore();
  return {
    meta: store.getMeta(),
    users: [],
    repositories: [],
    issues: [],
    pullRequests: [],
    activities: [],
    commitActivities: [],
    marketplace: [],
    rankings: { skills: [], agents: [] },
    assetGroups: [],
    legalMeta: legalMeta(),
    legalConsent: publicLegalConsentStatus(null),
    currentUser: null,
  };
}

function pageNumber(searchParams) {
  const value = Number(searchParams.get("page") || "1");
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 1;
}

function pageSizeNumber(searchParams) {
  const value = Number(searchParams.get("pageSize") || "20");
  return Number.isFinite(value) && value > 0 ? Math.min(Math.floor(value), 100) : 20;
}

function issueListOptions(searchParams, extra = {}) {
  return {
    ...extra,
    q: (searchParams.get("q") || "").trim(),
    status: searchParams.get("status") || "open",
    type: (searchParams.get("type") || "").trim(),
    repoId: (searchParams.get("repoId") || "").trim(),
    author: (searchParams.get("author") || "").trim(),
    label: (searchParams.get("label") || "").trim(),
    assignee: (searchParams.get("assignee") || "").trim(),
    page: pageNumber(searchParams),
    pageSize: pageSizeNumber(searchParams),
  };
}

function pullRequestListOptions(searchParams, extra = {}) {
  return {
    ...extra,
    q: (searchParams.get("q") || "").trim(),
    status: searchParams.get("status") || "open",
    repoId: (searchParams.get("repoId") || "").trim(),
    author: (searchParams.get("author") || "").trim(),
    branch: (searchParams.get("branch") || "").trim(),
    review: (searchParams.get("review") || "").trim(),
    page: pageNumber(searchParams),
    pageSize: pageSizeNumber(searchParams),
  };
}

function repositoryListOptions(searchParams, extra = {}) {
  return {
    ...extra,
    q: (searchParams.get("q") || "").trim(),
    language: (searchParams.get("language") || "").trim(),
    visibility: searchParams.get("visibility") || "all",
    sort: searchParams.get("sort") || "updated",
    page: pageNumber(searchParams),
    pageSize: pageSizeNumber(searchParams),
  };
}

function projectListOptions(searchParams, extra = {}) {
  return {
    ...extra,
    q: (searchParams.get("q") || "").trim(),
    repoId: (searchParams.get("repoId") || "").trim(),
    page: pageNumber(searchParams),
    pageSize: pageSizeNumber(searchParams),
  };
}

function discussionListOptions(searchParams, extra = {}) {
  return {
    ...extra,
    q: (searchParams.get("q") || "").trim(),
    repoId: (searchParams.get("repoId") || "").trim(),
    status: searchParams.get("status") || "all",
    category: searchParams.get("category") || "all",
    author: (searchParams.get("author") || "").trim(),
    page: pageNumber(searchParams),
    pageSize: pageSizeNumber(searchParams),
  };
}

function commitActivityListOptions(searchParams, extra = {}) {
  return {
    ...extra,
    q: (searchParams.get("q") || "").trim(),
    branch: (searchParams.get("branch") || "").trim(),
    author: (searchParams.get("author") || "").trim(),
    page: pageNumber(searchParams),
    pageSize: pageSizeNumber(searchParams),
  };
}

function searchType(value) {
  const type = String(value || "all").trim();
  return SEARCH_TYPES.has(type) ? type : "all";
}

function searchListOptions(searchParams, extra = {}) {
  return {
    ...extra,
    query: (searchParams.get("q") || searchParams.get("query") || "").trim(),
    type: searchType(searchParams.get("type") || "all"),
    page: pageNumber(searchParams),
    pageSize: pageSizeNumber(searchParams),
  };
}

function auditScope(value) {
  const scope = String(value || "all").trim();
  return ["all", "account", "repository", "git", "system", "security", "moderation", "marketplace", "community"].includes(scope) ? scope : "all";
}

function auditListOptions(searchParams, extra = {}) {
  const options = {
    ...extra,
    q: (searchParams.get("q") || "").trim(),
    scope: auditScope(searchParams.get("scope") || "all"),
    page: pageNumber(searchParams),
    pageSize: pageSizeNumber(searchParams),
  };
  if (!Object.hasOwn(extra, "actor")) {
    const actor = (searchParams.get("actor") || "").trim();
    if (actor) options.actor = actor;
  }
  return options;
}

function notificationReadStatus(value) {
  const status = String(value || "all").trim();
  return ["all", "read", "unread"].includes(status) ? status : "all";
}

function notificationBox(value) {
  const box = String(value || "inbox").trim();
  return ["inbox", "archived", "all"].includes(box) ? box : "inbox";
}

function notificationListOptions(searchParams, extra = {}) {
  return {
    ...extra,
    q: (searchParams.get("q") || "").trim(),
    archiveStatus: notificationBox(searchParams.get("box") || "inbox"),
    readStatus: notificationReadStatus(searchParams.get("status") || "all"),
    type: (searchParams.get("type") || "").trim(),
    subjectType: (searchParams.get("subjectType") || "").trim(),
    subjectId: (searchParams.get("subjectId") || "").trim(),
    repoId: (searchParams.get("repoId") || "").trim(),
    page: pageNumber(searchParams),
    pageSize: pageSizeNumber(searchParams),
  };
}

function activityListOptions(searchParams, extra = {}) {
  return {
    ...extra,
    q: (searchParams.get("q") || "").trim(),
    eventType: (searchParams.get("type") || searchParams.get("eventType") || "").trim(),
    actor: (searchParams.get("actor") || "").trim(),
    page: pageNumber(searchParams),
    pageSize: pageSizeNumber(searchParams),
  };
}

function visibleRepoIds(user = null) {
  return getStore()
    .listRepositories()
    .filter((repo) => canReadRepo(repo, user))
    .map((repo) => repo.id);
}

function repoPublicPath(repo) {
  return `/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.name)}`;
}

function repoActivityTarget(repo) {
  return `${repo.owner}/${repo.name}`;
}

function repoActivitySummary(repo) {
  if (!repo) return null;
  return {
    id: repo.id,
    owner: repo.owner,
    name: repo.name,
    visibility: repo.visibility,
    description: repo.description,
    language: repo.language,
    url: repoPublicPath(repo),
  };
}

function publicActivity(activity) {
  const repo = activity.repoId ? getStore().getRepositoryById(activity.repoId) : null;
  return {
    ...activity,
    repo: repoActivitySummary(repo),
  };
}

function recordCommunityActivity(options = {}) {
  if (!options.repo) return null;
  const actor = options.user?.username || options.actor || "";
  const createdAt = options.createdAt || now();
  return getStore().createActivity({
    id: options.id,
    actor,
    action: options.action || "",
    target: repoActivityTarget(options.repo),
    detail: options.detail || "",
    eventType: options.eventType || "general",
    repoId: options.repo.id,
    subjectType: options.subjectType || "",
    subjectId: options.subjectId || "",
    subjectNumber: Number.isInteger(options.subjectNumber) ? options.subjectNumber : null,
    url: options.url || repoPublicPath(options.repo),
    createdAt,
  });
}

function codePublicPath(repo, branch, filePath) {
  const params = new URLSearchParams({
    branch,
    path: filePath,
    type: "blob",
  });
  return `${repoPublicPath(repo)}?${params.toString()}`;
}

function textParts(...parts) {
  return parts
    .flat()
    .filter((part) => part !== null && part !== undefined && String(part).trim())
    .map((part) => String(part).trim())
    .join("\n");
}

function searchRepositoryDocument(repo) {
  return {
    type: "repository",
    repoId: repo.id,
    owner: repo.owner,
    repoName: repo.name,
    path: "",
    title: `${repo.owner}/${repo.name}`,
    body: textParts(repo.description, repo.language, repo.license, repo.visibility, repo.defaultBranch, repo.topics || []),
    url: repoPublicPath(repo),
    ref: repo.defaultBranch || "main",
    updatedAt: repo.updatedAt,
  };
}

function searchIssueDocument(repo, issue) {
  return {
    type: "issue",
    repoId: repo.id,
    owner: repo.owner,
    repoName: repo.name,
    path: `#${issue.number}`,
    title: `#${issue.number} ${issue.title}`,
    body: textParts(
      issue.title,
      issue.type,
      issue.status,
      issue.author,
      issue.labels || [],
      issue.assignees || [],
      (issue.comments || []).filter((comment) => !comment.deletedAt).map((comment) => `${comment.author}: ${comment.body}`)
    ),
    url: `${repoPublicPath(repo)}/issues/${issue.number}`,
    ref: issue.status || "",
    updatedAt: issue.updatedAt || repo.updatedAt,
  };
}

function searchPullDocument(repo, pullRequest) {
  return {
    type: "pull",
    repoId: repo.id,
    owner: repo.owner,
    repoName: repo.name,
    path: `#${pullRequest.number}`,
    title: `PR #${pullRequest.number} ${pullRequest.title}`,
    body: textParts(
      pullRequest.title,
      pullRequest.body,
      pullRequest.status,
      pullRequest.author,
      pullRequest.baseBranch,
      pullRequest.headBranch,
      (pullRequest.comments || []).filter((comment) => !comment.deletedAt).map((comment) => `${comment.author}: ${comment.body}`),
      (pullRequest.linkedIssues || []).map((issue) => `Issue #${issue.number} ${issue.title}`),
      (pullRequest.reviews || []).map((review) => `${review.author}: ${review.state} ${review.body || ""}`),
      (pullRequest.lineComments || []).filter((comment) => !comment.deletedAt).map((comment) => `${comment.author}: ${comment.filePath} ${comment.body}`)
    ),
    url: `${repoPublicPath(repo)}/pulls/${pullRequest.number}`,
    ref: `${pullRequest.baseBranch || ""}...${pullRequest.headBranch || ""}`,
    updatedAt: pullRequest.updatedAt || repo.updatedAt,
  };
}

function isSearchableFilePath(filePath) {
  const normalized = normalizeGitPath(filePath);
  if (!normalized) return false;
  const lower = `/${normalized.toLowerCase()}`;
  if (SEARCH_SKIP_PATH_PARTS.some((part) => lower.includes(part))) return false;
  const extension = path.posix.extname(lower);
  if (SEARCH_BINARY_EXTENSIONS.has(extension)) return false;
  if (SEARCH_TEXT_EXTENSIONS.has(extension)) return true;
  const baseName = path.posix.basename(lower);
  return ["dockerfile", "makefile", "readme", "license", "gemfile", "rakefile"].includes(baseName);
}

function listSearchCodeDocuments(repo) {
  const barePath = repoGitPath(repo);
  if (!fs.existsSync(path.join(barePath, "HEAD"))) return [];

  const documents = [];
  const branches = repoBranches(repo).slice(0, SEARCH_CODE_BRANCH_LIMIT);
  const seen = new Set();

  for (const branch of branches) {
    if (documents.length >= SEARCH_CODE_FILE_LIMIT) break;
    let output = "";
    try {
      output = runGit(["--git-dir", barePath, "ls-tree", "-r", "--name-only", branch]);
    } catch (error) {
      continue;
    }

    const files = output
      .split(/\r?\n/)
      .map((filePath) => filePath.trim())
      .filter(Boolean)
      .filter(isSearchableFilePath);

    for (const filePath of files) {
      if (documents.length >= SEARCH_CODE_FILE_LIMIT) break;
      const key = `${branch}:${filePath}`;
      if (seen.has(key)) continue;
      seen.add(key);

      let size = 0;
      try {
        size = Number(runGit(["--git-dir", barePath, "cat-file", "-s", `${branch}:${filePath}`]));
      } catch (error) {
        continue;
      }
      if (!Number.isFinite(size) || size > SEARCH_CODE_BYTES_LIMIT) continue;

      let content = "";
      try {
        content = runGit(["--git-dir", barePath, "show", `${branch}:${filePath}`]);
      } catch (error) {
        continue;
      }
      if (content.includes("\0")) continue;
      const indexedContent = content.length > SEARCH_CODE_BODY_LIMIT ? content.slice(0, SEARCH_CODE_BODY_LIMIT) : content;

      documents.push({
        type: "code",
        repoId: repo.id,
        owner: repo.owner,
        repoName: repo.name,
        path: filePath,
        title: filePath,
        body: textParts(branch, indexedContent),
        url: codePublicPath(repo, branch, filePath),
        ref: branch,
        updatedAt: repo.updatedAt,
      });
    }
  }

  return documents;
}

function buildSearchDocuments(repo) {
  const store = getStore();
  return [
    searchRepositoryDocument(repo),
    ...listSearchCodeDocuments(repo),
    ...store.listIssues({ repoId: repo.id }).map((issue) => searchIssueDocument(repo, issue)),
    ...store.listPullRequests({ repoId: repo.id }).map((pullRequest) => searchPullDocument(repo, pullRequest)),
  ];
}

function refreshSearchIndexIfStale(repo) {
  const store = getStore();
  const stamp = repo.updatedAt || "";
  const meta = store.getSearchIndexMeta(repo.id);
  if (meta && meta.repo_updated_at === stamp) return false;
  store.replaceSearchDocuments(repo.id, stamp, buildSearchDocuments(repo));
  return true;
}

function refreshSearchIndexes(repositories) {
  let refreshed = 0;
  for (const repo of repositories) {
    try {
      if (refreshSearchIndexIfStale(repo)) refreshed += 1;
    } catch (error) {
      console.warn(`Search index refresh failed for ${repo.owner}/${repo.name}: ${error.message}`);
    }
  }
  return refreshed;
}

function getTree(repo, requestedPath, requestedBranch = "") {
  const barePath = repoGitPath(repo);
  const branch = resolveBranch(repo, requestedBranch);
  const gitPath = normalizeGitPath(requestedPath);
  const ref = gitPath ? `${branch}:${gitPath}` : branch;
  const output = runGit(["--git-dir", barePath, "ls-tree", "-l", ref]);

  if (!output) return [];

  return output
    .split(/\r?\n/)
    .map((line) => {
      const tabIndex = line.indexOf("\t");
      const meta = line.slice(0, tabIndex).split(/\s+/);
      const name = line.slice(tabIndex + 1);
      const size = meta[1] === "blob" ? Number(meta[3] || 0) : null;
      const itemPath = gitPath ? `${gitPath}/${name}` : name;
      if (meta[1] === "blob" && activeTakedown("file", fileTakedownId(repo.id, itemPath))) return null;
      return {
        mode: meta[0],
        type: meta[1],
        hash: meta[2],
        size: Number.isFinite(size) ? size : null,
        name,
        path: itemPath,
        lastCommit: getPathLastCommit(repo, branch, itemPath),
      };
    })
    .filter(Boolean);
}

function getFile(repo, requestedPath, requestedBranch = "") {
  const barePath = repoGitPath(repo);
  const branch = resolveBranch(repo, requestedBranch);
  const gitPath = normalizeGitPath(requestedPath);
  if (!gitPath) throw new Error("请选择文件。");
  const takedown = activeTakedown("file", fileTakedownId(repo.id, gitPath));
  if (takedown) {
    return {
      branch,
      path: gitPath,
      content: TAKEDOWN_NOTICE,
      size: 0,
      lastCommit: null,
      takedown: publicTakedown(takedown),
    };
  }
  return {
    branch,
    path: gitPath,
    content: runGit(["--git-dir", barePath, "show", `${branch}:${gitPath}`]),
    size: getBlobSize(repo, branch, gitPath),
    lastCommit: getPathLastCommit(repo, branch, gitPath),
  };
}

function getReadme(repo, requestedBranch = "") {
  const branch = resolveBranch(repo, requestedBranch);
  for (const fileName of ["README.md", "readme.md", "Readme.md"]) {
    try {
      const file = getFile(repo, fileName, branch);
      return { fileName, content: file.content, branch, size: file.size, lastCommit: file.lastCommit };
    } catch (error) {
      // Try the next conventional README spelling.
    }
  }
  return { fileName: "README.md", content: "这个仓库还没有 README。", branch };
}

function getCommits(repo, requestedBranch = "") {
  const barePath = repoGitPath(repo);
  const branch = resolveBranch(repo, requestedBranch);
  const output = runGit([
    "--git-dir",
    barePath,
    "log",
    "--pretty=format:%h%x09%H%x09%an%x09%cI%x09%s",
    "-n",
    "8",
    branch,
  ]);

  if (!output) return [];

  return output.split(/\r?\n/).map((line) => {
    const [hash, fullHash, author, date, ...messageParts] = line.split("\t");
    return { hash, fullHash, author, date, message: messageParts.join("\t") };
  });
}

function resolveCommit(repo, requestedHash) {
  const hash = safeCommitHash(requestedHash);
  const barePath = repoGitPath(repo);
  return runGit(["--git-dir", barePath, "rev-parse", "--verify", `${hash}^{commit}`]);
}

function getCommitDetail(repo, requestedHash) {
  const barePath = repoGitPath(repo);
  const fullHash = resolveCommit(repo, requestedHash);
  const meta = runGit(["--git-dir", barePath, "show", "-s", "--pretty=format:%H%x09%h%x09%an%x09%ae%x09%cI%x09%s", fullHash]);
  const [hash, shortHash, author, email, date, ...messageParts] = meta.split("\t");
  const fileOutput = runGit(["--git-dir", barePath, "show", "--name-status", "--format=", "--find-renames", "--find-copies", fullHash]);
  const diff = runGit(["--git-dir", barePath, "show", "--format=", "--patch", "--find-renames", "--find-copies", "--unified=80", fullHash]);
  const files = fileOutput
    ? fileOutput
        .split(/\r?\n/)
        .filter(Boolean)
        .map((line) => {
          const [status, ...parts] = line.split("\t");
          return {
            status,
            path: parts.at(-1) || "",
            previousPath: parts.length > 1 ? parts[0] : "",
          };
        })
    : [];
  return {
    hash,
    shortHash,
    author,
    email,
    date,
    message: messageParts.join("\t"),
    files,
    diff,
  };
}

function branchExists(repo, branch) {
  return getBranches(repo).includes(branch);
}

function resolveBranch(repo, requestedBranch = "") {
  const branch = String(requestedBranch || repo.defaultBranch || "main").trim();
  if (!branchExists(repo, branch)) {
    throw new Error("没有找到这个分支。");
  }
  return branch;
}

function getPathLastCommit(repo, branch, gitPath) {
  const barePath = repoGitPath(repo);
  const args = [
    "--git-dir",
    barePath,
    "log",
    "-1",
    "--pretty=format:%h%x09%H%x09%an%x09%cI%x09%s",
    branch,
  ];
  if (gitPath) args.push("--", gitPath);
  const output = runGit(args);
  if (!output) return null;
  const [hash, fullHash, author, date, ...messageParts] = output.split("\t");
  return { hash, fullHash, author, date, message: messageParts.join("\t") };
}

function getBlobSize(repo, branch, gitPath) {
  const barePath = repoGitPath(repo);
  const output = runGit(["--git-dir", barePath, "cat-file", "-s", `${branch}:${gitPath}`]);
  const size = Number(output);
  return Number.isFinite(size) ? size : 0;
}

function getBranchCompare(repo, baseBranch, headBranch) {
  const barePath = repoGitPath(repo);
  const ahead = Number(runGit(["--git-dir", barePath, "rev-list", "--count", `${baseBranch}..${headBranch}`]) || "0");
  const behind = Number(runGit(["--git-dir", barePath, "rev-list", "--count", `${headBranch}..${baseBranch}`]) || "0");
  const commitOutput = runGit([
    "--git-dir",
    barePath,
    "log",
    "--pretty=format:%h%x09%H%x09%an%x09%cI%x09%s",
    `${baseBranch}..${headBranch}`,
  ]);
  const fileOutput = runGit(["--git-dir", barePath, "diff", "--name-status", "--find-renames", "--find-copies", `${baseBranch}..${headBranch}`]);
  const diff = runGit([
    "--git-dir",
    barePath,
    "diff",
    "--patch",
    "--find-renames",
    "--find-copies",
    "--unified=80",
    `${baseBranch}..${headBranch}`,
  ]);

  const commits = commitOutput
    ? commitOutput.split(/\r?\n/).map((line) => {
        const [hash, fullHash, author, date, ...messageParts] = line.split("\t");
        return { hash, fullHash, author, date, message: messageParts.join("\t") };
      })
    : [];
  const files = fileOutput
    ? fileOutput.split(/\r?\n/).map((line) => {
        const [status, ...parts] = line.split(/\t/);
        return {
          status,
          path: parts.at(-1) || "",
          previousPath: parts.length > 1 ? parts[0] : "",
        };
      })
    : [];

  return { baseBranch, headBranch, ahead, behind, commits, files, diff };
}

function summarizeReviews(reviews = []) {
  return reviews.reduce(
    (summary, review) => {
      if (review.state === "approved") summary.approved += 1;
      else if (review.state === "changes_requested") summary.changesRequested += 1;
      else summary.commented += 1;
      return summary;
    },
    { approved: 0, changesRequested: 0, commented: 0 }
  );
}

function getMergeConflictDetails(repo, pullRequest) {
  if (!branchExists(repo, pullRequest.baseBranch) || !branchExists(repo, pullRequest.headBranch)) {
    return {
      message: "目标分支或来源分支不存在。",
      files: [],
      diff: "",
    };
  }

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "zhua-conflict-"));
  try {
    runGit(["clone", "--quiet", repoGitPath(repo), tempDir]);
    runGit(["checkout", "-q", "-B", pullRequest.baseBranch, `origin/${pullRequest.baseBranch}`], { cwd: tempDir });
    const merge = spawnSync("git", ["merge", "--no-commit", "--no-ff", `origin/${pullRequest.headBranch}`], {
      cwd: tempDir,
      encoding: "utf8",
      windowsHide: true,
    });
    if (merge.status === 0) {
      return { message: "没有检测到冲突。", files: [], diff: "" };
    }

    const filesResult = spawnSync("git", ["diff", "--name-only", "--diff-filter=U"], {
      cwd: tempDir,
      encoding: "utf8",
      windowsHide: true,
    });
    const diffResult = spawnSync("git", ["diff", "--cc", "--unified=80"], {
      cwd: tempDir,
      encoding: "utf8",
      windowsHide: true,
    });
    const files = (filesResult.stdout || "")
      .trim()
      .split(/\r?\n/)
      .filter(Boolean)
      .map((filePath) => ({ path: filePath }));
    return {
      message: (merge.stderr || merge.stdout || "自动合并失败。").trim(),
      files,
      diff: (diffResult.stdout || "").trim(),
    };
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

function checkMergeState(repo, pullRequest) {
  if (pullRequest.status === "merged") return "merged";
  if (pullRequest.status === "closed") return "closed";
  if (!branchExists(repo, pullRequest.baseBranch) || !branchExists(repo, pullRequest.headBranch)) {
    return "conflict";
  }

  const result = spawnSync(
    "git",
    ["--git-dir", repoGitPath(repo), "merge-tree", "--write-tree", pullRequest.baseBranch, pullRequest.headBranch],
    {
      cwd: ROOT,
      encoding: "utf8",
      windowsHide: true,
    }
  );
  return result.status === 0 ? "clean" : "conflict";
}

function mergeStateLabel(state) {
  if (state === "merged") return "已合并";
  if (state === "conflict") return "有冲突";
  if (state === "closed") return "已关闭";
  return "可合并";
}

function normalizeMergeStrategy(value) {
  const strategy = String(value || "merge").trim().toLowerCase();
  return MERGE_STRATEGIES.has(strategy) ? strategy : "";
}

function mergeStrategyLabel(strategy) {
  return {
    merge: "普通合并",
    squash: "压缩合并",
    rebase: "变基合并",
  }[strategy] || "普通合并";
}

function pullRequestSummary(viewer, repo, pullRequest, includeDetails = false) {
  const mergeState = checkMergeState(repo, pullRequest);
  const compare = includeDetails ? getBranchCompare(repo, pullRequest.baseBranch, pullRequest.headBranch) : null;
  const conflicts = includeDetails && mergeState === "conflict" ? getMergeConflictDetails(repo, pullRequest) : null;
  const reviewSummary = summarizeReviews(pullRequest.reviews || []);
  const comments = (pullRequest.comments || []).map((comment) => redactCommentForTakedown(comment, "pull_comment"));
  const lineComments = (pullRequest.lineComments || []).map((comment) => redactCommentForTakedown(comment, "pull_comment"));
  return {
    ...pullRequest,
    comments,
    lineComments,
    mergeState,
    mergeStateLabel: mergeStateLabel(mergeState),
    mergeStrategyLabel: pullRequest.mergeStrategy ? mergeStrategyLabel(pullRequest.mergeStrategy) : "",
    commentCount:
      comments.length +
      lineComments.length +
      (pullRequest.reviews || []).filter((review) => review.body).length,
    reviewSummary,
    subscription: pullRequestSubscriptionSummary(pullRequest, viewer),
    conflicts,
    compare,
  };
}

function mergePullRequest(repo, pullRequest, user, strategy = "merge") {
  const mergeState = checkMergeState(repo, pullRequest);
  if (mergeState !== "clean") {
    throw new Error("这个合并请求当前不能自动合并。");
  }

  const mergeStrategy = normalizeMergeStrategy(strategy);
  if (!mergeStrategy) {
    throw new Error("合并策略只能是 merge、squash 或 rebase。");
  }

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "zhua-merge-"));
  try {
    runGit(["clone", "--quiet", repoGitPath(repo), tempDir]);
    runGit(["config", "user.name", user.displayName || user.username], { cwd: tempDir });
    runGit(["config", "user.email", `${user.username}@zhua.local`], { cwd: tempDir });
    if (mergeStrategy === "rebase") {
      runGit(["checkout", "-q", "-B", pullRequest.headBranch, `origin/${pullRequest.headBranch}`], { cwd: tempDir });
      runGit(["rebase", `origin/${pullRequest.baseBranch}`], { cwd: tempDir });
      runGit(["checkout", "-q", "-B", pullRequest.baseBranch, `origin/${pullRequest.baseBranch}`], { cwd: tempDir });
      runGit(["merge", "--ff-only", pullRequest.headBranch], { cwd: tempDir });
    } else {
      runGit(["checkout", "-q", "-B", pullRequest.baseBranch, `origin/${pullRequest.baseBranch}`], { cwd: tempDir });
      if (mergeStrategy === "squash") {
        runGit(["merge", "--squash", `origin/${pullRequest.headBranch}`], { cwd: tempDir });
        runGit(["commit", "-m", `压缩合并 PR #${pullRequest.number}: ${pullRequest.title}`], { cwd: tempDir });
      } else {
        runGit(["merge", "--no-ff", `origin/${pullRequest.headBranch}`, "-m", `合并 PR #${pullRequest.number}: ${pullRequest.title}`], {
          cwd: tempDir,
        });
      }
    }
    const mergeCommit = runGit(["rev-parse", "HEAD"], { cwd: tempDir });
    runGit(["push", "origin", `HEAD:${pullRequest.baseBranch}`], {
      cwd: tempDir,
      env: {
        ZHUA_ACTOR: user.username,
        ZHUA_BYPASS_PROTECTION: "1",
      },
    });
    pullRequest.status = "merged";
    pullRequest.mergedAt = now();
    pullRequest.mergedBy = user.username;
    pullRequest.mergeCommit = mergeCommit;
    pullRequest.mergeStrategy = mergeStrategy;
    pullRequest.updatedAt = now();
    ensureRepoHttpConfig(repo);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) {
        reject(new Error("请求内容过大。"));
        req.destroy();
      }
    });
    req.on("end", () => {
      if (!body) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(body));
      } catch (error) {
        reject(new Error("JSON 格式不正确。"));
      }
    });
    req.on("error", reject);
  });
}

function readBinaryBody(req, maxBytes = PROFILE_AVATAR_MAX_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error(`上传文件不能超过 ${Math.floor(maxBytes / 1024 / 1024) || 1} MB。`));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function sendJson(res, statusCode, value, extraHeaders = {}) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...extraHeaders,
  });
  res.end(JSON.stringify(value));
}

function sendError(res, statusCode, message, extraHeaders = {}) {
  sendJson(res, statusCode, { error: message }, extraHeaders);
}

function writeGitBackendResponse(res, output) {
  const lfSeparator = output.indexOf("\n\n");
  const crlfSeparator = output.indexOf("\r\n\r\n");
  let headerEnd = -1;

  if (crlfSeparator >= 0 && (lfSeparator < 0 || crlfSeparator <= lfSeparator)) {
    headerEnd = crlfSeparator + 4;
  } else if (lfSeparator >= 0) {
    headerEnd = lfSeparator + 2;
  }

  if (headerEnd < 0) {
    res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    res.end(output);
    return;
  }

  const headerText = output.slice(0, headerEnd).toString("utf8").replace(/\r\n/g, "\n").trimEnd();
  const body = output.slice(headerEnd);
  const headers = {};
  let statusCode = 200;

  for (const line of headerText.split("\n")) {
    const index = line.indexOf(":");
    if (index === -1) continue;
    const key = line.slice(0, index).trim();
    const value = line.slice(index + 1).trim();
    if (key.toLowerCase() === "status") {
      const match = value.match(/^(\d+)/);
      if (match) statusCode = Number(match[1]);
    } else {
      headers[key] = value;
    }
  }

  res.writeHead(statusCode, headers);
  res.end(body);
}

function sendGitAuthRequired(res, message = "Git authentication required") {
  const body = Buffer.from(message, "utf8");
  res.writeHead(401, {
    "Content-Type": "text/plain; charset=utf-8",
    "Content-Length": String(body.length),
    Connection: "close",
    "WWW-Authenticate": 'Basic realm="Zhua Git"',
  });
  res.end(body);
}

function discardRequestBody(req) {
  if (!req.readableEnded) req.resume();
}

function isGitWriteRequest(req, parsedUrl, extraPath) {
  const service = parsedUrl.searchParams.get("service");
  return service === "git-receive-pack" || extraPath.includes("git-receive-pack");
}

function handleGitHttp(req, res, parsedUrl) {
  const pathname = decodeURIComponent(parsedUrl.pathname);
  const match = pathname.match(/^\/git\/([^/]+)\/([^/]+)\.git(\/.*)?$/);

  if (!match) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Git repository not found");
    return;
  }

  let owner;
  let name;
  try {
    owner = safeSegment(match[1]);
    name = safeSegment(match[2]);
  } catch (error) {
    res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
    res.end(error.message);
    return;
  }

  const repo = getStore().getRepository(owner, name);
  if (!repo) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Git repository not found");
    return;
  }

  ensureRepoHttpConfig(repo);
  const extraPath = match[3] || "";
  const isWrite = isGitWriteRequest(req, parsedUrl, extraPath);
  const gitAuth = basicGitAuth(req, isWrite ? "write" : "read");
  const gitUser = gitAuth?.user || null;

  if (isWrite && !canWriteRepo(repo, gitUser)) {
    recordAuditLog({
      req,
      actor: gitUser?.username || "anonymous",
      action: "git.push_denied",
      scope: "git",
      repo,
      detail: "HTTP push 权限校验失败",
      metadata: { method: gitAuth?.method || "none", path: extraPath },
    });
    discardRequestBody(req);
    sendGitAuthRequired(res, "Push 需要拥有写入权限的账号和读写 Git token。");
    return;
  }

  if (!isWrite && !canReadRepo(repo, gitUser)) {
    recordAuditLog({
      req,
      actor: gitUser?.username || "anonymous",
      action: "git.read_denied",
      scope: "git",
      repo,
      detail: "HTTP clone/pull 权限校验失败",
      metadata: { method: gitAuth?.method || "none", path: extraPath },
    });
    discardRequestBody(req);
    sendGitAuthRequired(res, "这个仓库是私有的，请登录后再访问。");
    return;
  }

  if (gitAuth?.method === "token" && !tokenAllowsRepository(gitAuth.token, repo)) {
    recordAuditLog({
      req,
      actor: gitUser?.username || "anonymous",
      action: isWrite ? "git.push_denied" : "git.read_denied",
      scope: "git",
      repo,
      detail: "Git token 不允许访问这个仓库",
      metadata: { method: "token", tokenId: gitAuth.token.id, path: extraPath },
    });
    discardRequestBody(req);
    sendGitAuthRequired(res, "这个 Git token 没有访问当前仓库的权限。");
    return;
  }

  if (isWrite && userNeedsLegalConsent(gitUser)) {
    recordAuditLog({
      req,
      actor: gitUser?.username || "anonymous",
      action: "git.push_denied",
      scope: "git",
      repo,
      detail: "HTTP push 因未确认最新协议被拒绝",
      metadata: { method: gitAuth?.method || "none", path: extraPath },
    });
    discardRequestBody(req);
    sendGitAuthRequired(res, "请先在网页端确认最新用户协议和隐私政策，再进行 push。");
    return;
  }

  const pathInfo = `/${owner}/${name}.git${extraPath}`;
  const env = {
    ...process.env,
    GIT_PROJECT_ROOT: GIT_DIR,
    GIT_HTTP_EXPORT_ALL: "1",
    PATH_INFO: pathInfo,
    QUERY_STRING: parsedUrl.searchParams.toString(),
    REQUEST_METHOD: req.method,
    CONTENT_TYPE: req.headers["content-type"] || "",
    CONTENT_LENGTH: req.headers["content-length"] || "0",
    REMOTE_USER: gitUser?.username || "anonymous",
    REMOTE_ADDR: req.socket.remoteAddress || "",
    SERVER_PROTOCOL: "HTTP/1.1",
  };

  if (req.headers["git-protocol"]) {
    env.GIT_PROTOCOL = req.headers["git-protocol"];
  }

  const child = spawn("git", ["http-backend"], {
    cwd: ROOT,
    env,
    windowsHide: true,
  });
  const chunks = [];
  const errors = [];

  child.stdout.on("data", (chunk) => chunks.push(chunk));
  child.stderr.on("data", (chunk) => errors.push(chunk));
  child.on("error", (error) => {
    res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    res.end(error.message);
  });
  child.on("close", (code) => {
    if (code !== 0) {
      res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      res.end(Buffer.concat(errors).toString("utf8") || "git http-backend failed");
      return;
    }
    recordAuditLog({
      req,
      actor: gitUser?.username || "anonymous",
      action: isWrite ? "git.push" : "git.read",
      scope: "git",
      repo,
      detail: isWrite ? "HTTP push 请求完成" : "HTTP clone/pull 请求完成",
      metadata: {
        method: gitAuth?.method || "anonymous",
        tokenScope: gitAuth?.scope || "",
        path: extraPath,
        service: parsedUrl.searchParams.get("service") || "",
      },
    });
    writeGitBackendResponse(res, Buffer.concat(chunks));
  });

  req.pipe(child.stdin);
}

async function handleApi(req, res, parsedUrl) {
  try {
    const pathname = decodeURIComponent(parsedUrl.pathname);
    const user = authUser(req);
    const host = `${parsedUrl.protocol}//${req.headers.host || `localhost:${PORT}`}`;

    if (req.method === "GET" && pathname === "/api/csrf") {
      const csrfToken = createCsrfToken();
      sendJson(
        res,
        200,
        {
          csrfToken,
          expiresAt: new Date(Date.now() + CSRF_TTL_MS).toISOString(),
        },
        { "Set-Cookie": csrfCookie(csrfToken) }
      );
      return;
    }

    if (!user && !isPublicApiRequest(req, pathname)) {
      requireLogin(res);
      return;
    }

    if (!enforceCsrf(req, res, user, pathname)) {
      return;
    }

    if (!enforceLegalConsentGate(req, res, user, pathname)) {
      return;
    }

    if (req.method === "GET" && pathname === "/api/captcha") {
      const requestedKind = String(parsedUrl.searchParams.get("kind") || "login").trim();
      const kind = ["login", "register", "sms"].includes(requestedKind) ? requestedKind : "login";
      if (
        !enforceAbuseBudget(req, res, {
          scope: `captcha.${kind}`,
          limit: ABUSE_LIMITS.captcha,
          actor: user?.username || "",
          detail: "验证码接口触发高频限制",
        })
      ) {
        return;
      }
      sendJson(res, 200, { captcha: createCaptcha(req, kind, user?.username || "") });
      return;
    }

    if (req.method === "POST" && pathname === "/api/sms/send-code") {
      const body = await readBody(req);
      const testBudgetBypass = isNonProductionTestRequest(req);
      if (
        !testBudgetBypass &&
        !enforceAbuseBudget(req, res, {
          scope: "sms.send",
          limit: ABUSE_LIMITS.smsSend,
          actor: String(body.phone || ""),
          detail: "短信发送接口触发高频限制",
        })
      ) {
        return;
      }
      let phone = "";
      const purpose = normalizeSmsPurpose(body.purpose || "login");
      const registerPrecheck = purpose === "register" && body.precheck === "register-step-1";
      try {
        if (!registerPrecheck) {
          verifyCaptcha(body, req, "sms");
        }
        if (registerPrecheck) {
          const smsUsername = normalizeUsername(body.username || "");
          if (!smsUsername) throw new Error("用户名不能为空。");
        }
        phone = normalizePhone(body.phone);
      } catch (error) {
        sendError(res, 400, error.message);
        return;
      }
      const store = getStore();
      const createdAt = now();
      const ip = requestIp(req);
      const budget = testBudgetBypass ? { ok: true, reason: "test_budget_bypass", current: 0, limit: 0 } : evaluateSmsBudget(phone, ip);
      if (!budget.ok) {
        store.createSmsAttempt({
          id: randomId("sms"),
          phone,
          ip,
          purpose,
          status: "blocked",
          reason: budget.reason,
          createdAt,
        });
        recordAuditLog({
          req,
          actor: user?.username || "anonymous",
          action: "sms.rate_limited",
          scope: "security",
          targetType: "phone",
          targetName: phone,
          detail: "短信发送触发限频或预算限制",
          metadata: budget,
        });
        sendError(res, 429, "短信发送过于频繁，请稍后再试。");
        return;
      }
      const code = generateSmsCode();
      const sendResult = sendSmsCode({ phone, code, purpose });
      store.expireSmsCodes(phone, purpose, createdAt);
      store.createSmsCode({
        id: randomId("smsc"),
        phone,
        purpose,
        codeHash: hashPassword(code),
        ip,
        createdAt,
        expiresAt: new Date(Date.now() + SMS_CODE_TTL_MS).toISOString(),
      });
      store.createSmsAttempt({
        id: randomId("sms"),
        phone,
        ip,
        purpose,
        status: sendResult.status || "accepted",
        reason: testBudgetBypass ? "test_budget_bypass" : sendResult.provider || "local_dry_run",
        createdAt,
      });
      recordAuditLog({
        req,
        actor: user?.username || "anonymous",
        action: "sms.send_requested",
        scope: "security",
        targetType: "phone",
        targetName: maskPhone(phone),
        detail: "短信验证码请求已通过限频检查",
        metadata: { purpose, provider: sendResult.provider || "local_dry_run", testBudgetBypass },
      });
      sendJson(res, 200, {
        ok: true,
        status: sendResult.status || "accepted",
        provider: sendResult.provider || "local_dry_run",
        message: "本地开发环境已记录短信请求，接入短信服务商后可在这里触发真实发送。",
        ...(sendResult.devCode ? { devCode: sendResult.devCode } : {}),
      });
      return;
    }

    if (req.method === "POST" && pathname === "/api/auth/register") {
      const body = await readBody(req);
      let username = "";
      try {
        username = normalizeUsername(body.username || "");
      } catch (error) {
        sendError(res, 400, "用户名只能包含字母、数字、点、横线和下划线。");
        return;
      }
      if (
        !enforceAbuseBudget(req, res, {
          scope: "auth.register",
          limit: ABUSE_LIMITS.authRegister,
          actor: username,
          detail: "注册接口触发高频限制",
        })
      ) {
        return;
      }
      const password = String(body.password || "");
      const displayName = String(body.displayName || username).trim() || username;
      const store = getStore();
      if (!username) {
        sendError(res, 400, "用户名不能为空。");
        return;
      }
      if (password.length < 8) {
        sendError(res, 400, "密码至少需要 8 个字符。");
        return;
      }
      try {
        verifyCaptcha(body, req, "register");
      } catch (error) {
        recordAuditLog({
          req,
          actor: username || "anonymous",
          action: "account.register_captcha_failed",
          scope: "account",
          targetType: "user",
          targetName: username,
          detail: "注册账号时人机验证失败",
        });
        sendError(res, 400, error.message);
        return;
      }
      if (store.getUserByUsername(username)) {
        sendError(res, 409, "这个用户名已经被占用。");
        return;
      }
      let phone = "";
      try {
        phone = verifySmsCode(body, req, "register");
      } catch (error) {
        recordAuditLog({
          req,
          actor: username || "anonymous",
          action: "account.register_sms_failed",
          scope: "account",
          targetType: "user",
          targetName: username,
          detail: "注册账号时短信验证码失败",
        });
        sendError(res, 400, error.message);
        return;
      }

      try {
        validateLegalAgreementBody(body);
      } catch (error) {
        recordAuditLog({
          req,
          actor: username || "anonymous",
          action: "account.register_legal_failed",
          scope: "account",
          targetType: "user",
          targetName: username,
          detail: error.message,
        });
        sendError(res, 400, error.message);
        return;
      }

      const registeredAt = now();
      const registeredUser = store.upsertUser({
        id: randomId("u"),
        username,
        displayName,
        role: "开发者",
        bio: "刚加入爪栈。",
        location: "中国",
        joinedAt: registeredAt.slice(0, 10),
        avatar: "/assets/paw-logo.jpg",
        followers: 0,
        following: 0,
        passwordHash: hashPassword(password),
      });
      recordRequiredLegalConsents(registeredUser, req, "register");
      const session = createSession(registeredUser, req);
      const payload = {
        user: publicUser(registeredUser),
        expiresAt: session.expiresAt,
      };
      if (shouldReturnSessionToken(req)) payload.token = session.token;
      recordAuditLog({
        req,
        actor: registeredUser.username,
        action: "account.register",
        scope: "account",
        targetType: "user",
        targetId: registeredUser.id,
        targetName: registeredUser.username,
        detail: "注册本地账号并创建登录会话",
        metadata: { phone: maskPhone(phone) },
      });
      sendJson(res, 201, payload, { "Set-Cookie": sessionCookie(session) });
      return;
    }

    if (req.method === "POST" && pathname === "/api/auth/login") {
      const body = await readBody(req);
      const loginActor = String(body.username || "anonymous");
      if (
        !enforceAbuseBudget(req, res, {
          scope: "auth.login",
          limit: ABUSE_LIMITS.authLogin,
          actor: loginActor,
          detail: "登录接口触发高频限制",
        })
      ) {
        return;
      }
      try {
        verifyCaptcha(body, req, "login");
      } catch (error) {
        recordAuditLog({
          req,
          actor: String(body.username || "anonymous"),
          action: "account.login_captcha_failed",
          scope: "account",
          targetType: "user",
          targetName: String(body.username || ""),
          detail: error.message,
        });
        sendError(res, 400, error.message);
        return;
      }
      const loginUser = userByUsername(null, body.username);
      if (!loginUser || !verifyPassword(body.password || "", loginUser.passwordHash)) {
        recordAuditLog({
          req,
          actor: String(body.username || "anonymous"),
          action: "account.login_failed",
          scope: "account",
          targetType: "user",
          targetName: String(body.username || ""),
          detail: "登录失败",
        });
        sendError(res, 401, "用户名或密码不正确。");
        return;
      }
      if (isSuspendedUser(loginUser)) {
        recordAuditLog({
          req,
          actor: loginUser.username,
          action: "account.login_blocked",
          scope: "account",
          targetType: "user",
          targetId: loginUser.id,
          targetName: loginUser.username,
          detail: "账号已被封禁，登录被拒绝。",
        });
        sendError(res, 403, loginUser.suspendedReason ? `账号已被封禁：${loginUser.suspendedReason}` : "账号已被封禁，暂时无法登录。");
        return;
      }
      const session = createSession(loginUser, req);
      const payload = {
        user: publicUser(loginUser),
        expiresAt: session.expiresAt,
      };
      if (shouldReturnSessionToken(req)) payload.token = session.token;
      recordAuditLog({
        req,
        actor: loginUser.username,
        action: "account.login",
        scope: "account",
        targetType: "session",
        targetId: session.id,
        targetName: loginUser.username,
        detail: "登录成功并创建会话",
      });
      sendJson(res, 200, payload, { "Set-Cookie": sessionCookie(session) });
      return;
    }

    if (req.method === "POST" && pathname === "/api/auth/logout") {
      const token = sessionToken(req);
      if (token) {
        getStore().deleteSessionByToken(token);
      }
      if (user) {
        recordAuditLog({
          req,
          user,
          action: "account.logout",
          scope: "account",
          targetType: "session",
          targetName: user.username,
          detail: "退出当前登录会话",
        });
      }
      sendJson(res, 200, { ok: true }, { "Set-Cookie": clearSessionCookie() });
      return;
    }

    if (req.method === "GET" && pathname === "/api/auth/me") {
      sendJson(res, 200, { user: publicUser(user) });
      return;
    }

    if (pathname === "/api/legal/consents") {
      if (!user) {
        requireLogin(res);
        return;
      }
      if (req.method === "GET") {
        sendJson(res, 200, {
          documents: legalDocumentDefinitions().map(publicLegalDocument),
          legalConsent: publicLegalConsentStatus(user),
        });
        return;
      }
      if (req.method === "POST") {
        const body = await readBody(req);
        try {
          validateLegalAgreementBody(body);
        } catch (error) {
          sendError(res, 400, error.message);
          return;
        }
        recordRequiredLegalConsents(user, req, "legal-consent");
        sendJson(res, 200, {
          documents: legalDocumentDefinitions().map(publicLegalDocument),
          legalConsent: publicLegalConsentStatus(user),
        });
        return;
      }
      sendError(res, 405, "协议确认接口只支持读取和提交。");
      return;
    }

    if (pathname === "/api/user/profile/avatar-upload") {
      if (!user) {
        requireLogin(res);
        return;
      }
      if (req.method !== "POST") {
        sendError(res, 405, "头像上传接口只支持 POST。");
        return;
      }
      if (
        !enforceAbuseBudget(req, res, {
          scope: "user.profile",
          limit: ABUSE_LIMITS.profile,
          actor: user.username,
          detail: "头像上传接口触发高频限制",
        })
      ) {
        return;
      }
      const rawContentType = String(req.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
      let uploadFileName = "";
      try {
        uploadFileName = decodeURIComponent(String(req.headers["x-zhua-filename"] || "").trim());
      } catch (error) {
        uploadFileName = "";
      }
      const contentType = rawContentType || profileAvatarUploadTypeFromFilename(uploadFileName);
      const extension = profileAvatarExtension(contentType);
      if (!extension) {
        sendError(res, 400, "头像只支持 JPG、PNG、WebP 或 GIF。");
        return;
      }
      let buffer;
      try {
        buffer = await readBinaryBody(req, PROFILE_AVATAR_MAX_BYTES);
      } catch (error) {
        sendError(res, 413, error.message);
        return;
      }
      if (!buffer.length) {
        sendError(res, 400, "请选择要上传的头像图片。");
        return;
      }
      const avatarUrl = saveUploadedAvatar(user, buffer, extension);
      sendJson(res, 201, {
        ok: true,
        avatarUrl,
        bytes: buffer.length,
        contentType,
      });
      return;
    }

    if (pathname === "/api/user/profile") {
      if (!user) {
        requireLogin(res);
        return;
      }
      if (req.method === "GET") {
        sendJson(res, 200, { user: publicUser(user) });
        return;
      }
      if (req.method === "PATCH") {
        const body = await readBody(req);
        if (
          !enforceAbuseBudget(req, res, {
            scope: "user.profile",
            limit: ABUSE_LIMITS.profile,
            actor: user.username,
            detail: "用户资料审核接口触发高频限制",
          })
        ) {
          return;
        }
        let allowedFields;
        try {
          allowedFields = {
            displayName: plainText(body.displayName, 80),
            bio: plainText(body.bio, 500),
            avatar: safeAvatarValue(body.avatar),
          };
        } catch (error) {
          sendError(res, 400, error.message);
          return;
        }
        if (rejectSuspiciousText(res, `${allowedFields.displayName}\n${allowedFields.bio}`, "用户资料")) {
          return;
        }
        const pending = [];
        for (const [fieldName, value] of Object.entries(allowedFields)) {
          if (!value) continue;
          pending.push(createModerationEntry("user_profile", user.username, fieldName, user.username, value));
        }
        if (!pending.length) {
          sendError(res, 400, "请提交需要审核的昵称、简介或头像地址。");
          return;
        }
        recordAuditLog({
          req,
          user,
          action: "profile.review_requested",
          scope: "account",
          targetType: "user",
          targetId: user.id,
          targetName: user.username,
          detail: "提交用户资料审核",
          metadata: { fields: pending.map((item) => item.fieldName) },
        });
        sendJson(res, 202, { ok: true, pending: pending.map(publicModerationRecord) });
        return;
      }
      sendError(res, 405, "用户资料接口只支持查看和提交审核。");
      return;
    }

    const userSshKeyMatch = pathname.match(/^\/api\/user\/ssh-keys(?:\/([^/]+))?$/);
    if (userSshKeyMatch) {
      if (!user) {
        requireLogin(res);
        return;
      }
      const store = getStore();
      const keyId = userSshKeyMatch[1] ? decodeURIComponent(userSshKeyMatch[1]) : "";
      if (req.method === "GET" && !keyId) {
        sendJson(res, 200, { keys: store.listSshKeys(user.username) });
        return;
      }
      if (req.method === "POST" && !keyId) {
        const body = await readBody(req);
        const publicKey = String(body.publicKey || "").trim();
        if (!/^(ssh-ed25519|ssh-rsa|ecdsa-sha2-nistp(256|384|521))\s+[A-Za-z0-9+/=]+(?:\s+.*)?$/.test(publicKey)) {
          sendError(res, 400, "SSH 公钥格式不正确。");
          return;
        }
        const fingerprint = sshFingerprint(publicKey);
        let key;
        try {
          key = store.createSshKey({
            id: randomId("ssh"),
            username: user.username,
            name: plainText(body.name, 80) || "SSH key",
            publicKey,
            fingerprint,
            createdAt: now(),
          });
        } catch (error) {
          if (String(error && error.message).includes("UNIQUE constraint failed: ssh_keys.fingerprint")) {
            sendError(res, 409, "这把 SSH 公钥已经添加过。");
            return;
          }
          throw error;
        }
        recordAuditLog({
          req,
          user,
          action: "ssh_key.created",
          scope: "security",
          targetType: "ssh_key",
          targetId: key.id,
          targetName: key.name,
          detail: "添加 SSH 公钥",
          metadata: { fingerprint: key.fingerprint },
        });
        sendJson(res, 201, { key, keys: store.listSshKeys(user.username) });
        return;
      }
      if (req.method === "DELETE" && keyId) {
        const revoked = store.revokeSshKey(keyId, user.username, now());
        if (!revoked) {
          sendError(res, 404, "没有找到这把 SSH key。");
          return;
        }
        recordAuditLog({
          req,
          user,
          action: "ssh_key.revoked",
          scope: "security",
          targetType: "ssh_key",
          targetId: keyId,
          targetName: keyId,
          detail: "撤销 SSH 公钥",
        });
        sendJson(res, 200, { ok: true, keys: store.listSshKeys(user.username) });
        return;
      }
      sendError(res, 405, "SSH key 接口只支持查看、添加和撤销。");
      return;
    }

    const moderationMatch = pathname.match(/^\/api\/admin\/moderation(?:\/([^/]+))?$/);
    if (moderationMatch) {
      if (!user) {
        requireLogin(res);
        return;
      }
      if (!canReviewContent(user)) {
        requireForbidden(res, "只有平台维护者可以处理审核队列。");
        return;
      }
      const store = getStore();
      const moderationId = moderationMatch[1] ? decodeURIComponent(moderationMatch[1]) : "";
      if (req.method === "GET" && !moderationId) {
        const status = String(parsedUrl.searchParams.get("status") || "pending").trim();
        const subjectType = String(parsedUrl.searchParams.get("subjectType") || "").trim();
        const result = store.queryModerationRecords({
          status: status === "all" ? "" : status,
          subjectType,
          page: parsedUrl.searchParams.get("page"),
          pageSize: parsedUrl.searchParams.get("pageSize") || 30,
        });
        sendJson(res, 200, {
          moderation: result.moderation.map(publicModerationRecord),
          pagination: result.pagination,
          meta: moderationAdminMeta(store),
        });
        return;
      }
      if (req.method === "PATCH" && moderationId) {
        const body = await readBody(req);
        const action = String(body.action || "").trim();
        const status = MODERATION_ACTION_STATUS[action];
        if (!status) {
          sendError(res, 400, "请选择 approve、reject、hide、archive 或 takedown。");
          return;
        }
        const record = store.getModerationRecord(moderationId);
        if (!record) {
          sendError(res, 404, "没有找到这条审核记录。");
          return;
        }
        const updated = applyModerationDecision(record, status, user, plainText(body.reason, 300));
        recordAuditLog({
          req,
          user,
          action: `moderation.${status}`,
          scope: "moderation",
          targetType: record.subjectType,
          targetId: record.subjectId,
          targetName: record.fieldName,
          detail: status === "approved" ? "审核通过" : `审核处理为 ${status}`,
          metadata: { moderationId: record.id, status },
        });
        sendJson(res, 200, { record: publicModerationRecord(updated) });
        return;
      }
      if (req.method === "DELETE" && moderationId) {
        const record = store.getModerationRecord(moderationId);
        if (!record) {
          sendError(res, 404, "没有找到这条审核记录。");
          return;
        }
        const archivedAt = now();
        let removedTarget = false;
        if (record.subjectType === "marketplace_asset") {
          const asset = store.getMarketplaceAssetById(record.subjectId);
          if (asset) {
            store.deleteMarketplaceAsset(asset.id);
            removedTarget = true;
          }
        } else if (record.subjectType === "marketplace_comment") {
          const [assetId, commentId] = String(record.subjectId || "").split(":");
          if (assetId && commentId) {
            const comment = store.getMarketplaceAssetComment(assetId, commentId);
            if (comment && !comment.deletedAt) {
              store.updateMarketplaceAssetComment(assetId, commentId, {
                deletedAt: archivedAt,
                updatedAt: archivedAt,
              });
              removedTarget = true;
            }
          }
        }
        const updated = store.updateModerationRecord(record.id, {
          status: "archived",
          reviewedBy: user.username,
          reviewedAt: archivedAt,
          rejectReason: "管理员删除待审核内容。",
          updatedAt: archivedAt,
        });
        recordAuditLog({
          req,
          user,
          action: "moderation.deleted",
          scope: "moderation",
          targetType: record.subjectType,
          targetId: record.subjectId,
          targetName: record.fieldName,
          detail: "删除待审核内容并归档审核记录",
          metadata: { moderationId: record.id, removedTarget },
        });
        sendJson(res, 200, { ok: true, removedTarget, record: publicModerationRecord(updated) });
        return;
      }
      sendError(res, 405, "审核接口只支持查看、处理和删除。");
      return;
    }

    if (req.method === "POST" && pathname === "/api/reports") {
      const body = await readBody(req);
      const targetType = String(body.targetType || "").trim();
      const targetId = String(body.targetId || "").trim();
      if (!REPORT_TARGET_TYPES.has(targetType)) {
        sendError(res, 400, "举报对象类型不支持。");
        return;
      }
      if (!targetId || targetId.length > 300) {
        sendError(res, 400, "举报对象标识不能为空，且最多 300 个字符。");
        return;
      }
      const reason = plainText(body.reason, 120);
      const detail = plainText(body.detail, 1000);
      if (!reason) {
        sendError(res, 400, "请填写举报原因。");
        return;
      }
      const store = getStore();
      const report = store.createModerationReport({
        id: randomId("mr"),
        reporter: user?.username || "",
        targetType,
        targetId,
        reason,
        detail,
        status: "pending",
        createdAt: now(),
      });
      recordAuditLog({
        req,
        actor: user?.username || "anonymous",
        action: "moderation.report.created",
        scope: "moderation",
        targetType,
        targetId,
        targetName: targetId,
        detail: reason,
        metadata: { reportId: report.id },
      });
      sendJson(res, 201, { report: publicModerationReport(report) });
      return;
    }

    const adminReportsMatch = pathname.match(/^\/api\/admin\/reports(?:\/([^/]+))?$/);
    if (adminReportsMatch) {
      if (!user) {
        requireLogin(res);
        return;
      }
      if (!canReviewContent(user)) {
        requireForbidden(res, "只有平台维护者可以处理举报。");
        return;
      }
      const store = getStore();
      const reportId = adminReportsMatch[1] ? decodeURIComponent(adminReportsMatch[1]) : "";
      if (req.method === "GET" && !reportId) {
        const result = store.queryModerationReports({
          status: String(parsedUrl.searchParams.get("status") || "all").trim(),
          targetType: String(parsedUrl.searchParams.get("targetType") || "").trim(),
          page: parsedUrl.searchParams.get("page"),
          pageSize: parsedUrl.searchParams.get("pageSize") || 50,
        });
        sendJson(res, 200, { reports: result.reports.map(publicModerationReport), pagination: result.pagination });
        return;
      }
      if (req.method === "PATCH" && reportId) {
        const body = await readBody(req);
        const status = String(body.status || body.action || "").trim();
        if (!["pending", "processing", "rejected", "confirmed"].includes(status)) {
          sendError(res, 400, "举报状态只能是 pending、processing、rejected 或 confirmed。");
          return;
        }
        const report = store.getModerationReport(reportId);
        if (!report) {
          sendError(res, 404, "没有找到这条举报。");
          return;
        }
        const handledAt = now();
        const updated = store.updateModerationReport(report.id, {
          status,
          handledBy: user.username,
          handledAt,
        });
        let takedown = null;
        if (status === "confirmed" && isTruthyAgreement(body.takedown)) {
          takedown = store.createTakedown({
            id: randomId("td"),
            targetType: report.targetType,
            targetId: report.targetId,
            reason: plainText(body.reason, 500) || report.reason,
            status: "active",
            createdBy: user.username,
            createdAt: handledAt,
          });
        }
        recordAuditLog({
          req,
          user,
          action: takedown ? "moderation.report.confirmed_takedown" : `moderation.report.${status}`,
          scope: "moderation",
          targetType: report.targetType,
          targetId: report.targetId,
          targetName: report.targetId,
          detail: takedown ? "确认举报并下架对象" : "更新举报处理状态",
          metadata: { reportId: report.id, takedownId: takedown?.id || "" },
        });
        sendJson(res, 200, { report: publicModerationReport(updated), takedown: publicTakedown(takedown) });
        return;
      }
      sendError(res, 405, "举报后台接口只支持查看和处理。");
      return;
    }

    const adminTakedownsMatch = pathname.match(/^\/api\/admin\/takedowns(?:\/([^/]+))?$/);
    if (adminTakedownsMatch) {
      if (!user) {
        requireLogin(res);
        return;
      }
      if (!canReviewContent(user)) {
        requireForbidden(res, "只有平台维护者可以处理下架记录。");
        return;
      }
      const store = getStore();
      const takedownId = adminTakedownsMatch[1] ? decodeURIComponent(adminTakedownsMatch[1]) : "";
      if (req.method === "GET" && !takedownId) {
        const result = store.queryTakedowns({
          status: String(parsedUrl.searchParams.get("status") || "all").trim(),
          targetType: String(parsedUrl.searchParams.get("targetType") || "").trim(),
          page: parsedUrl.searchParams.get("page"),
          pageSize: parsedUrl.searchParams.get("pageSize") || 50,
        });
        sendJson(res, 200, { takedowns: result.takedowns.map(publicTakedown), pagination: result.pagination });
        return;
      }
      if (req.method === "POST" && !takedownId) {
        const body = await readBody(req);
        const targetType = String(body.targetType || "").trim();
        const targetId = String(body.targetId || "").trim();
        if (!REPORT_TARGET_TYPES.has(targetType)) {
          sendError(res, 400, "下架对象类型不支持。");
          return;
        }
        if (!targetId || targetId.length > 300) {
          sendError(res, 400, "下架对象标识不能为空，且最多 300 个字符。");
          return;
        }
        const reason = plainText(body.reason, 500);
        if (!reason) {
          sendError(res, 400, "请填写下架原因。");
          return;
        }
        const takedown = store.createTakedown({
          id: randomId("td"),
          targetType,
          targetId,
          reason,
          status: "active",
          createdBy: user.username,
          createdAt: now(),
        });
        recordAuditLog({
          req,
          user,
          action: "takedown.created",
          scope: "moderation",
          targetType,
          targetId,
          targetName: targetId,
          detail: reason,
          metadata: { takedownId: takedown.id },
        });
        sendJson(res, 201, { takedown: publicTakedown(takedown) });
        return;
      }
      if (req.method === "DELETE" && takedownId) {
        const existing = store.getTakedown(takedownId);
        if (!existing) {
          sendError(res, 404, "没有找到这条下架记录。");
          return;
        }
        const takedown = store.liftTakedown(existing.id, user.username, now());
        recordAuditLog({
          req,
          user,
          action: "takedown.lifted",
          scope: "moderation",
          targetType: existing.targetType,
          targetId: existing.targetId,
          targetName: existing.targetId,
          detail: "解除下架",
          metadata: { takedownId: existing.id },
        });
        sendJson(res, 200, { takedown: publicTakedown(takedown) });
        return;
      }
      sendError(res, 405, "下架接口只支持查看、创建和解除。");
      return;
    }

    if (req.method === "GET" && pathname === "/api/admin/audit") {
      if (!user) {
        requireLogin(res);
        return;
      }
      if (!canReviewContent(user)) {
        requireForbidden(res, "只有平台维护者可以查看平台审计日志。");
        return;
      }
      const result = getStore().queryAuditLogs(auditListOptions(parsedUrl.searchParams));
      sendJson(res, 200, {
        ...result,
        auditLogs: result.auditLogs.map(publicAuditLog),
        meta: {
          scopes: ["all", "account", "security", "repository", "git", "moderation", "marketplace", "community", "system"],
        },
      });
      return;
    }

    const adminUserSuspensionMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)\/suspension$/);
    if (adminUserSuspensionMatch) {
      if (!user) {
        requireLogin(res);
        return;
      }
      if (!canReviewContent(user)) {
        requireForbidden(res, "只有平台维护者可以封禁或解封账号。");
        return;
      }
      const targetUsername = decodeURIComponent(adminUserSuspensionMatch[1]);
      const store = getStore();
      const targetUser = store.getUserByUsername(targetUsername);
      if (!targetUser) {
        sendError(res, 404, "没有找到这个用户。");
        return;
      }
      if (usernameKey(targetUser.username) === usernameKey(user.username)) {
        sendError(res, 400, "不能封禁或解封当前登录账号。");
        return;
      }
      if (req.method === "POST") {
        const body = await readBody(req);
        const reason = plainText(body.reason, 500);
        if (!reason) {
          sendError(res, 400, "请填写封禁原因。");
          return;
        }
        const suspendedAt = now();
        const updatedUser = store.updateUserStatus(targetUser.username, {
          status: "suspended",
          suspendedReason: reason,
          suspendedBy: user.username,
          suspendedAt,
        });
        const revokedSessions = store.deleteSessionsByUsername(targetUser.username);
        recordAuditLog({
          req,
          user,
          action: "user.suspended",
          scope: "moderation",
          targetType: "user",
          targetId: targetUser.id,
          targetName: targetUser.username,
          detail: reason,
          metadata: { revokedSessions },
        });
        sendJson(res, 200, { user: publicUser(updatedUser), revokedSessions });
        return;
      }
      if (req.method === "DELETE") {
        const updatedUser = store.updateUserStatus(targetUser.username, {
          status: "active",
        });
        recordAuditLog({
          req,
          user,
          action: "user.unsuspended",
          scope: "moderation",
          targetType: "user",
          targetId: targetUser.id,
          targetName: targetUser.username,
          detail: "解除账号封禁",
        });
        sendJson(res, 200, { user: publicUser(updatedUser) });
        return;
      }
      sendError(res, 405, "账号封禁接口只支持封禁和解封。");
      return;
    }

    if (req.method === "GET" && pathname === "/api/rankings") {
      sendJson(res, 200, getStore().getMarketplaceRankings(parsedUrl.searchParams.get("limit") || 10));
      return;
    }

    const groupMatch = pathname.match(/^\/api\/groups(?:\/([^/]+)(?:\/members(?:\/([^/]+))?)?)?$/);
    if (groupMatch) {
      const store = getStore();
      const groupSlug = groupMatch[1] ? decodeURIComponent(groupMatch[1]) : "";
      const memberName = groupMatch[2] ? decodeURIComponent(groupMatch[2]) : "";
      const group = groupSlug ? store.getAssetGroupBySlug(groupSlug) : null;
      if (groupSlug && !group) {
        sendError(res, 404, "没有找到这个小组。");
        return;
      }
      if (req.method === "GET") {
        if (group) {
          sendJson(res, 200, { group: publicAssetGroup(group, user) });
          return;
        }
        sendJson(res, 200, { groups: store.listAssetGroups().map((item) => publicAssetGroup(item, user)) });
        return;
      }
      if (!user) {
        requireLogin(res);
        return;
      }
      if (req.method === "POST" && !groupSlug) {
        const body = await readBody(req);
        const name = plainText(body.name, 80);
        if (!name) {
          sendError(res, 400, "小组名称不能为空。");
          return;
        }
        const slug = uniqueMarketplaceSlug({ getMarketplaceAssetBySlug: (value) => store.getAssetGroupBySlug(value) }, body.slug || slugFromText(name, "team"));
        const createdAt = now();
        const created = store.createAssetGroup({
          id: randomId("grp"),
          name,
          slug,
          description: plainText(body.description, 500),
          leader: user.username,
          createdAt,
          updatedAt: createdAt,
        });
        recordAuditLog({
          req,
          user,
          action: "asset_group.created",
          scope: "community",
          targetType: "asset_group",
          targetId: created.id,
          targetName: created.slug,
          detail: "创建 Skill/Agent 小组",
        });
        sendJson(res, 201, { group: publicAssetGroup(created, user) });
        return;
      }
      if (group && req.method === "PATCH" && !memberName) {
        if (!canManageAssetGroup(group, user)) {
          requireForbidden(res, "只有小组队长可以修改小组。");
          return;
        }
        const body = await readBody(req);
        const updated = store.updateAssetGroup(group.id, {
          name: plainText(body.name, 80) || group.name,
          description: plainText(body.description, 500),
          updatedAt: now(),
        });
        recordAuditLog({
          req,
          user,
          action: "asset_group.updated",
          scope: "community",
          targetType: "asset_group",
          targetId: updated.id,
          targetName: updated.slug,
          detail: "修改 Skill/Agent 小组资料",
        });
        sendJson(res, 200, { group: publicAssetGroup(updated, user) });
        return;
      }
      if (group && req.method === "DELETE" && !memberName && !pathname.includes("/members")) {
        if (!canManageAssetGroup(group, user)) {
          requireForbidden(res, "只有小组队长可以删除小组。");
          return;
        }
        const memberCount = store.listAssetGroupMembers(group.id).length;
        const attachedAssets = store.queryMarketplaceAssets({ groupId: group.id, status: "" }).assets.length;
        store.deleteAssetGroup(group.id);
        recordAuditLog({
          req,
          user,
          action: "asset_group.deleted",
          scope: "community",
          targetType: "asset_group",
          targetId: group.id,
          targetName: group.slug,
          detail: "解散 Skill/Agent 小组",
          metadata: { memberCount, detachedAssets: attachedAssets },
        });
        sendJson(res, 200, { ok: true });
        return;
      }
      if (group && pathname.includes("/members")) {
        if (req.method === "POST" && !memberName) {
          if (!canManageAssetGroup(group, user)) {
            requireForbidden(res, "只有小组队长可以邀请成员。");
            return;
          }
          const body = await readBody(req);
          const username = normalizeUsername(body.username || "");
          if (!store.getUserByUsername(username)) {
            sendError(res, 404, "没有找到这个用户。");
            return;
          }
          const members = store.listAssetGroupMembers(group.id);
          if (!store.getAssetGroupMember(group.id, username) && members.length >= ASSET_GROUP_MEMBER_LIMIT) {
            sendError(res, 400, `一个小组最多 ${ASSET_GROUP_MEMBER_LIMIT} 人。`);
            return;
          }
          const member = store.upsertAssetGroupMember({ groupId: group.id, username, role: "member", createdAt: now() });
          recordAuditLog({
            req,
            user,
            action: "asset_group.member_added",
            scope: "community",
            targetType: "asset_group_member",
            targetId: `${group.id}:${username}`,
            targetName: `${group.slug}/${username}`,
            detail: "邀请成员加入 Skill/Agent 小组",
            metadata: { groupId: group.id, username },
          });
          sendJson(res, 201, { member, group: publicAssetGroup(group, user) });
          return;
        }
        if (req.method === "DELETE" && memberName) {
          const username = normalizeUsername(memberName);
          const isSelfExit = usernameKey(username) === usernameKey(user.username);
          if (!isSelfExit && !canManageAssetGroup(group, user)) {
            requireForbidden(res, "只有小组队长可以移除成员。");
            return;
          }
          if (usernameKey(username) === usernameKey(group.leader)) {
            sendError(res, 400, "不能移除小组队长。");
            return;
          }
          const removed = store.deleteAssetGroupMember(group.id, username);
          if (!removed) {
            sendError(res, 404, "没有找到这个小组成员。");
            return;
          }
          recordAuditLog({
            req,
            user,
            action: isSelfExit ? "asset_group.member_left" : "asset_group.member_removed",
            scope: "community",
            targetType: "asset_group_member",
            targetId: `${group.id}:${username}`,
            targetName: `${group.slug}/${username}`,
            detail: isSelfExit ? "成员退出 Skill/Agent 小组" : "移除 Skill/Agent 小组成员",
            metadata: { groupId: group.id, username },
          });
          sendJson(res, 200, { ok: true, group: publicAssetGroup(group, user) });
          return;
        }
      }
      sendError(res, 405, "小组接口暂不支持这个操作。");
      return;
    }

    const marketplaceCommentMatch = pathname.match(/^\/api\/marketplace\/([^/]+)\/comments\/([^/]+)$/);
    if (marketplaceCommentMatch) {
      const store = getStore();
      const slug = decodeURIComponent(marketplaceCommentMatch[1]);
      const commentId = decodeURIComponent(marketplaceCommentMatch[2]);
      const asset = store.getMarketplaceAssetBySlug(slug);
      if (!asset) {
        sendError(res, 404, "没有找到这个 Skill/Agent。");
        return;
      }
      if (!canViewMarketplaceAsset(asset, user)) {
        requireForbidden(res, "你没有权限操作这个 Skill/Agent 评论。");
        return;
      }
      if (!user) {
        requireLogin(res);
        return;
      }
      if (req.method !== "DELETE") {
        sendError(res, 405, "Skill/Agent 评论详情接口只支持删除。");
        return;
      }
      const comment = store.getMarketplaceAssetComment(asset.id, commentId);
      if (!comment || comment.deletedAt) {
        sendError(res, 404, "没有找到这条评论。");
        return;
      }
      if (!canReviewContent(user) && usernameKey(comment.author) !== usernameKey(user.username)) {
        requireForbidden(res, "只有评论作者或维护者可以删除评论。");
        return;
      }
      const updatedAt = now();
      store.updateMarketplaceAssetComment(asset.id, comment.id, {
        deletedAt: updatedAt,
        updatedAt,
      });
      recordAuditLog({
        req,
        user,
        action: "marketplace.comment_deleted",
        scope: "marketplace",
        targetType: "marketplace_comment",
        targetId: comment.id,
        targetName: asset.slug,
        detail: "删除 Skill/Agent 评论",
        metadata: { assetId: asset.id, assetSlug: asset.slug, author: comment.author },
      });
      sendJson(res, 200, { ok: true, asset: publicMarketplaceAsset(asset, user, { includeBody: true, includeComments: true, includeVersions: true }) });
      return;
    }

    const marketplaceMatch = pathname.match(/^\/api\/marketplace(?:\/([^/]+)(?:\/(comments|favorite|rating))?)?$/);
    if (marketplaceMatch) {
      const store = getStore();
      const slug = marketplaceMatch[1] ? decodeURIComponent(marketplaceMatch[1]) : "";
      const child = marketplaceMatch[2] || "";
      const asset = slug ? store.getMarketplaceAssetBySlug(slug) : null;
      if (slug && !asset) {
        sendError(res, 404, "没有找到这个 Skill/Agent。");
        return;
      }
      if (asset && !canViewMarketplaceAsset(asset, user)) {
        if (req.method === "GET") {
          sendError(res, 404, "没有找到这个 Skill/Agent。");
        } else {
          requireForbidden(res, "你没有权限操作这个 Skill/Agent。");
        }
        return;
      }
      if (req.method === "GET" && !slug) {
        const requestedStatus = String(parsedUrl.searchParams.get("status") || "approved").trim();
        const status = canReviewContent(user) && requestedStatus === "all" ? "" : requestedStatus || "approved";
        const result = store.queryMarketplaceAssets({
          type: parsedUrl.searchParams.get("type") || "",
          status,
          q: parsedUrl.searchParams.get("q") || "",
          page: parsedUrl.searchParams.get("page"),
          pageSize: parsedUrl.searchParams.get("pageSize") || 24,
        });
        sendJson(res, 200, {
          assets: result.assets.filter((item) => canViewMarketplaceAsset(item, user)).map((item) => publicMarketplaceAsset(item, user)),
          pagination: result.pagination,
        });
        return;
      }
      if (req.method === "GET" && asset && !child) {
        sendJson(res, 200, { asset: publicMarketplaceAsset(asset, user, { includeBody: true, includeComments: true, includeVersions: true }) });
        return;
      }
      if (req.method === "GET" && asset && child === "comments") {
        const comments = store
          .listMarketplaceAssetComments(asset.id, canEditMarketplaceAsset(asset, user) || canReviewContent(user) ? {} : { status: "approved" })
          .map((comment) => {
            const commentTakedown = activeTakedown("skill_agent_comment", comment.id);
            return {
              ...comment,
              body: commentTakedown && !canReviewContent(user) ? "" : comment.body,
              takedown: commentTakedown ? publicTakedown(commentTakedown) : null,
            };
          });
        sendJson(res, 200, { comments });
        return;
      }
      if (!user) {
        requireLogin(res);
        return;
      }
      if (req.method === "POST" && !slug) {
        const body = await readBody(req);
        if (
          !enforceAbuseBudget(req, res, {
            scope: "marketplace.asset",
            limit: ABUSE_LIMITS.marketplaceAsset,
            actor: user.username,
            detail: "Skill/Agent 提交接口触发高频限制",
          })
        ) {
          return;
        }
        const type = assetType(body.type);
        let title = "";
        let summary = "";
        let assetBody = "";
        let installText = "";
        let runExample = "";
        let compatibility = "";
        let riskFlags = [];
        let customSlug = "";
        let manifest = null;
        let scan = null;
        let packageSha256 = "";
        try {
          title = limitedPlainText(body.title, MARKETPLACE_TITLE_LIMIT, "名称");
          summary = limitedPlainText(body.summary, MARKETPLACE_SUMMARY_LIMIT, "简介");
          assetBody = limitedPlainText(body.body, MARKETPLACE_BODY_LIMIT, "正文");
          installText = limitedPlainText(body.installText || body.install || "", 1200, "安装说明");
          runExample = limitedPlainText(body.runExample || "", 1200, "运行示例");
          compatibility = limitedPlainText(body.compatibility || "", 400, "兼容环境");
          riskFlags = parseRiskFlags(body.riskFlags || body.risks || "");
          customSlug = marketplaceSlug(body.slug);
          manifest = validateMarketplaceManifest(
            parseMarketplaceManifestInput(body, {
              type,
              title,
              summary,
              slug: customSlug,
              compatibility,
              riskFlags,
            }),
            type
          );
          scan = scanMarketplaceAsset({ manifest, title, summary, body: assetBody, installText, runExample, compatibility, riskFlags });
          packageSha256 = marketplaceChecksum(manifest, assetBody);
        } catch (error) {
          sendError(res, 400, error.message);
          return;
        }
        if (!title || !summary) {
          sendError(res, 400, "标题和简介不能为空。");
          return;
        }
        if (textHasImageReference(summary) || textHasImageReference(assetBody) || textHasImageReference(installText) || textHasImageReference(runExample)) {
          sendError(res, 400, "Skill/Agent 说明暂不接收图片内容，请提交纯文字。");
          return;
        }
        if (rejectSuspiciousText(res, `${title}\n${summary}\n${assetBody}\n${installText}\n${runExample}\n${compatibility}\n${riskFlags.join("\n")}`, "Skill/Agent 内容")) {
          return;
        }
        const groupSlugOrId = String(body.groupSlug || body.groupId || "").trim();
        let ownerType = "user";
        let ownerUsername = user.username;
        let groupId = null;
        if (groupSlugOrId) {
          const group = store.getAssetGroupBySlug(groupSlugOrId) || store.getAssetGroupById(groupSlugOrId);
          if (!group || !store.getAssetGroupMember(group.id, user.username)) {
            sendError(res, 403, "只有小组成员可以把内容归属到这个小组。");
            return;
          }
          ownerType = "group";
          ownerUsername = group.leader;
          groupId = group.id;
        }
        const createdAt = now();
        const created = store.createMarketplaceAsset({
          id: randomId("ma"),
          type,
          title,
          slug: uniqueMarketplaceSlug(store, customSlug || slugFromText(title, type)),
          summary,
          body: assetBody,
          installText: installText || `skill install ${manifest.name}`,
          runExample,
          compatibility,
          riskFlags,
          manifest,
          packageSha256,
          securityStatus: scan.status,
          securityScore: scan.score,
          securityReport: scan.report,
          ownerType,
          ownerUsername,
          groupId,
          author: user.username,
          status: "pending",
          createdAt,
          updatedAt: createdAt,
        });
        createModerationEntry("marketplace_asset", created.id, "body", user.username, `${title}\n${summary}\n${assetBody}\n${installText}\n${runExample}\n${compatibility}\n${riskFlags.join("\n")}`);
        recordAuditLog({
          req,
          user,
          action: `${type}.submitted`,
          scope: "marketplace",
          targetType: "marketplace_asset",
          targetId: created.id,
          targetName: created.slug,
          detail: "提交 Skill/Agent 等待审核",
          metadata: { securityStatus: scan.status, securityScore: scan.score, packageSha256 },
        });
        sendJson(res, 202, { asset: publicMarketplaceAsset(created, user, { includeBody: true, includeVersions: true }) });
        return;
      }
      if (asset && req.method === "PATCH" && !child) {
        if (!canEditMarketplaceAsset(asset, user)) {
          requireForbidden(res, "只有作者、小组队长或维护者可以编辑。");
          return;
        }
        const body = await readBody(req);
        if (
          !enforceAbuseBudget(req, res, {
            scope: "marketplace.asset",
            limit: ABUSE_LIMITS.marketplaceAsset,
            actor: user.username,
            detail: "Skill/Agent 编辑接口触发高频限制",
          })
        ) {
          return;
        }
        let changes;
        try {
          const nextType = asset.type;
          const nextTitle = Object.hasOwn(body, "title") ? limitedPlainText(body.title, MARKETPLACE_TITLE_LIMIT, "名称") || asset.title : asset.title;
          const nextSummary = Object.hasOwn(body, "summary") ? limitedPlainText(body.summary, MARKETPLACE_SUMMARY_LIMIT, "简介") || asset.summary : asset.summary;
          const nextBody = Object.hasOwn(body, "body") ? limitedPlainText(body.body, MARKETPLACE_BODY_LIMIT, "正文") || asset.body : asset.body;
          const nextInstallText =
            Object.hasOwn(body, "installText") || Object.hasOwn(body, "install")
              ? limitedPlainText(body.installText || body.install || "", 1200, "安装说明")
              : asset.installText;
          const nextRunExample = Object.hasOwn(body, "runExample") ? limitedPlainText(body.runExample, 1200, "运行示例") : asset.runExample;
          const nextCompatibility = Object.hasOwn(body, "compatibility") ? limitedPlainText(body.compatibility, 400, "兼容环境") : asset.compatibility;
          const nextRiskFlags = Object.hasOwn(body, "riskFlags") || Object.hasOwn(body, "risks") ? parseRiskFlags(body.riskFlags || body.risks || "") : asset.riskFlags;
          const nextManifest = validateMarketplaceManifest(
            parseMarketplaceManifestInput(
              Object.hasOwn(body, "manifest") || Object.hasOwn(body, "manifestText") ? body : {},
              {
                type: nextType,
                title: nextTitle,
                summary: nextSummary,
                slug: asset.slug,
                compatibility: nextCompatibility,
                riskFlags: nextRiskFlags,
              }
            ),
            nextType
          );
          const nextScan = scanMarketplaceAsset({
            manifest: nextManifest,
            title: nextTitle,
            summary: nextSummary,
            body: nextBody,
            installText: nextInstallText,
            runExample: nextRunExample,
            compatibility: nextCompatibility,
            riskFlags: nextRiskFlags,
          });
          changes = {
            title: nextTitle,
            summary: nextSummary,
            body: nextBody,
            installText: nextInstallText || `skill install ${nextManifest.name}`,
            runExample: nextRunExample,
            compatibility: nextCompatibility,
            riskFlags: nextRiskFlags,
            manifest: nextManifest,
            packageSha256: marketplaceChecksum(nextManifest, nextBody),
            securityStatus: nextScan.status,
            securityScore: nextScan.score,
            securityReport: nextScan.report,
            status: "pending",
            reviewedBy: "",
            reviewedAt: null,
            rejectReason: "",
            updatedAt: now(),
            versionSubmittedBy: user.username,
          };
        } catch (error) {
          sendError(res, 400, error.message);
          return;
        }
        if (textHasImageReference(changes.summary) || textHasImageReference(changes.body) || textHasImageReference(changes.installText) || textHasImageReference(changes.runExample)) {
          sendError(res, 400, "Skill/Agent 说明暂不接收图片内容，请提交纯文字。");
          return;
        }
        if (rejectSuspiciousText(res, `${changes.title}\n${changes.summary}\n${changes.body}\n${changes.installText}\n${changes.runExample}\n${changes.compatibility}\n${(changes.riskFlags || []).join("\n")}`, "Skill/Agent 内容")) {
          return;
        }
        const updated = store.updateMarketplaceAsset(asset.id, changes);
        createModerationEntry("marketplace_asset", updated.id, "body", user.username, `${updated.title}\n${updated.summary}\n${updated.body}\n${updated.installText}\n${updated.runExample}\n${updated.compatibility}\n${(updated.riskFlags || []).join("\n")}`);
        recordAuditLog({
          req,
          user,
          action: `${asset.type}.updated`,
          scope: "marketplace",
          targetType: "marketplace_asset",
          targetId: updated.id,
          targetName: updated.slug,
          detail: "修改 Skill/Agent 并重新提交审核",
          metadata: {
            previousStatus: asset.status,
            ownerType: asset.ownerType,
            groupId: asset.groupId || "",
            securityStatus: updated.securityStatus,
            securityScore: updated.securityScore,
            packageSha256: updated.packageSha256,
          },
        });
        sendJson(res, 202, { asset: publicMarketplaceAsset(updated, user, { includeBody: true, includeVersions: true }) });
        return;
      }
      if (asset && req.method === "DELETE" && !child) {
        if (!canEditMarketplaceAsset(asset, user)) {
          requireForbidden(res, "只有作者、小组队长或维护者可以删除。");
          return;
        }
        const deletedAsset = { ...asset };
        store.deleteMarketplaceAsset(asset.id);
        recordAuditLog({
          req,
          user,
          action: `${deletedAsset.type}.deleted`,
          scope: "marketplace",
          targetType: "marketplace_asset",
          targetId: deletedAsset.id,
          targetName: deletedAsset.slug,
          detail: "删除 Skill/Agent 及关联评论、版本、收藏、评分",
          metadata: {
            status: deletedAsset.status,
            ownerType: deletedAsset.ownerType,
            groupId: deletedAsset.groupId || "",
            author: deletedAsset.author,
          },
        });
        sendJson(res, 200, { ok: true });
        return;
      }
      if (asset && child === "favorite") {
        if (req.method === "POST" || req.method === "DELETE") {
          const updated = store.setMarketplaceAssetFavorite(asset.id, user.username, req.method === "POST", now());
          sendJson(res, 200, { asset: publicMarketplaceAsset(updated, user, { includeBody: true }) });
          return;
        }
      }
      if (asset && child === "rating") {
        if (req.method === "POST") {
          const body = await readBody(req);
          const rating = Number.parseInt(body.rating, 10);
          if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
            sendError(res, 400, "评分必须是 1 到 5 之间的整数。");
            return;
          }
          const updated = store.setMarketplaceAssetRating(asset.id, user.username, rating, now());
          sendJson(res, 200, { asset: publicMarketplaceAsset(updated, user, { includeBody: true, includeVersions: true }) });
          return;
        }
        if (req.method === "DELETE") {
          const updated = store.deleteMarketplaceAssetRating(asset.id, user.username, now());
          sendJson(res, 200, { asset: publicMarketplaceAsset(updated, user, { includeBody: true, includeVersions: true }) });
          return;
        }
      }
      if (asset && child === "comments" && req.method === "POST") {
        const body = await readBody(req);
        if (
          !enforceAbuseBudget(req, res, {
            scope: "marketplace.comment",
            limit: ABUSE_LIMITS.marketplaceComment,
            actor: user.username,
            detail: "Skill/Agent 评论接口触发高频限制",
          })
        ) {
          return;
        }
        let text = "";
        try {
          text = limitedPlainText(body.body, MARKETPLACE_COMMENT_LIMIT, "评论内容");
        } catch (error) {
          sendError(res, 400, error.message);
          return;
        }
        if (!text) {
          sendError(res, 400, "评论内容不能为空。");
          return;
        }
        if (textHasImageReference(text)) {
          sendError(res, 400, "评论区只允许提交纯文字，不支持图片。");
          return;
        }
        if (rejectSuspiciousText(res, text, "评论内容")) {
          return;
        }
        const createdAt = now();
        const comment = store.createMarketplaceAssetComment({
          id: randomId("mac"),
          assetId: asset.id,
          author: user.username,
          body: text,
          status: "pending",
          createdAt,
          updatedAt: createdAt,
        });
        createModerationEntry("marketplace_comment", `${asset.id}:${comment.id}`, "body", user.username, text);
        sendJson(res, 202, { comment, asset: publicMarketplaceAsset(asset, user, { includeBody: true, includeComments: true }) });
        return;
      }
      sendError(res, 405, "Skill/Agent 接口暂不支持这个操作。");
      return;
    }

    if (pathname === "/api/user/security") {
      if (!user) {
        requireLogin(res);
        return;
      }
      const currentToken = sessionToken(req);
      const store = getStore();
      cleanupSessions(store, user.username);
      const liveSessions = store.listSessions(user.username);

      if (req.method === "GET") {
        sendJson(res, 200, {
          user: publicUser(user),
          tokens: store.listGitTokens(user.username).map(publicGitToken),
          sshKeys: store.listSshKeys(user.username),
          sessions: liveSessions.map((session) => publicSession(session, currentToken)),
          auditLogs: store.queryAuditLogs({ actor: user.username, pageSize: 8 }).auditLogs.map(publicAuditLog),
        });
        return;
      }

      sendError(res, 405, "只支持查看安全设置。");
      return;
    }

    if (pathname === "/api/user/subscriptions") {
      if (!user) {
        requireLogin(res);
        return;
      }
      const store = getStore();

      if (req.method === "GET") {
        sendJson(res, 200, userSubscriptionList(user.username, user, parsedUrl.searchParams));
        return;
      }

      if (req.method === "DELETE") {
        const body = await readBody(req);
        const items = Array.isArray(body.items) ? body.items : [];
        let removed = 0;
        for (const item of items) {
          const type = String(item?.type || "").trim();
          const subjectId = String(item?.subjectId || item?.id || "").trim();
          if (!subjectId) continue;
          if (type === "issue") {
            removed += store.unsubscribeIssue(subjectId, user.username) ? 1 : 0;
          } else if (type === "pull") {
            removed += store.unsubscribePullRequest(subjectId, user.username) ? 1 : 0;
          }
        }
        sendJson(res, 200, {
          ok: true,
          removed,
          ...userSubscriptionList(user.username, user, parsedUrl.searchParams),
        });
        return;
      }

      sendError(res, 405, "只支持查看和批量取消订阅。");
      return;
    }

    const userCollaboratorInvitationMatch = pathname.match(/^\/api\/user\/collaborator-invitations(?:\/([^/]+))?$/);
    if (userCollaboratorInvitationMatch) {
      if (!user) {
        requireLogin(res);
        return;
      }
      const invitationId = userCollaboratorInvitationMatch[1] ? decodeURIComponent(userCollaboratorInvitationMatch[1]) : "";
      const store = getStore();

      if (req.method === "GET" && !invitationId) {
        const status = (parsedUrl.searchParams.get("status") || "pending").trim();
        const invitations = store
          .listUserCollaboratorInvitations(user.username, status === "all" ? {} : { status })
          .map((invitation) => publicCollaboratorInvitation(invitation, user, host));
        sendJson(res, 200, { invitations });
        return;
      }

      if (req.method === "PATCH" && invitationId) {
        const body = await readBody(req);
        const action = String(body.action || "").trim();
        if (!["accept", "decline"].includes(action)) {
          sendError(res, 400, "请选择接受或拒绝邀请。");
          return;
        }
        const invitation = store.getRepositoryCollaboratorInvitation(invitationId);
        if (!invitation || invitation.username.toLowerCase() !== user.username.toLowerCase()) {
          sendError(res, 404, "没有找到这条协作邀请。");
          return;
        }
        if (invitation.status !== "pending") {
          sendError(res, 400, "这条协作邀请已经处理过。");
          return;
        }
        const repo = store.getRepositoryById(invitation.repoId);
        if (!repo) {
          sendError(res, 404, "邀请关联的仓库不存在。");
          return;
        }

        const timestamp = now();
        const updatedInvitation = store.transaction(() => {
          if (action === "accept") {
            store.upsertRepositoryCollaborator({
              repoId: repo.id,
              username: user.username,
              permission: invitation.permission,
              addedBy: invitation.invitedBy,
              createdAt: timestamp,
            });
          }
          return store.updateRepositoryCollaboratorInvitation(invitation.id, {
            status: action === "accept" ? "accepted" : "declined",
            updatedAt: timestamp,
            respondedAt: timestamp,
          });
        });
        createCollaboratorInvitationNotification(updatedInvitation, repo, user, action === "accept" ? "accepted" : "declined");
        recordAuditLog({
          req,
          user,
          action: action === "accept" ? "collaborator.invitation_accepted" : "collaborator.invitation_declined",
          scope: "repository",
          repo,
          targetType: "collaborator_invitation",
          targetId: updatedInvitation.id,
          targetName: user.username,
          detail: action === "accept" ? "接受仓库协作邀请" : "拒绝仓库协作邀请",
          metadata: { permission: updatedInvitation.permission, invitedBy: updatedInvitation.invitedBy },
        });
        sendJson(res, 200, {
          invitation: publicCollaboratorInvitation(updatedInvitation, user, host),
          repo: repoSummaryFromStore(repo, user, host),
          unreadCount: store.getUnreadNotificationCount(user.username),
        });
        return;
      }

      sendError(res, 405, "协作邀请接口只支持查看、接受和拒绝。");
      return;
    }

    const userOrganizationInvitationMatch = pathname.match(/^\/api\/user\/organization-invitations(?:\/([^/]+))?$/);
    if (userOrganizationInvitationMatch) {
      if (!user) {
        requireLogin(res);
        return;
      }
      const invitationId = userOrganizationInvitationMatch[1] ? decodeURIComponent(userOrganizationInvitationMatch[1]) : "";
      const store = getStore();

      if (req.method === "GET" && !invitationId) {
        const status = (parsedUrl.searchParams.get("status") || "pending").trim();
        const invitations = store
          .listUserOrganizationInvitations(user.username, status === "all" ? {} : { status })
          .map((invitation) => publicOrganizationInvitation(invitation, user));
        sendJson(res, 200, { invitations });
        return;
      }

      if (req.method === "PATCH" && invitationId) {
        const body = await readBody(req);
        const action = String(body.action || "").trim();
        if (!["accept", "decline"].includes(action)) {
          sendError(res, 400, "请选择接受或拒绝邀请。");
          return;
        }
        const invitation = store.getOrganizationInvitation(invitationId);
        if (!invitation || invitation.username.toLowerCase() !== user.username.toLowerCase()) {
          sendError(res, 404, "没有找到这条组织邀请。");
          return;
        }
        if (invitation.status !== "pending") {
          sendError(res, 400, "这条组织邀请已经处理过。");
          return;
        }
        const org = store.getOrganizationById(invitation.orgId);
        if (!org) {
          sendError(res, 404, "邀请关联的组织不存在。");
          return;
        }

        const timestamp = now();
        const updatedInvitation = store.transaction(() => {
          if (action === "accept") {
            store.upsertOrganizationMember({
              orgId: org.id,
              username: user.username,
              role: invitation.role,
              createdAt: timestamp,
            });
          }
          return store.updateOrganizationInvitation(invitation.id, {
            status: action === "accept" ? "accepted" : "declined",
            updatedAt: timestamp,
            respondedAt: timestamp,
          });
        });
        createOrganizationInvitationNotification(updatedInvitation, org, user, action === "accept" ? "accepted" : "declined");
        recordAuditLog({
          req,
          user,
          action: action === "accept" ? "organization.invitation_accepted" : "organization.invitation_declined",
          scope: "system",
          targetType: "organization_invitation",
          targetId: updatedInvitation.id,
          targetName: `${org.slug}:${user.username}`,
          detail: action === "accept" ? "接受组织邀请" : "拒绝组织邀请",
          metadata: { organization: org.slug, role: updatedInvitation.role, invitedBy: updatedInvitation.invitedBy },
        });
        sendJson(res, 200, {
          invitation: publicOrganizationInvitation(updatedInvitation, user),
          organization: publicOrganization(org, user),
          unreadCount: store.getUnreadNotificationCount(user.username),
        });
        return;
      }

      sendError(res, 405, "组织邀请接口只支持查看、接受和拒绝。");
      return;
    }

    if (pathname === "/api/user/notification-preferences") {
      if (!user) {
        requireLogin(res);
        return;
      }
      const store = getStore();

      if (req.method === "GET") {
        sendJson(res, 200, notificationPreferencePayload(user.username, user));
        return;
      }

      if (req.method === "PATCH") {
        const body = await readBody(req);
        const updates = parseNotificationPreferenceUpdates(body);
        if (!Object.keys(updates).length) {
          sendError(res, 400, "请至少选择一个通知偏好。");
          return;
        }
        store.setNotificationPreferences(user.username, updates, now());
        sendJson(res, 200, notificationPreferencePayload(user.username, user));
        return;
      }

      sendError(res, 405, "只支持查看和更新通知偏好。");
      return;
    }

    if (pathname === "/api/user/repository-notification-mutes") {
      if (!user) {
        requireLogin(res);
        return;
      }
      const store = getStore();

      if (req.method === "GET") {
        sendJson(res, 200, notificationPreferencePayload(user.username, user));
        return;
      }

      const body = await readBody(req);
      const repoId = String(body.repoId || "").trim();
      const owner = String(body.owner || "").trim();
      const repoName = String(body.repo || body.name || "").trim();
      const repo = repoId ? store.getRepositoryById(repoId) : owner && repoName ? store.getRepository(owner, repoName) : null;
      if (!repo || !canReadRepo(repo, user)) {
        sendError(res, 404, "没有找到可静默的仓库。");
        return;
      }

      if (req.method === "POST") {
        store.muteRepositoryNotifications(user.username, repo.id, now());
        sendJson(res, 200, { ok: true, ...notificationPreferencePayload(user.username, user) });
        return;
      }

      if (req.method === "DELETE") {
        store.unmuteRepositoryNotifications(user.username, repo.id);
        sendJson(res, 200, { ok: true, ...notificationPreferencePayload(user.username, user) });
        return;
      }

      sendError(res, 405, "只支持查看、静默和取消静默仓库。");
      return;
    }

    if (req.method === "GET" && pathname === "/api/user/audit") {
      if (!user) {
        requireLogin(res);
        return;
      }
      const result = getStore().queryAuditLogs(auditListOptions(parsedUrl.searchParams, { actor: user.username }));
      sendJson(res, 200, {
        ...result,
        auditLogs: result.auditLogs.map(publicAuditLog),
      });
      return;
    }

    if (pathname === "/api/notifications/unread-count") {
      if (!user) {
        requireLogin(res);
        return;
      }
      if (req.method !== "GET") {
        sendError(res, 405, "只支持查询未读通知数量。");
        return;
      }
      sendJson(res, 200, { unreadCount: getStore().getUnreadNotificationCount(user.username) });
      return;
    }

    if (pathname === "/api/notifications/read-all") {
      if (!user) {
        requireLogin(res);
        return;
      }
      if (req.method !== "PATCH") {
        sendError(res, 405, "只支持标记全部通知已读。");
        return;
      }
      const changed = getStore().markAllNotificationsRead(user.username, now());
      sendJson(res, 200, {
        ok: true,
        changed,
        unreadCount: getStore().getUnreadNotificationCount(user.username),
      });
      return;
    }

    if (pathname === "/api/notifications/bulk") {
      if (!user) {
        requireLogin(res);
        return;
      }
      if (req.method !== "PATCH") {
        sendError(res, 405, "只支持批量更新通知。");
        return;
      }
      const body = await readBody(req);
      const action = String(body.action || "").trim();
      const ids = Array.isArray(body.ids)
        ? [...new Set(body.ids.map((id) => String(id || "").trim()).filter(Boolean))]
        : [];
      if (!ids.length) {
        sendError(res, 400, "请选择要处理的通知。");
        return;
      }
      if (ids.length > 100) {
        sendError(res, 400, "一次最多处理 100 条通知。");
        return;
      }

      const store = getStore();
      const timestamp = now();
      let changed = 0;
      if (action === "read") {
        changed = store.markNotificationsRead(ids, user.username, timestamp);
      } else if (action === "archive") {
        changed = store.archiveNotifications(ids, user.username, timestamp);
      } else if (action === "delete") {
        changed = store.deleteNotifications(ids, user.username);
      } else {
        sendError(res, 400, "未知的通知操作。");
        return;
      }

      const result = store.queryNotifications(notificationListOptions(parsedUrl.searchParams, { recipient: user.username }));
      sendJson(res, 200, {
        ok: true,
        changed,
        ...result,
        notifications: result.notifications.map(publicNotification),
      });
      return;
    }

    if (pathname === "/api/notifications") {
      if (!user) {
        requireLogin(res);
        return;
      }
      const store = getStore();

      if (req.method === "GET") {
        const result = store.queryNotifications(notificationListOptions(parsedUrl.searchParams, { recipient: user.username }));
        sendJson(res, 200, {
          ...result,
          notifications: result.notifications.map(publicNotification),
        });
        return;
      }

      if (req.method === "POST") {
        const body = await readBody(req);
        const type = String(body.type || "").trim();
        const title = String(body.title || "").trim();
        const url = String(body.url || "").trim();
        const subjectNumber = Number(body.subjectNumber);
        const repoId = String(body.repoId || "").trim();
        let repo = null;

        if (!/^[A-Za-z][A-Za-z0-9_.:-]{0,63}$/.test(type)) {
          sendError(res, 400, "通知类型格式不正确。");
          return;
        }
        if (!title) {
          sendError(res, 400, "通知标题不能为空。");
          return;
        }
        if (url && !url.startsWith("/")) {
          sendError(res, 400, "通知跳转地址必须是站内路径。");
          return;
        }
        if (repoId) {
          repo = store.getRepositoryById(repoId);
          if (!repo || !canReadRepo(repo, user)) {
            sendError(res, 403, "你不能把通知关联到这个仓库。");
            return;
          }
        }

        const notification = store.createNotification({
          id: randomId("ntf"),
          recipient: user.username,
          actor: user.username,
          type,
          repoId: repo?.id || null,
          subjectType: String(body.subjectType || "").trim(),
          subjectId: String(body.subjectId || "").trim(),
          subjectNumber: Number.isInteger(subjectNumber) ? subjectNumber : null,
          title,
          body: plainText(body.body, 2000),
          url,
          metadata: body.metadata && typeof body.metadata === "object" && !Array.isArray(body.metadata) ? body.metadata : {},
          dedupeKey: String(body.dedupeKey || "").trim(),
          createdAt: now(),
        });
        sendJson(res, 201, {
          notification: publicNotification(notification),
          unreadCount: store.getUnreadNotificationCount(user.username),
        });
        return;
      }

      sendError(res, 405, "只支持查询或创建通知。");
      return;
    }

    const notificationReadMatch = pathname.match(/^\/api\/notifications\/([^/]+)\/read$/);
    if (notificationReadMatch) {
      if (!user) {
        requireLogin(res);
        return;
      }
      if (req.method !== "PATCH") {
        sendError(res, 405, "只支持标记通知已读。");
        return;
      }
      const store = getStore();
      const notification = store.markNotificationRead(notificationReadMatch[1], user.username, now());
      if (!notification) {
        sendError(res, 404, "通知不存在。");
        return;
      }
      sendJson(res, 200, {
        notification: publicNotification(notification),
        unreadCount: store.getUnreadNotificationCount(user.username),
      });
      return;
    }

    if (req.method === "PATCH" && pathname === "/api/user/password") {
      if (!user) {
        requireLogin(res);
        return;
      }
      const body = await readBody(req);
      const currentPassword = String(body.currentPassword || "");
      const nextPassword = String(body.newPassword || "");
      if (!verifyPassword(currentPassword, user.passwordHash)) {
        sendError(res, 401, "当前密码不正确。");
        return;
      }
      if (nextPassword.length < 8) {
        sendError(res, 400, "新密码至少需要 8 个字符。");
        return;
      }
      getStore().updateUserPassword(user.username, hashPassword(nextPassword));
      recordAuditLog({
        req,
        user,
        action: "account.password_changed",
        scope: "account",
        targetType: "user",
        targetId: user.id,
        targetName: user.username,
        detail: "修改账号密码",
      });
      sendJson(res, 200, { ok: true });
      return;
    }

    if (req.method === "POST" && pathname === "/api/user/tokens") {
      if (!user) {
        requireLogin(res);
        return;
      }
      const body = await readBody(req);
      let repositoryIds = [];
      try {
        repositoryIds = normalizeGitTokenRepositoryIds(user, body);
      } catch (error) {
        sendError(res, 400, error.message);
        return;
      }
      const { record, token } = createGitToken(user, body.name, body.scope, body.expiresIn, repositoryIds);
      recordAuditLog({
        req,
        user,
        action: "token.created",
        scope: "account",
        targetType: "git_token",
        targetId: record.id,
        targetName: record.name,
        detail: `生成 ${record.scope || "write"} Git 访问令牌`,
        metadata: { scope: record.scope, expiresAt: record.expiresAt, repositoryIds: record.repositoryIds || [] },
      });
      sendJson(res, 201, { token, record: publicGitToken(record) });
      return;
    }

    const tokenDeleteMatch = pathname.match(/^\/api\/user\/tokens\/([^/]+)$/);
    if (tokenDeleteMatch) {
      if (!user) {
        requireLogin(res);
        return;
      }
      if (req.method !== "DELETE") {
        sendError(res, 405, "只支持撤销 Git 访问令牌。");
        return;
      }
      const tokenRecord = getStore().getGitToken(tokenDeleteMatch[1], user.username);
      if (!tokenRecord || tokenRecord.revokedAt) {
        sendError(res, 404, "没有找到这个访问令牌。");
        return;
      }
      getStore().revokeGitToken(tokenRecord.id, user.username, now());
      recordAuditLog({
        req,
        user,
        action: "token.revoked",
        scope: "account",
        targetType: "git_token",
        targetId: tokenRecord.id,
        targetName: tokenRecord.name,
        detail: "撤销 Git 访问令牌",
        metadata: { scope: tokenRecord.scope },
      });
      sendJson(res, 200, { ok: true });
      return;
    }

    const sessionDeleteMatch = pathname.match(/^\/api\/user\/sessions\/([^/]+)$/);
    if (sessionDeleteMatch) {
      if (!user) {
        requireLogin(res);
        return;
      }
      if (req.method !== "DELETE") {
        sendError(res, 405, "只支持撤销登录会话。");
        return;
      }
      const currentToken = sessionToken(req);
      const session = getStore().getSession(sessionDeleteMatch[1], user.username);
      if (!session) {
        sendError(res, 404, "没有找到这个登录会话。");
        return;
      }
      const revokedCurrent = Boolean(currentToken && session.token === currentToken);
      getStore().deleteSession(session.id, user.username);
      recordAuditLog({
        req,
        user,
        action: "session.revoked",
        scope: "account",
        targetType: "session",
        targetId: session.id,
        targetName: session.userAgent || user.username,
        detail: revokedCurrent ? "撤销当前登录会话" : "撤销登录会话",
      });
      sendJson(res, 200, { ok: true, revokedCurrent }, revokedCurrent ? { "Set-Cookie": clearSessionCookie() } : {});
      return;
    }

    if (pathname === "/api/orgs") {
      if (!user) {
        requireLogin(res);
        return;
      }
      const store = getStore();
      if (req.method === "GET") {
        sendJson(res, 200, { organizations: store.listOrganizationsForUser(user.username).map((org) => publicOrganization(org, user)) });
        return;
      }
      if (req.method === "POST") {
        const body = await readBody(req);
        let slug = "";
        try {
          slug = normalizeSlug(body.slug || body.name || "");
        } catch (error) {
          sendError(res, 400, "组织标识不合法。");
          return;
        }
        if (store.getOrganizationBySlug(slug)) {
          sendError(res, 409, "这个组织已经存在。");
          return;
        }
        const timestamp = now();
        const org = store.createOrganization({
          slug,
          name: String(body.name || slug).trim(),
          description: String(body.description || "").trim(),
          createdBy: user.username,
          createdAt: timestamp,
          updatedAt: timestamp,
        });
        recordAuditLog({
          req,
          user,
          action: "organization.created",
          scope: "system",
          targetType: "organization",
          targetId: org.id,
          targetName: org.slug,
          detail: "创建组织",
        });
        sendJson(res, 201, { organization: publicOrganization(org, user) });
        return;
      }
      sendError(res, 405, "组织接口只支持查看和创建。");
      return;
    }

    const orgInvitationMatch = pathname.match(/^\/api\/orgs\/([^/]+)\/invitations(?:\/([^/]+))?$/);
    if (orgInvitationMatch) {
      if (!user) {
        requireLogin(res);
        return;
      }
      const [, orgSlugRaw, invitationIdRaw] = orgInvitationMatch;
      const invitationId = invitationIdRaw ? decodeURIComponent(invitationIdRaw) : "";
      const store = getStore();
      const org = store.getOrganizationBySlug(decodeURIComponent(orgSlugRaw));
      if (!org) {
        sendError(res, 404, "没有找到这个组织。");
        return;
      }
      if (!canManageOrganization(org, user)) {
        requireForbidden(res, "只有组织 owner 可以管理组织邀请。");
        return;
      }

      if (req.method === "GET" && !invitationId) {
        const status = (parsedUrl.searchParams.get("status") || "all").trim();
        const invitations = store
          .listOrganizationInvitations(org.id, status === "all" ? {} : { status })
          .map((invitation) => publicOrganizationInvitation(invitation, user));
        sendJson(res, 200, { invitations });
        return;
      }

      if (req.method === "POST" && !invitationId) {
        const body = await readBody(req);
        let username = "";
        try {
          username = normalizeUsername(body.username || "");
        } catch (error) {
          sendError(res, 400, "成员用户名不合法。");
          return;
        }
        const account = store.getUserByUsername(username);
        if (!account) {
          sendError(res, 404, "没有找到这个用户，请先让 TA 注册账号。");
          return;
        }
        if (store.getOrganizationMember(org.id, account.username)) {
          sendError(res, 400, "这个用户已经是组织成员。");
          return;
        }
        const role = body.role === "owner" ? "owner" : "member";
        const timestamp = now();
        const invitation = store.upsertOrganizationInvitation({
          orgId: org.id,
          username: account.username,
          role,
          invitedBy: user.username,
          status: "pending",
          createdAt: timestamp,
          updatedAt: timestamp,
          respondedAt: "",
        });
        createOrganizationInvitationNotification(invitation, org, user, "invited");
        recordAuditLog({
          req,
          user,
          action: "organization.invited",
          scope: "system",
          targetType: "organization_invitation",
          targetId: invitation.id,
          targetName: `${org.slug}:${account.username}`,
          detail: `邀请组织成员为 ${role}`,
          metadata: { organization: org.slug, username: account.username, role },
        });
        sendJson(res, 201, {
          invitation: publicOrganizationInvitation(invitation, user),
          invitations: store.listOrganizationInvitations(org.id).map((item) => publicOrganizationInvitation(item, user)),
        });
        return;
      }

      if ((req.method === "PATCH" || req.method === "DELETE") && invitationId) {
        const invitation = store.getOrganizationInvitation(invitationId);
        if (!invitation || invitation.orgId !== org.id) {
          sendError(res, 404, "没有找到这条组织邀请。");
          return;
        }
        if (invitation.status !== "pending") {
          sendError(res, 400, "这条组织邀请已经处理过。");
          return;
        }
        const timestamp = now();
        const canceled = store.updateOrganizationInvitation(invitation.id, {
          status: "canceled",
          updatedAt: timestamp,
          respondedAt: timestamp,
        });
        recordAuditLog({
          req,
          user,
          action: "organization.invitation_canceled",
          scope: "system",
          targetType: "organization_invitation",
          targetId: canceled.id,
          targetName: `${org.slug}:${canceled.username}`,
          detail: "取消组织邀请",
          metadata: { organization: org.slug, username: canceled.username, role: canceled.role },
        });
        sendJson(res, 200, {
          invitation: publicOrganizationInvitation(canceled, user),
          invitations: store.listOrganizationInvitations(org.id).map((item) => publicOrganizationInvitation(item, user)),
        });
        return;
      }

      sendError(res, 405, "组织邀请接口只支持查看、邀请和取消。");
      return;
    }

    const orgMemberMatch = pathname.match(/^\/api\/orgs\/([^/]+)\/members(?:\/([^/]+))?$/);
    if (orgMemberMatch) {
      if (!user) {
        requireLogin(res);
        return;
      }
      const [, orgSlugRaw, memberNameRaw] = orgMemberMatch;
      const store = getStore();
      const org = store.getOrganizationBySlug(decodeURIComponent(orgSlugRaw));
      if (!org) {
        sendError(res, 404, "没有找到这个组织。");
        return;
      }
      if (!canManageOrganization(org, user)) {
        requireForbidden(res, "只有组织 owner 可以管理成员。");
        return;
      }
      if (req.method === "GET" && !memberNameRaw) {
        sendJson(res, 200, { members: store.listOrganizationMembers(org.id) });
        return;
      }
      if (req.method === "POST" && !memberNameRaw) {
        const body = await readBody(req);
        let username = "";
        try {
          username = normalizeUsername(body.username || "");
        } catch (error) {
          sendError(res, 400, "成员用户名不合法。");
          return;
        }
        const account = store.getUserByUsername(username);
        if (!account) {
          sendError(res, 404, "没有找到这个用户，请先让 TA 注册账号。");
          return;
        }
        const role = body.role === "owner" ? "owner" : "member";
        const member = store.upsertOrganizationMember({
          orgId: org.id,
          username: account.username,
          role,
          createdAt: now(),
        });
        recordAuditLog({
          req,
          user,
          action: "organization.member_upserted",
          scope: "system",
          targetType: "organization_member",
          targetId: member.id,
          targetName: `${org.slug}:${account.username}`,
          detail: `添加或更新组织成员为 ${role}`,
          metadata: { organization: org.slug, username: account.username, role },
        });
        sendJson(res, 201, { member, members: store.listOrganizationMembers(org.id) });
        return;
      }
      if (req.method === "DELETE" && memberNameRaw) {
        const memberName = decodeURIComponent(memberNameRaw);
        if (memberName.toLowerCase() === user.username.toLowerCase()) {
          const owners = store.listOrganizationMembers(org.id).filter((member) => member.role === "owner");
          if (owners.length <= 1) {
            sendError(res, 400, "组织至少需要保留一个 owner。");
            return;
          }
        }
        const removed = store.deleteOrganizationMember(org.id, memberName);
        if (!removed) {
          sendError(res, 404, "没有找到这个组织成员。");
          return;
        }
        recordAuditLog({
          req,
          user,
          action: "organization.member_removed",
          scope: "system",
          targetType: "organization_member",
          targetName: `${org.slug}:${memberName}`,
          detail: "移除组织成员",
          metadata: { organization: org.slug, username: memberName },
        });
        sendJson(res, 200, { ok: true, members: store.listOrganizationMembers(org.id) });
        return;
      }
      sendError(res, 405, "组织成员接口只支持查看、添加和移除。");
      return;
    }

    const orgTeamMemberMatch = pathname.match(/^\/api\/orgs\/([^/]+)\/teams\/([^/]+)\/members(?:\/([^/]+))?$/);
    if (orgTeamMemberMatch) {
      if (!user) {
        requireLogin(res);
        return;
      }
      const [, orgSlugRaw, teamSlugRaw, memberNameRaw] = orgTeamMemberMatch;
      const store = getStore();
      const org = store.getOrganizationBySlug(decodeURIComponent(orgSlugRaw));
      const team = org ? store.getTeam(org.id, decodeURIComponent(teamSlugRaw)) : null;
      if (!org || !team) {
        sendError(res, 404, "没有找到这个组织或团队。");
        return;
      }
      if (!canManageOrganization(org, user)) {
        requireForbidden(res, "只有组织 owner 可以管理团队成员。");
        return;
      }
      if (req.method === "POST" && !memberNameRaw) {
        const body = await readBody(req);
        let username = "";
        try {
          username = normalizeUsername(body.username || "");
        } catch (error) {
          sendError(res, 400, "团队成员用户名不合法。");
          return;
        }
        const orgMember = store.getOrganizationMember(org.id, username);
        if (!orgMember) {
          sendError(res, 400, "请先把这个用户加入组织。");
          return;
        }
        const member = store.upsertTeamMember({ teamId: team.id, username: orgMember.username, createdAt: now() });
        recordAuditLog({
          req,
          user,
          action: "team.member_added",
          scope: "system",
          targetType: "team_member",
          targetName: `${org.slug}/${team.slug}:${orgMember.username}`,
          detail: "添加团队成员",
        });
        sendJson(res, 201, { member, team: publicTeam(team, user) });
        return;
      }
      if (req.method === "DELETE" && memberNameRaw) {
        const removed = store.deleteTeamMember(team.id, decodeURIComponent(memberNameRaw));
        if (!removed) {
          sendError(res, 404, "没有找到这个团队成员。");
          return;
        }
        recordAuditLog({
          req,
          user,
          action: "team.member_removed",
          scope: "system",
          targetType: "team_member",
          targetName: `${org.slug}/${team.slug}:${decodeURIComponent(memberNameRaw)}`,
          detail: "移除团队成员",
        });
        sendJson(res, 200, { ok: true, team: publicTeam(team, user) });
        return;
      }
      sendError(res, 405, "团队成员接口只支持添加和移除。");
      return;
    }

    const orgTeamRepoMatch = pathname.match(/^\/api\/orgs\/([^/]+)\/teams\/([^/]+)\/repos(?:\/([^/]+))?$/);
    if (orgTeamRepoMatch) {
      if (!user) {
        requireLogin(res);
        return;
      }
      const [, orgSlugRaw, teamSlugRaw, repoIdRaw] = orgTeamRepoMatch;
      const store = getStore();
      const org = store.getOrganizationBySlug(decodeURIComponent(orgSlugRaw));
      const team = org ? store.getTeam(org.id, decodeURIComponent(teamSlugRaw)) : null;
      if (!org || !team) {
        sendError(res, 404, "没有找到这个组织或团队。");
        return;
      }
      if (!canManageOrganization(org, user)) {
        requireForbidden(res, "只有组织 owner 可以管理团队仓库权限。");
        return;
      }
      if (req.method === "POST" && !repoIdRaw) {
        const body = await readBody(req);
        const repo = body.repoId
          ? store.getRepositoryById(String(body.repoId))
          : store.getRepository(String(body.owner || ""), String(body.name || ""));
        if (!repo) {
          sendError(res, 404, "没有找到这个仓库。");
          return;
        }
        if (!canAdminRepo(repo, user)) {
          requireForbidden(res, "只有仓库 owner 可以把仓库授权给团队。");
          return;
        }
        const timestamp = now();
        const permission = body.permission === "write" ? "write" : "read";
        const grant = store.upsertTeamRepository({
          teamId: team.id,
          repoId: repo.id,
          permission,
          addedBy: user.username,
          createdAt: timestamp,
          updatedAt: timestamp,
        });
        recordAuditLog({
          req,
          user,
          action: "team.repository_granted",
          scope: "repository",
          repo,
          targetType: "team_repository",
          targetName: `${org.slug}/${team.slug}:${repo.owner}/${repo.name}`,
          detail: `授予团队仓库 ${permission} 权限`,
          metadata: { organization: org.slug, team: team.slug, permission },
        });
        sendJson(res, 201, { grant, team: publicTeam(team, user), repo: repoSummaryFromStore(repo, user, host) });
        return;
      }
      if (req.method === "DELETE" && repoIdRaw) {
        const removed = store.deleteTeamRepository(team.id, decodeURIComponent(repoIdRaw));
        if (!removed) {
          sendError(res, 404, "没有找到这个团队仓库授权。");
          return;
        }
        recordAuditLog({
          req,
          user,
          action: "team.repository_removed",
          scope: "system",
          targetType: "team_repository",
          targetName: `${org.slug}/${team.slug}:${decodeURIComponent(repoIdRaw)}`,
          detail: "移除团队仓库授权",
        });
        sendJson(res, 200, { ok: true, team: publicTeam(team, user) });
        return;
      }
      sendError(res, 405, "团队仓库权限接口只支持添加和移除。");
      return;
    }

    const orgTeamsMatch = pathname.match(/^\/api\/orgs\/([^/]+)\/teams(?:\/([^/]+))?$/);
    if (orgTeamsMatch) {
      if (!user) {
        requireLogin(res);
        return;
      }
      const [, orgSlugRaw, teamSlugRaw] = orgTeamsMatch;
      const store = getStore();
      const org = store.getOrganizationBySlug(decodeURIComponent(orgSlugRaw));
      if (!org) {
        sendError(res, 404, "没有找到这个组织。");
        return;
      }
      const member = store.getOrganizationMember(org.id, user.username);
      if (!member) {
        requireForbidden(res, "只有组织成员可以查看团队。");
        return;
      }
      if (req.method === "GET" && !teamSlugRaw) {
        sendJson(res, 200, { teams: store.listTeams(org.id).map((item) => publicTeam(item, user)) });
        return;
      }
      if (req.method === "POST" && !teamSlugRaw) {
        if (!canManageOrganization(org, user)) {
          requireForbidden(res, "只有组织 owner 可以创建团队。");
          return;
        }
        const body = await readBody(req);
        let slug = "";
        try {
          slug = normalizeSlug(body.slug || body.name || "");
        } catch (error) {
          sendError(res, 400, "团队标识不合法。");
          return;
        }
        if (store.getTeam(org.id, slug)) {
          sendError(res, 409, "这个团队已经存在。");
          return;
        }
        const timestamp = now();
        const team = store.createTeam({
          orgId: org.id,
          slug,
          name: String(body.name || slug).trim(),
          description: String(body.description || "").trim(),
          createdBy: user.username,
          createdAt: timestamp,
          updatedAt: timestamp,
        });
        recordAuditLog({
          req,
          user,
          action: "team.created",
          scope: "system",
          targetType: "team",
          targetId: team.id,
          targetName: `${org.slug}/${team.slug}`,
          detail: "创建组织团队",
        });
        sendJson(res, 201, { team: publicTeam(team, user), teams: store.listTeams(org.id).map((item) => publicTeam(item, user)) });
        return;
      }
      if (req.method === "GET" && teamSlugRaw) {
        const team = store.getTeam(org.id, decodeURIComponent(teamSlugRaw));
        if (!team) {
          sendError(res, 404, "没有找到这个团队。");
          return;
        }
        sendJson(res, 200, { team: publicTeam(team, user) });
        return;
      }
      if (req.method === "DELETE" && teamSlugRaw) {
        if (!canManageOrganization(org, user)) {
          requireForbidden(res, "只有组织 owner 可以删除团队。");
          return;
        }
        const team = store.getTeam(org.id, decodeURIComponent(teamSlugRaw));
        if (!team) {
          sendError(res, 404, "没有找到这个团队。");
          return;
        }
        store.deleteTeam(team.id);
        recordAuditLog({
          req,
          user,
          action: "team.deleted",
          scope: "system",
          targetType: "team",
          targetId: team.id,
          targetName: `${org.slug}/${team.slug}`,
          detail: "删除组织团队",
        });
        sendJson(res, 200, { ok: true, teams: store.listTeams(org.id).map((item) => publicTeam(item, user)) });
        return;
      }
      sendError(res, 405, "团队接口只支持查看、创建和删除。");
      return;
    }

    const orgDetailMatch = pathname.match(/^\/api\/orgs\/([^/]+)$/);
    if (orgDetailMatch) {
      if (!user) {
        requireLogin(res);
        return;
      }
      const store = getStore();
      const org = store.getOrganizationBySlug(decodeURIComponent(orgDetailMatch[1]));
      if (!org) {
        sendError(res, 404, "没有找到这个组织。");
        return;
      }
      const member = store.getOrganizationMember(org.id, user.username);
      if (!member) {
        requireForbidden(res, "只有组织成员可以查看组织。");
        return;
      }
      if (req.method === "GET") {
        sendJson(res, 200, {
          organization: publicOrganization(org, user),
          members: store.listOrganizationMembers(org.id),
          invitations: canManageOrganization(org, user)
            ? store.listOrganizationInvitations(org.id).map((item) => publicOrganizationInvitation(item, user))
            : [],
          teams: store.listTeams(org.id).map((item) => publicTeam(item, user)),
        });
        return;
      }
      sendError(res, 405, "组织详情接口只支持查看。");
      return;
    }

    if (req.method === "GET" && pathname === "/api/search") {
      const store = getStore();
      const visibleRepositories = store.listRepositories().filter((repo) => canReadRepo(repo, user));
      const options = searchListOptions(parsedUrl.searchParams, {
        repoIds: visibleRepositories.map((repo) => repo.id),
      });
      const indexedRepos = refreshSearchIndexes(visibleRepositories);
      const result = store.searchDocuments(options);
      result.results = filterSearchResultsForTakedowns(result.results || []);
      sendJson(res, 200, {
        query: options.query,
        type: options.type,
        indexedRepos,
        ...result,
      });
      return;
    }

    if (req.method === "GET" && pathname === "/api/activity-feed") {
      const store = getStore();
      const readableRepoIds = visibleRepoIds(user);
      const options = activityListOptions(parsedUrl.searchParams, { repoIds: readableRepoIds });
      const repoId = (parsedUrl.searchParams.get("repoId") || "").trim();
      const repoName = (parsedUrl.searchParams.get("repo") || "").trim();
      if (repoId) {
        const repo = store.getRepositoryById(repoId);
        if (!repo || !canReadRepo(repo, user)) {
          sendError(res, 404, "没有找到这个仓库。");
          return;
        }
        options.repoId = repo.id;
      } else if (repoName) {
        const [owner, name] = repoName.split("/");
        const repo = owner && name ? store.getRepository(owner, name) : null;
        if (!repo || !canReadRepo(repo, user)) {
          sendError(res, 404, "没有找到这个仓库。");
          return;
        }
        options.repoId = repo.id;
      }
      const result = store.queryActivities(options);
      sendJson(res, 200, {
        ...result,
        activities: result.activities.map(publicActivity),
      });
      return;
    }

    if (req.method === "GET" && pathname === "/api/repositories") {
      if (!user) {
        requireLogin(res);
        return;
      }
      const store = getStore();
      const options = repositoryListOptions(parsedUrl.searchParams, { repoIds: visibleRepoIds(user) });
      const result = store.queryRepositories(options);
      const repoStats = store.listRepositoryStats();
      sendJson(res, 200, {
        ...result,
        repositories: result.repositories.map((repo) => repoSummaryFromStats(repo, repoStats, user, host)),
      });
      return;
    }

    if (pathname === "/api/projects") {
      if (!user) {
        requireLogin(res);
        return;
      }
      const store = getStore();
      if (req.method === "GET") {
        const options = projectListOptions(parsedUrl.searchParams, {
          owner: user.username,
          repoIds: visibleRepoIds(user),
        });
        const result = store.queryProjects(options);
        sendJson(res, 200, {
          ...result,
          projects: result.projects.map((project) => publicProject(project, user, host)),
        });
        return;
      }
      if (req.method === "POST") {
        const body = await readBody(req);
        const title = plainText(body.title, 120);
        if (!title) {
          sendError(res, 400, "项目名称不能为空。");
          return;
        }
        const repoId = String(body.repoId || "").trim();
        if (repoId) {
          const repo = store.getRepositoryById(repoId);
          if (!repo || !canReadRepo(repo, user)) {
            requireForbidden(res, "不能把项目绑定到无权限访问的仓库。");
            return;
          }
        }
        const timestamp = now();
        const columns = Array.isArray(body.columns) ? body.columns.map((item) => plainText(item, 40)).filter(Boolean).slice(0, 8) : [];
        const project = store.createProject(
          {
            id: randomId("proj"),
            owner: user.username,
            repoId,
            title,
            description: plainText(body.description, 500),
            visibility: body.visibility,
            createdAt: timestamp,
            updatedAt: timestamp,
          },
          columns
        );
        recordAuditLog({
          req,
          user,
          action: "project.created",
          scope: "community",
          targetType: "project",
          targetId: project.id,
          targetName: project.title,
          detail: "创建项目看板",
          metadata: { repoId: project.repoId || "" },
        });
        sendJson(res, 201, { project: publicProject(project, user, host) });
        return;
      }
      sendError(res, 405, "项目接口只支持查看和创建。");
      return;
    }

    const projectCardsMatch = pathname.match(/^\/api\/projects\/([^/]+)\/cards$/);
    if (projectCardsMatch) {
      if (!user) {
        requireLogin(res);
        return;
      }
      const store = getStore();
      const projectId = decodeURIComponent(projectCardsMatch[1]);
      const project = store.getProject(projectId);
      if (!project) {
        sendError(res, 404, "没有找到这个项目。");
        return;
      }
      if (usernameKey(project.owner) !== usernameKey(user.username)) {
        requireForbidden(res, "只有项目创建者可以添加卡片。");
        return;
      }
      if (req.method !== "POST") {
        sendError(res, 405, "项目卡片接口只支持创建。");
        return;
      }
      const body = await readBody(req);
      const columnId = String(body.columnId || "").trim();
      if (!project.columns?.some((column) => column.id === columnId)) {
        sendError(res, 400, "请选择项目中的有效列。");
        return;
      }
      const title = plainText(body.title, 160);
      if (!title) {
        sendError(res, 400, "卡片标题不能为空。");
        return;
      }
      const timestamp = now();
      const updated = store.addProjectCard(project.id, columnId, {
        id: randomId("pcard"),
        subjectType: "note",
        subjectId: "",
        title,
        note: plainText(body.note, 800),
        url: "",
        createdAt: timestamp,
        updatedAt: timestamp,
      });
      recordAuditLog({
        req,
        user,
        action: "project.card_created",
        scope: "community",
        targetType: "project",
        targetId: project.id,
        targetName: project.title,
        detail: "创建项目笔记卡片",
        metadata: { columnId },
      });
      sendJson(res, 201, { project: publicProject(updated, user, host) });
      return;
    }

    if (pathname === "/api/discussions") {
      if (!user) {
        requireLogin(res);
        return;
      }
      const store = getStore();
      if (req.method === "GET") {
        const options = discussionListOptions(parsedUrl.searchParams, { repoIds: visibleRepoIds(user) });
        const result = store.queryDiscussions(options);
        sendJson(res, 200, {
          ...result,
          discussions: result.discussions.map((discussion) => publicDiscussion(discussion, user, host)),
        });
        return;
      }
      if (req.method === "POST") {
        if (
          !enforceAbuseBudget(req, res, {
            scope: "discussion.create",
            limit: ABUSE_LIMITS.issueCreate,
            actor: user.username,
            detail: "讨论创建接口触发高频限制",
          })
        ) {
          return;
        }
        const body = await readBody(req);
        const repoId = String(body.repoId || "").trim();
        const repo = repoId ? store.getRepositoryById(repoId) : null;
        if (!repo || !canReadRepo(repo, user)) {
          requireForbidden(res, "请选择一个你有权限访问的仓库。");
          return;
        }
        const title = plainText(body.title, 160);
        if (!title) {
          sendError(res, 400, "讨论标题不能为空。");
          return;
        }
        const discussionBody = plainText(body.body || "等待补充更多上下文。", 5000);
        if (rejectSuspiciousText(res, `${title}\n${discussionBody}`, "讨论内容")) {
          return;
        }
        const createdAt = now();
        const discussion = store.createDiscussion({
          id: randomId("disc"),
          repoId: repo.id,
          title,
          category: plainText(body.category || "讨论", 40) || "讨论",
          author: user.username,
          body: discussionBody,
          status: "open",
          createdAt,
          updatedAt: createdAt,
        });
        recordCommunityActivity({
          repo,
          user,
          eventType: "discussion.created",
          action: "发起了讨论",
          detail: `#${discussion.number} ${discussion.title}`,
          subjectType: "discussion",
          subjectId: discussion.id,
          subjectNumber: discussion.number,
          url: `/discussions/${encodeURIComponent(discussion.id)}`,
          createdAt,
        });
        recordAuditLog({
          req,
          user,
          action: "discussion.created",
          scope: "community",
          repoId: repo.id,
          targetType: "discussion",
          targetId: discussion.id,
          targetName: discussion.title,
          detail: "创建仓库讨论",
          metadata: { repoId: repo.id, number: discussion.number, category: discussion.category },
        });
        store.updateRepository(repo.id, { updatedAt: createdAt });
        sendJson(res, 201, { discussion: publicDiscussion(discussion, user, host) });
        return;
      }
      sendError(res, 405, "讨论接口只支持查看和创建。");
      return;
    }

    const discussionDetailMatch = pathname.match(/^\/api\/discussions\/([^/]+)(?:\/(comments))?$/);
    if (discussionDetailMatch) {
      if (!user) {
        requireLogin(res);
        return;
      }
      const store = getStore();
      const discussionId = decodeURIComponent(discussionDetailMatch[1]);
      const child = discussionDetailMatch[2] || "";
      const discussion = store.getDiscussion(discussionId);
      if (!discussion) {
        sendError(res, 404, "没有找到这个讨论。");
        return;
      }
      const repo = discussion.repoId ? store.getRepositoryById(discussion.repoId) : null;
      if (!repo || !canReadRepo(repo, user)) {
        sendError(res, 404, "没有找到这个讨论。");
        return;
      }
      if (req.method === "GET" && !child) {
        sendJson(res, 200, { discussion: publicDiscussion(discussion, user, host) });
        return;
      }
      if (req.method === "POST" && child === "comments") {
        if (discussion.locked) {
          requireForbidden(res, "这个讨论已经锁定，暂时不能评论。");
          return;
        }
        if (
          !enforceAbuseBudget(req, res, {
            scope: "discussion.comment",
            limit: ABUSE_LIMITS.issueComment,
            actor: user.username,
            detail: "讨论评论接口触发高频限制",
          })
        ) {
          return;
        }
        const body = await readBody(req);
        const text = plainText(body.body, 4000);
        if (!text) {
          sendError(res, 400, "评论内容不能为空。");
          return;
        }
        if (rejectSuspiciousText(res, text, "讨论评论")) {
          return;
        }
        const createdAt = now();
        const updated = store.addDiscussionComment(discussion.id, {
          id: randomId("dcc"),
          author: user.username,
          body: text,
          createdAt,
          updatedAt: createdAt,
        });
        recordCommunityActivity({
          repo,
          user,
          eventType: "discussion.comment",
          action: "评论了讨论",
          detail: `#${discussion.number} ${discussion.title}`,
          subjectType: "discussion",
          subjectId: discussion.id,
          subjectNumber: discussion.number,
          url: `/discussions/${encodeURIComponent(discussion.id)}`,
          createdAt,
        });
        recordAuditLog({
          req,
          user,
          action: "discussion.comment_created",
          scope: "community",
          repoId: repo.id,
          targetType: "discussion",
          targetId: discussion.id,
          targetName: discussion.title,
          detail: "评论仓库讨论",
          metadata: { commentCount: updated.comments?.length || 0 },
        });
        store.updateRepository(repo.id, { updatedAt: createdAt });
        sendJson(res, 201, { discussion: publicDiscussion(updated, user, host) });
        return;
      }
      sendError(res, 405, "讨论详情接口只支持查看和评论。");
      return;
    }

    if (req.method === "GET" && pathname === "/api/pulls") {
      if (!user) {
        requireLogin(res);
        return;
      }
      const store = getStore();
      const readableRepoIds = visibleRepoIds(user);
      const options = pullRequestListOptions(parsedUrl.searchParams, { repoIds: readableRepoIds });
      const result = store.queryPullRequests(options);
      sendJson(res, 200, {
        pullRequests: result.pullRequests.map((pullRequest) =>
          redactPullRequestForTakedown(user, store.getRepositoryById(pullRequest.repoId), pullRequest, false)
        ),
        pagination: result.pagination,
        counts: result.counts,
        branches: store.listPullRequestBaseBranches(options),
      });
      return;
    }

    if (req.method === "GET" && pathname === "/api/issues") {
      const store = getStore();
      const result = store.queryIssues(issueListOptions(parsedUrl.searchParams, { repoIds: visibleRepoIds(user) }));
      result.issues = result.issues.map((issue) => issueSummary(issue, user));
      sendJson(res, 200, result);
      return;
    }

    if (req.method === "POST" && pathname === "/api/repos") {
      if (!user) {
        requireLogin(res);
        return;
      }

      const body = await readBody(req);
      const owner = user.username.toLowerCase();
      const name = safeSegment(body.name || "").toLowerCase();
      const store = getStore();

      if (!name) {
        sendError(res, 400, "仓库名不能为空。");
        return;
      }
      if (store.getRepository(owner, name)) {
        sendError(res, 409, "这个仓库已经存在。");
        return;
      }

      if (!store.listUsers().some((account) => account.username === owner)) {
        sendError(res, 400, "当前登录账号不存在，请重新登录后再创建仓库。");
        return;
      }

      const createdAt = now();
      const repo = {
        id: randomId("r"),
        owner,
        name,
        description: String(body.description || "一个新的中文开源项目。").trim(),
        visibility: body.visibility === "private" ? "private" : "public",
        topics: parseTopics(body.topics),
        language: String(body.language || "JavaScript").trim(),
        stars: 0,
        forks: 0,
        watchers: 1,
        defaultBranch: "main",
        license: String(body.license || "MIT").trim(),
        initialCommit: "初始化仓库",
        createdAt,
        updatedAt: createdAt,
      };

      const createdRepo = store.createRepository(repo);
      try {
        ensureRepoGit(createdRepo);
        seedDefaultIssueExperience(createdRepo);
      } catch (error) {
        store.deleteRepository(createdRepo.id);
        try {
          finalizeRepoGitRemoval(moveRepoGitToTrash(createdRepo));
        } catch (cleanupError) {
          // The creation error is the important failure; a later retry can clean a stale partial Git repo.
        }
        throw error;
      }

      recordAuditLog({
        req,
        user,
        action: "repository.created",
        scope: "repository",
        repo: createdRepo,
        detail: "创建仓库并初始化本地 Git 仓库",
        metadata: { visibility: createdRepo.visibility, language: createdRepo.language },
      });
      recordCommunityActivity({
        repo: createdRepo,
        user,
        eventType: "repository.created",
        action: "创建了仓库",
        detail: createdRepo.description,
        subjectType: "repository",
        subjectId: createdRepo.id,
        url: repoPublicPath(createdRepo),
        createdAt,
      });
      sendJson(res, 201, repoSummaryFromStore(createdRepo, user, host));
      return;
    }

    const directRepoForkMatch = pathname.match(/^\/api\/repos\/([^/]+)\/([^/]+)\/fork$/);
    if (directRepoForkMatch) {
      const [, sourceOwner, sourceName] = directRepoForkMatch;
      if (!user) {
        requireLogin(res);
        return;
      }
      const store = getStore();
      const sourceRepo = store.getRepository(sourceOwner, sourceName);
      if (!sourceRepo) {
        sendError(res, 404, "没有找到这个仓库。");
        return;
      }
      if (!canReadRepo(sourceRepo, user)) {
        requireForbidden(res, "没有权限派生这个仓库。");
        return;
      }
      if (req.method !== "POST") {
        sendError(res, 405, "派生接口只支持 POST。");
        return;
      }

      const body = await readBody(req);
      const owner = user.username.toLowerCase();
      const requestedName = body.name || `${sourceRepo.name}-fork`;
      let name = "";
      try {
        name = safeSegment(requestedName).toLowerCase();
      } catch (error) {
        sendError(res, 400, error.message);
        return;
      }
      if (store.getRepository(owner, name)) {
        sendError(res, 409, "目标仓库已经存在，请换一个派生仓库名。");
        return;
      }

      const createdAt = now();
      const forkedRepo = store.createRepository({
        id: randomId("r"),
        owner,
        name,
        description: plainText(body.description, 240) || `Forked from ${sourceRepo.owner}/${sourceRepo.name}`,
        visibility: body.visibility === "public" && sourceRepo.visibility !== "private" ? "public" : "private",
        topics: sourceRepo.topics || [],
        language: sourceRepo.language || "JavaScript",
        stars: 0,
        forks: 0,
        watchers: 1,
        defaultBranch: sourceRepo.defaultBranch || "main",
        license: sourceRepo.license || "MIT",
        initialCommit: `Forked from ${sourceRepo.owner}/${sourceRepo.name}`,
        createdAt,
        updatedAt: createdAt,
      });

      try {
        copyRepoGitForFork(sourceRepo, forkedRepo);
      } catch (error) {
        store.deleteRepository(forkedRepo.id);
        try {
          fs.rmSync(repoGitPath(forkedRepo), { recursive: true, force: true });
        } catch (cleanupError) {
          // A stale partial fork can be cleaned manually; the API should report the original failure.
        }
        throw error;
      }

      store.updateRepository(sourceRepo.id, { forks: (sourceRepo.forks || 0) + 1, updatedAt: createdAt });
      recordAuditLog({
        req,
        user,
        action: "repository.forked",
        scope: "repository",
        repo: sourceRepo,
        targetType: "repository",
        targetId: forkedRepo.id,
        targetName: `${forkedRepo.owner}/${forkedRepo.name}`,
        detail: "派生仓库",
      });
      recordCommunityActivity({
        repo: forkedRepo,
        user,
        eventType: "repository.forked",
        action: "派生了仓库",
        detail: `来源：${sourceRepo.owner}/${sourceRepo.name}`,
        subjectType: "repository",
        subjectId: forkedRepo.id,
        url: repoPublicPath(forkedRepo),
        createdAt,
      });
      sendJson(res, 201, repoSummaryFromStore(forkedRepo, user, host));
      return;
    }

    const directRepoDeleteMatch = pathname.match(/^\/api\/repos\/([^/]+)\/([^/]+)$/);
    if (directRepoDeleteMatch) {
      const [, owner, name] = directRepoDeleteMatch;
      const store = getStore();
      const repo = store.getRepository(owner, name);
      if (!repo) {
        sendError(res, 404, "没有找到这个仓库。");
        return;
      }

      if (req.method !== "DELETE") {
        sendError(res, 405, "这个接口只支持删除仓库。");
        return;
      }

      if (!canAdminRepo(repo, user)) {
        requireForbidden(res, "只有仓库拥有者可以删除仓库。");
        return;
      }

      const body = await readBody(req);
      const confirmName = String(body.confirmName || "").trim();
      if (confirmName !== repo.name) {
        sendError(res, 400, "请完整输入仓库名后再删除。");
        return;
      }

      const removedIssueCount = store.listIssues({ repoId: repo.id }).length;
      const removedPullRequestCount = store.listPullRequests({ repoId: repo.id }).length;
      const moveState = moveRepoGitToTrash(repo);

      try {
        if (store.deleteRepository(repo.id) !== 1) {
          throw new Error("仓库删除失败。");
        }
        store.deleteActivitiesByTarget(`${repo.owner}/${repo.name}`);
        store.deleteActivitiesByTarget(repo.name);
        finalizeRepoGitRemoval(moveState);
        recordAuditLog({
          req,
          user,
          action: "repository.deleted",
          scope: "repository",
          targetType: "repository",
          targetName: repoTargetName(repo),
          detail: "删除仓库、本地裸 Git 仓库和关联协作数据",
          metadata: {
            removedIssues: removedIssueCount,
            removedPullRequests: removedPullRequestCount,
            removedGit: moveState.moved,
          },
        });
      } catch (error) {
        restoreRepoGitFromTrash(moveState);
        throw error;
      }

      sendJson(res, 200, {
        ok: true,
        deletedRepo: `${repo.owner}/${repo.name}`,
        removedIssues: removedIssueCount,
        removedPullRequests: removedPullRequestCount,
        removedGit: moveState.moved,
      });
      return;
    }

    const directRepoAuditMatch = pathname.match(/^\/api\/repos\/([^/]+)\/([^/]+)\/audit$/);
    if (directRepoAuditMatch) {
      const [, owner, name] = directRepoAuditMatch;
      const store = getStore();
      const repo = store.getRepository(owner, name);
      if (!repo) {
        sendError(res, 404, "Repository not found.");
        return;
      }
      if (!canAdminRepo(repo, user)) {
        requireForbidden(res, "Only repository owner can read repository audit logs.");
        return;
      }
      if (req.method !== "GET") {
        sendError(res, 405, "Audit log endpoint only supports GET.");
        return;
      }
      const result = store.queryAuditLogs(auditListOptions(parsedUrl.searchParams, { repoId: repo.id }));
      sendJson(res, 200, {
        ...result,
        auditLogs: result.auditLogs.map(publicAuditLog),
      });
      return;
    }

    const directRepoSettingsMatch = pathname.match(/^\/api\/repos\/([^/]+)\/([^/]+)\/settings$/);
    if (directRepoSettingsMatch) {
      const [, owner, name] = directRepoSettingsMatch;
      const store = getStore();
      const repo = store.getRepository(owner, name);
      if (!repo) {
        sendError(res, 404, "没有找到这个仓库。");
        return;
      }

      if (!canAdminRepo(repo, user)) {
        requireForbidden(res, "只有仓库拥有者可以访问和修改仓库设置。");
        return;
      }

      if (req.method === "GET") {
        sendJson(res, 200, repoSummaryFromStore(repo, user, host));
        return;
      }

      if (req.method === "PATCH") {
        const body = await readBody(req);
        const changes = {};
        const previousDefaultBranch = repo.defaultBranch || "main";
        const previousDefaultProtected = store.branchBlocksDirectPush(repo.id, previousDefaultBranch);
        const hasProtectionChange = Object.hasOwn(body, "protectDefaultBranch");
        if (Object.hasOwn(body, "description")) {
          changes.description = String(body.description || "").trim();
        }
        if (Object.hasOwn(body, "topics")) {
          changes.topics = parseTopics(body.topics);
        }
        if (Object.hasOwn(body, "language")) {
          changes.language = String(body.language || "").trim() || "未设置";
        }
        if (Object.hasOwn(body, "license")) {
          changes.license = String(body.license || "").trim() || "未选择";
        }
        if (Object.hasOwn(body, "defaultBranch")) {
          const nextBranch = String(body.defaultBranch || "").trim();
          const branches = getBranches(repo);
          if (!nextBranch || !branches.includes(nextBranch)) {
            sendError(res, 400, "只能选择已经存在的分支作为默认分支。");
            return;
          }
          changes.defaultBranch = nextBranch;
        }
        if (Object.hasOwn(body, "visibility")) {
          if (body.visibility !== "public" && body.visibility !== "private") {
            sendError(res, 400, "仓库可见性只能是 public 或 private。");
            return;
          }
          changes.visibility = body.visibility;
        }

        changes.updatedAt = now();
        const updatedRepo = store.updateRepository(repo.id, changes);
        const nextDefaultBranch = updatedRepo.defaultBranch || "main";
        const defaultBranchChanged = previousDefaultBranch !== nextDefaultBranch;
        const shouldProtectDefault = hasProtectionChange ? Boolean(body.protectDefaultBranch) : previousDefaultProtected && defaultBranchChanged;
        if (defaultBranchChanged && previousDefaultProtected) {
          store.deleteBranchProtection(updatedRepo.id, previousDefaultBranch);
        }
        if (hasProtectionChange || defaultBranchChanged) {
          if (shouldProtectDefault) {
            store.upsertBranchProtection({
              repoId: updatedRepo.id,
              branch: nextDefaultBranch,
              blockDirectPush: true,
              createdAt: changes.updatedAt,
              updatedAt: changes.updatedAt,
            });
          } else if (hasProtectionChange) {
            store.deleteBranchProtection(updatedRepo.id, nextDefaultBranch);
          }
        }
        ensureRepoHttpConfig(updatedRepo);
        const changedFields = [
          ...Object.keys(changes).filter((key) => key !== "updatedAt"),
          ...(hasProtectionChange || defaultBranchChanged ? ["protectDefaultBranch"] : []),
        ];
        recordAuditLog({
          req,
          user,
          action: "repository.settings_updated",
          scope: "repository",
          repo: updatedRepo,
          detail: "修改仓库设置",
          metadata: {
            changedFields,
            defaultBranch: nextDefaultBranch,
            protectDefaultBranch: store.branchBlocksDirectPush(updatedRepo.id, nextDefaultBranch),
          },
        });
        if (changedFields.length) {
          recordCommunityActivity({
            repo: updatedRepo,
            user,
            eventType: "repository.settings_updated",
            action: "修改了仓库设置",
            detail: changedFields.join("、"),
            subjectType: "repository",
            subjectId: updatedRepo.id,
            url: `${repoPublicPath(updatedRepo)}/settings`,
            createdAt: changes.updatedAt,
          });
        }
        sendJson(res, 200, repoSummaryFromStore(updatedRepo, user, host));
        return;
      }

      sendError(res, 405, "只支持查看或保存仓库设置。");
      return;
    }

    const directRepoWebhookDeliveriesMatch = pathname.match(/^\/api\/repos\/([^/]+)\/([^/]+)\/webhooks\/([^/]+)\/deliveries$/);
    if (directRepoWebhookDeliveriesMatch) {
      const [, owner, name, webhookIdRaw] = directRepoWebhookDeliveriesMatch;
      const webhookId = decodeURIComponent(webhookIdRaw);
      const store = getStore();
      const repo = store.getRepository(owner, name);
      if (!repo) {
        sendError(res, 404, "没有找到这个仓库。");
        return;
      }
      if (!canAdminRepo(repo, user)) {
        requireForbidden(res, "只有仓库 owner 可以查看 webhook 投递记录。");
        return;
      }
      const webhook = store.getRepositoryWebhook(repo.id, webhookId);
      if (!webhook) {
        sendError(res, 404, "没有找到这个 webhook。");
        return;
      }
      if (req.method !== "GET") {
        sendError(res, 405, "Webhook 投递记录只支持查看。");
        return;
      }
      sendJson(res, 200, {
        webhook: publicRepositoryWebhook(webhook),
        deliveries: store.listWebhookDeliveries(repo.id, { webhookId, limit: 50 }).map(publicWebhookDelivery),
      });
      return;
    }

    const directRepoWebhooksMatch = pathname.match(/^\/api\/repos\/([^/]+)\/([^/]+)\/webhooks(?:\/([^/]+))?$/);
    if (directRepoWebhooksMatch) {
      const [, owner, name, webhookIdRaw] = directRepoWebhooksMatch;
      const webhookId = webhookIdRaw ? decodeURIComponent(webhookIdRaw) : "";
      const store = getStore();
      const repo = store.getRepository(owner, name);
      if (!repo) {
        sendError(res, 404, "没有找到这个仓库。");
        return;
      }
      if (!canAdminRepo(repo, user)) {
        requireForbidden(res, "只有仓库 owner 可以管理 webhook。");
        return;
      }

      if (req.method === "GET" && !webhookId) {
        sendJson(res, 200, {
          webhooks: store.listRepositoryWebhooks(repo.id).map(publicRepositoryWebhook),
          deliveries: store.listWebhookDeliveries(repo.id, { limit: 20 }).map(publicWebhookDelivery),
        });
        return;
      }

      if (req.method === "POST" && !webhookId) {
        const body = await readBody(req);
        let url = "";
        try {
          url = normalizeWebhookUrl(body.url);
        } catch (error) {
          sendError(res, 400, error.message);
          return;
        }
        const timestamp = now();
        const webhook = store.createRepositoryWebhook({
          repoId: repo.id,
          url,
          secret: String(body.secret || "").trim().slice(0, 200),
          events: normalizeWebhookEvents(body.events),
          active: body.active === false ? false : true,
          createdBy: user.username,
          createdAt: timestamp,
          updatedAt: timestamp,
        });
        recordAuditLog({
          req,
          user,
          action: "webhook.created",
          scope: "repository",
          repo,
          targetType: "webhook",
          targetId: webhook.id,
          targetName: webhook.url,
          detail: "创建仓库 webhook",
          metadata: { events: webhook.events, active: webhook.active },
        });
        sendJson(res, 201, {
          webhook: publicRepositoryWebhook(webhook),
          webhooks: store.listRepositoryWebhooks(repo.id).map(publicRepositoryWebhook),
          repo: repoSummaryFromStore(repo, user, host),
        });
        return;
      }

      if ((req.method === "PATCH" || req.method === "DELETE") && webhookId) {
        const webhook = store.getRepositoryWebhook(repo.id, webhookId);
        if (!webhook) {
          sendError(res, 404, "没有找到这个 webhook。");
          return;
        }

        if (req.method === "PATCH") {
          const body = await readBody(req);
          const changes = { updatedAt: now() };
          if (Object.hasOwn(body, "url")) {
            try {
              changes.url = normalizeWebhookUrl(body.url);
            } catch (error) {
              sendError(res, 400, error.message);
              return;
            }
          }
          if (Object.hasOwn(body, "events")) changes.events = normalizeWebhookEvents(body.events);
          if (Object.hasOwn(body, "active")) changes.active = Boolean(body.active);
          if (Object.hasOwn(body, "secret")) changes.secret = String(body.secret || "").trim().slice(0, 200);
          const updatedWebhook = store.updateRepositoryWebhook(repo.id, webhook.id, changes);
          recordAuditLog({
            req,
            user,
            action: "webhook.updated",
            scope: "repository",
            repo,
            targetType: "webhook",
            targetId: updatedWebhook.id,
            targetName: updatedWebhook.url,
            detail: "修改仓库 webhook",
            metadata: {
              changedFields: Object.keys(changes).filter((key) => key !== "updatedAt" && key !== "secret"),
              secretChanged: Object.hasOwn(changes, "secret"),
              events: updatedWebhook.events,
              active: updatedWebhook.active,
            },
          });
          sendJson(res, 200, {
            webhook: publicRepositoryWebhook(updatedWebhook),
            webhooks: store.listRepositoryWebhooks(repo.id).map(publicRepositoryWebhook),
            repo: repoSummaryFromStore(repo, user, host),
          });
          return;
        }

        const removed = store.deleteRepositoryWebhook(repo.id, webhook.id);
        recordAuditLog({
          req,
          user,
          action: "webhook.deleted",
          scope: "repository",
          repo,
          targetType: "webhook",
          targetId: webhook.id,
          targetName: webhook.url,
          detail: "删除仓库 webhook",
          metadata: { removed: Boolean(removed) },
        });
        sendJson(res, 200, {
          ok: true,
          webhooks: store.listRepositoryWebhooks(repo.id).map(publicRepositoryWebhook),
          repo: repoSummaryFromStore(repo, user, host),
        });
        return;
      }

      sendError(res, 405, "Webhook 接口只支持查看、创建、修改和删除。");
      return;
    }

    const directRepoStarMatch = pathname.match(/^\/api\/repos\/([^/]+)\/([^/]+)\/star$/);
    if (directRepoStarMatch) {
      const [, owner, name] = directRepoStarMatch;
      const store = getStore();
      const repo = store.getRepository(owner, name);
      if (!repo) {
        sendError(res, 404, "没有找到这个仓库。");
        return;
      }
      if (!canReadRepo(repo, user)) {
        requireForbidden(res, "这个仓库是私有的，请使用仓库拥有者账号登录。");
        return;
      }
      if (!user) {
        requireLogin(res);
        return;
      }
      if (!["POST", "DELETE"].includes(req.method)) {
        sendError(res, 405, "仓库收藏只支持收藏和取消收藏。");
        return;
      }

      const starred = req.method === "POST";
      const updatedRepo = store.setRepositoryStar(repo.id, user.username, starred, now());
      recordAuditLog({
        req,
        user,
        action: starred ? "repository.starred" : "repository.unstarred",
        scope: "repository",
        repo,
        detail: starred ? "收藏仓库" : "取消收藏仓库",
      });
      sendJson(res, 200, repoSummaryFromStore(updatedRepo, user, host));
      return;
    }

    const directRepoWatchMatch = pathname.match(/^\/api\/repos\/([^/]+)\/([^/]+)\/watch$/);
    if (directRepoWatchMatch) {
      const [, owner, name] = directRepoWatchMatch;
      const store = getStore();
      const repo = store.getRepository(owner, name);
      if (!repo) {
        sendError(res, 404, "没有找到这个仓库。");
        return;
      }
      if (!canReadRepo(repo, user)) {
        requireForbidden(res, "这个仓库是私有的，请使用仓库拥有者账号登录。");
        return;
      }
      if (!user) {
        requireLogin(res);
        return;
      }
      if (!["POST", "DELETE"].includes(req.method)) {
        sendError(res, 405, "仓库关注只支持关注和取消关注。");
        return;
      }

      const watched = req.method === "POST";
      const updatedRepo = store.setRepositoryWatch(repo.id, user.username, watched, now());
      recordAuditLog({
        req,
        user,
        action: watched ? "repository.watched" : "repository.unwatched",
        scope: "repository",
        repo,
        detail: watched ? "关注仓库更新" : "取消关注仓库更新",
      });
      sendJson(res, 200, repoSummaryFromStore(updatedRepo, user, host));
      return;
    }

    const directRepoReleasesMatch = pathname.match(/^\/api\/repos\/([^/]+)\/([^/]+)\/releases$/);
    if (directRepoReleasesMatch) {
      const [, owner, name] = directRepoReleasesMatch;
      const store = getStore();
      const repo = store.getRepository(owner, name);
      if (!repo) {
        sendError(res, 404, "没有找到这个仓库。");
        return;
      }
      if (!canReadRepo(repo, user)) {
        requireForbidden(res, "没有权限查看这个仓库的发布记录。");
        return;
      }
      if (req.method === "GET") {
        sendJson(res, 200, { releases: store.listReleaseRecords(repo.id) });
        return;
      }
      if (req.method === "POST") {
        if (!canWriteRepo(repo, user)) {
          requireForbidden(res, "只有仓库 owner 或写权限协作者可以创建发布。");
          return;
        }
        const body = await readBody(req);
        let tagName = "";
        try {
          tagName = safeTagName(body.tagName || body.tag || "");
        } catch (error) {
          sendError(res, 400, error.message);
          return;
        }
        if (store.getReleaseRecord(repo.id, tagName)) {
          sendError(res, 409, "这个 tag 已经记录过发布。");
          return;
        }
        const barePath = repoGitPath(repo);
        try {
          runGit(["--git-dir", barePath, "rev-parse", "--verify", `refs/tags/${tagName}`]);
        } catch (error) {
          const target = String(body.target || repo.defaultBranch || "main").trim();
          let targetHash = "";
          try {
            targetHash = runGit(["--git-dir", barePath, "rev-parse", target]);
          } catch (targetError) {
            sendError(res, 400, "没有找到可用于创建 tag 的目标提交。");
            return;
          }
          runGit(["--git-dir", barePath, "tag", tagName, targetHash]);
        }
        const release = store.createReleaseRecord({
          id: randomId("rel"),
          repoId: repo.id,
          tagName,
          title: plainText(body.title, 160) || tagName,
          body: plainText(body.body, 4000),
          author: user.username,
          createdAt: now(),
        });
        recordAuditLog({
          req,
          user,
          action: "release.created",
          scope: "repository",
          repo,
          targetType: "release",
          targetId: release.id,
          targetName: tagName,
          detail: "创建仓库发布记录",
        });
        sendJson(res, 201, { release, releases: store.listReleaseRecords(repo.id) });
        return;
      }
      sendError(res, 405, "发布接口只支持查看和创建。");
      return;
    }

    const directRepoCollaboratorInvitationsMatch = pathname.match(/^\/api\/repos\/([^/]+)\/([^/]+)\/collaborator-invitations(?:\/([^/]+))?$/);
    if (directRepoCollaboratorInvitationsMatch) {
      const [, owner, name, invitationIdRaw] = directRepoCollaboratorInvitationsMatch;
      const invitationId = invitationIdRaw ? decodeURIComponent(invitationIdRaw) : "";
      const store = getStore();
      const repo = store.getRepository(owner, name);
      if (!repo) {
        sendError(res, 404, "没有找到这个仓库。");
        return;
      }
      if (!canAdminRepo(repo, user)) {
        requireForbidden(res, "只有仓库 owner 可以管理协作邀请。");
        return;
      }

      if (req.method === "GET" && !invitationId) {
        const status = (parsedUrl.searchParams.get("status") || "all").trim();
        const invitations = store
          .listRepositoryCollaboratorInvitations(repo.id, status === "all" ? {} : { status })
          .map((invitation) => publicCollaboratorInvitation(invitation, user, host));
        sendJson(res, 200, { invitations });
        return;
      }

      if (req.method === "POST" && !invitationId) {
        const body = await readBody(req);
        let username = "";
        try {
          username = normalizeUsername(body.username || "");
        } catch (error) {
          sendError(res, 400, "协作者用户名不合法。");
          return;
        }
        const permission = body.permission === "write" ? "write" : "read";
        if (username === repo.owner.toLowerCase()) {
          sendError(res, 400, "owner 不需要协作邀请。");
          return;
        }
        const account = store.getUserByUsername(username);
        if (!account) {
          sendError(res, 404, "没有找到这个用户，请先让 TA 注册账号。");
          return;
        }
        if (store.getRepositoryCollaborator(repo.id, account.username)) {
          sendError(res, 400, "这个用户已经是仓库协作者。");
          return;
        }
        const timestamp = now();
        const invitation = store.upsertRepositoryCollaboratorInvitation({
          repoId: repo.id,
          username: account.username,
          permission,
          invitedBy: user.username,
          status: "pending",
          createdAt: timestamp,
          updatedAt: timestamp,
          respondedAt: "",
        });
        createCollaboratorInvitationNotification(invitation, repo, user, "invited");
        recordAuditLog({
          req,
          user,
          action: "collaborator.invited",
          scope: "repository",
          repo,
          targetType: "collaborator_invitation",
          targetId: invitation.id,
          targetName: account.username,
          detail: `邀请协作者为 ${permission}`,
          metadata: { collaborator: account.username, permission },
        });
        recordCommunityActivity({
          repo,
          user,
          eventType: "collaborator.invited",
          action: "邀请了协作者",
          detail: `${account.username} · ${permission}`,
          subjectType: "collaborator_invitation",
          subjectId: invitation.id,
          url: `${repoPublicPath(repo)}/settings`,
          createdAt: timestamp,
        });
        sendJson(res, 201, {
          invitation: publicCollaboratorInvitation(invitation, user, host),
          invitations: store.listRepositoryCollaboratorInvitations(repo.id).map((item) => publicCollaboratorInvitation(item, user, host)),
          repo: repoSummaryFromStore(repo, user, host),
        });
        return;
      }

      if ((req.method === "PATCH" || req.method === "DELETE") && invitationId) {
        const invitation = store.getRepositoryCollaboratorInvitation(invitationId);
        if (!invitation || invitation.repoId !== repo.id) {
          sendError(res, 404, "没有找到这条协作邀请。");
          return;
        }
        if (invitation.status !== "pending") {
          sendError(res, 400, "这条协作邀请已经处理过。");
          return;
        }
        const timestamp = now();
        const canceled = store.updateRepositoryCollaboratorInvitation(invitation.id, {
          status: "canceled",
          updatedAt: timestamp,
          respondedAt: timestamp,
        });
        recordAuditLog({
          req,
          user,
          action: "collaborator.invitation_canceled",
          scope: "repository",
          repo,
          targetType: "collaborator_invitation",
          targetId: canceled.id,
          targetName: canceled.username,
          detail: "取消仓库协作邀请",
          metadata: { collaborator: canceled.username, permission: canceled.permission },
        });
        sendJson(res, 200, {
          invitation: publicCollaboratorInvitation(canceled, user, host),
          invitations: store.listRepositoryCollaboratorInvitations(repo.id).map((item) => publicCollaboratorInvitation(item, user, host)),
          repo: repoSummaryFromStore(repo, user, host),
        });
        return;
      }

      sendError(res, 405, "协作邀请接口只支持查看、邀请和取消。");
      return;
    }

    const directRepoCollaboratorsMatch = pathname.match(/^\/api\/repos\/([^/]+)\/([^/]+)\/collaborators(?:\/([^/]+))?$/);
    if (directRepoCollaboratorsMatch) {
      const [, owner, name, collaboratorName] = directRepoCollaboratorsMatch;
      const store = getStore();
      const repo = store.getRepository(owner, name);
      if (!repo) {
        sendError(res, 404, "没有找到这个仓库。");
        return;
      }
      if (!canAdminRepo(repo, user)) {
        requireForbidden(res, "只有仓库 owner 可以管理协作者。");
        return;
      }

      if (req.method === "GET" && !collaboratorName) {
        sendJson(res, 200, { collaborators: store.listRepositoryCollaborators(repo.id) });
        return;
      }

      if (req.method === "POST" && !collaboratorName) {
        const body = await readBody(req);
        let username = "";
        try {
          username = normalizeUsername(body.username || "");
        } catch (error) {
          sendError(res, 400, "协作者用户名不合法。");
          return;
        }
        const permission = body.permission === "write" ? "write" : "read";
        if (username === repo.owner.toLowerCase()) {
          sendError(res, 400, "owner 不需要添加为协作者。");
          return;
        }
        const account = store.getUserByUsername(username);
        if (!account) {
          sendError(res, 404, "没有找到这个用户，请先让 TA 注册账号。");
          return;
        }
        const saved = store.upsertRepositoryCollaborator({
          repoId: repo.id,
          username: account.username,
          permission,
          addedBy: user.username,
          createdAt: now(),
        });
        recordAuditLog({
          req,
          user,
          action: "collaborator.upserted",
          scope: "repository",
          repo,
          targetType: "collaborator",
          targetId: saved.id,
          targetName: account.username,
          detail: `添加或更新协作者为 ${permission}`,
          metadata: { collaborator: account.username, permission },
        });
        recordCommunityActivity({
          repo,
          user,
          eventType: "collaborator.upserted",
          action: "添加了协作者",
          detail: `${account.username} · ${permission}`,
          subjectType: "collaborator",
          subjectId: saved.id,
          url: `${repoPublicPath(repo)}/settings`,
          createdAt: saved.createdAt,
        });
        sendJson(res, 201, { collaborator: saved, repo: repoSummaryFromStore(repo, user, host) });
        return;
      }

      if (req.method === "DELETE" && collaboratorName) {
        const decodedCollaboratorName = decodeURIComponent(collaboratorName);
        const removed = store.deleteRepositoryCollaborator(repo.id, decodedCollaboratorName);
        if (!removed) {
          sendError(res, 404, "没有找到这个协作者。");
          return;
        }
        recordAuditLog({
          req,
          user,
          action: "collaborator.removed",
          scope: "repository",
          repo,
          targetType: "collaborator",
          targetName: decodedCollaboratorName,
          detail: "移除仓库协作者",
          metadata: { collaborator: decodedCollaboratorName },
        });
        recordCommunityActivity({
          repo,
          user,
          eventType: "collaborator.removed",
          action: "移除了协作者",
          detail: decodedCollaboratorName,
          subjectType: "collaborator",
          subjectId: decodedCollaboratorName,
          url: `${repoPublicPath(repo)}/settings`,
          createdAt: now(),
        });
        sendJson(res, 200, { ok: true, repo: repoSummaryFromStore(repo, user, host) });
        return;
      }

      sendError(res, 405, "协作者接口只支持查看、添加和移除。");
      return;
    }

    const directRepoIssueMetaMatch = pathname.match(/^\/api\/repos\/([^/]+)\/([^/]+)\/issue-meta$/);
    if (directRepoIssueMetaMatch) {
      const [, owner, name] = directRepoIssueMetaMatch;
      const store = getStore();
      const repo = store.getRepository(owner, name);
      if (!repo) {
        sendError(res, 404, "没有找到这个仓库。");
        return;
      }
      if (!canReadRepo(repo, user)) {
        requireForbidden(res, "这个仓库是私有的，请使用仓库拥有者账号登录。");
        return;
      }
      if (req.method !== "GET") {
        sendError(res, 405, "Issue 元数据接口只支持读取。");
        return;
      }
      sendJson(res, 200, issueMeta(repo));
      return;
    }

    const directRepoLabelsMatch = pathname.match(/^\/api\/repos\/([^/]+)\/([^/]+)\/labels(?:\/([^/]+))?$/);
    if (directRepoLabelsMatch) {
      const [, owner, name, labelId] = directRepoLabelsMatch;
      const store = getStore();
      const repo = store.getRepository(owner, name);
      if (!repo) {
        sendError(res, 404, "没有找到这个仓库。");
        return;
      }
      if (req.method === "GET" && !labelId) {
        if (!canReadRepo(repo, user)) {
          requireForbidden(res, "这个仓库是私有的，请使用仓库拥有者账号登录。");
          return;
        }
        sendJson(res, 200, { labels: store.listRepositoryIssueLabels(repo.id) });
        return;
      }
      if (!canAdminRepo(repo, user)) {
          requireForbidden(res, "只有仓库 owner 可以管理 Issue 标签。");
        return;
      }

      if (req.method === "POST" && !labelId) {
        const body = await readBody(req);
        const nameText = String(body.name || "").trim();
        if (!nameText || nameText.length > 24 || /[,，\r\n]/.test(nameText)) {
          sendError(res, 400, "标签名不能为空，且不能包含逗号或换行。");
          return;
        }
        if (store.getRepositoryIssueLabelByName(repo.id, nameText)) {
          sendError(res, 409, "这个标签已经存在。");
          return;
        }
        const createdAt = now();
        const label = store.createRepositoryIssueLabel({
          repoId: repo.id,
          name: nameText,
          color: normalizeColor(body.color),
          description: String(body.description || "").trim().slice(0, 120),
          createdAt,
          updatedAt: createdAt,
        });
        sendJson(res, 201, { label, meta: issueMeta(repo) });
        return;
      }

      const label = labelId ? store.getRepositoryIssueLabel(repo.id, decodeURIComponent(labelId)) : null;
      if (labelId && !label) {
        sendError(res, 404, "没有找到这个标签。");
        return;
      }

      if (req.method === "PATCH" && labelId) {
        const body = await readBody(req);
        const changes = { updatedAt: now() };
        if (Object.hasOwn(body, "name")) {
          const nameText = String(body.name || "").trim();
          if (!nameText || nameText.length > 24 || /[,，\r\n]/.test(nameText)) {
            sendError(res, 400, "标签名不能为空，且不能包含逗号或换行。");
            return;
          }
          const existing = store.getRepositoryIssueLabelByName(repo.id, nameText);
          if (existing && existing.id !== label.id) {
            sendError(res, 409, "这个标签已经存在。");
            return;
          }
          changes.name = nameText;
        }
        if (Object.hasOwn(body, "color")) changes.color = normalizeColor(body.color);
        if (Object.hasOwn(body, "description")) changes.description = String(body.description || "").trim().slice(0, 120);
        const updatedLabel = store.updateRepositoryIssueLabel(repo.id, label.id, changes);
        sendJson(res, 200, { label: updatedLabel, meta: issueMeta(repo) });
        return;
      }

      if (req.method === "DELETE" && labelId) {
        store.deleteRepositoryIssueLabel(repo.id, label.id);
        sendJson(res, 200, { ok: true, meta: issueMeta(repo) });
        return;
      }

      sendError(res, 405, "标签接口只支持读取、创建、更新和删除。");
      return;
    }

    const directRepoTemplatesMatch = pathname.match(/^\/api\/repos\/([^/]+)\/([^/]+)\/templates(?:\/([^/]+))?$/);
    if (directRepoTemplatesMatch) {
      const [, owner, name, templateId] = directRepoTemplatesMatch;
      const store = getStore();
      const repo = store.getRepository(owner, name);
      if (!repo) {
        sendError(res, 404, "没有找到这个仓库。");
        return;
      }
      if (req.method === "GET" && !templateId) {
        if (!canReadRepo(repo, user)) {
          requireForbidden(res, "这个仓库是私有的，请使用仓库拥有者账号登录。");
          return;
        }
        sendJson(res, 200, { templates: store.listRepositoryIssueTemplates(repo.id) });
        return;
      }
      if (!canAdminRepo(repo, user)) {
          requireForbidden(res, "只有仓库 owner 可以管理 Issue 模板。");
        return;
      }

      if (req.method === "POST" && !templateId) {
        const body = await readBody(req);
        const title = String(body.title || "").trim();
        if (!title || title.length > 48) {
            sendError(res, 400, "模板标题不能为空，且最多 48 个字符。");
          return;
        }
        const labels = parseIssueLabels(body.labels);
        const assignees = normalizeIssueAssignees(repo, body.assignees);
        ensureIssueLabels(repo, labels);
        const createdAt = now();
        const template = store.createRepositoryIssueTemplate({
          repoId: repo.id,
          title,
          type: String(body.type || "讨论").trim() || "讨论",
          body: plainText(body.body, 4000),
          labels,
          assignees,
          createdAt,
          updatedAt: createdAt,
        });
        sendJson(res, 201, { template, meta: issueMeta(repo) });
        return;
      }

      const template = templateId ? store.getRepositoryIssueTemplate(repo.id, decodeURIComponent(templateId)) : null;
      if (templateId && !template) {
        sendError(res, 404, "没有找到这个模板。");
        return;
      }

      if (req.method === "PATCH" && templateId) {
        const body = await readBody(req);
        const changes = { updatedAt: now() };
        if (Object.hasOwn(body, "title")) {
          const title = String(body.title || "").trim();
          if (!title || title.length > 48) {
              sendError(res, 400, "模板标题不能为空，且最多 48 个字符。");
            return;
          }
          changes.title = title;
        }
        if (Object.hasOwn(body, "type")) changes.type = String(body.type || "讨论").trim() || "讨论";
        if (Object.hasOwn(body, "body")) changes.body = plainText(body.body, 4000);
        if (Object.hasOwn(body, "labels")) {
          changes.labels = parseIssueLabels(body.labels);
          ensureIssueLabels(repo, changes.labels);
        }
        if (Object.hasOwn(body, "assignees")) changes.assignees = normalizeIssueAssignees(repo, body.assignees);
        const updatedTemplate = store.updateRepositoryIssueTemplate(repo.id, template.id, changes);
        sendJson(res, 200, { template: updatedTemplate, meta: issueMeta(repo) });
        return;
      }

      if (req.method === "DELETE" && templateId) {
        store.deleteRepositoryIssueTemplate(repo.id, template.id);
        sendJson(res, 200, { ok: true, meta: issueMeta(repo) });
        return;
      }

      sendError(res, 405, "模板接口只支持读取、创建、更新和删除。");
      return;
    }

    const directPullMatch = pathname.match(/^\/api\/repos\/([^/]+)\/([^/]+)\/pulls(?:\/(\d+))?(?:\/(comments|reviews|line-comments|issues|subscription)(?:\/([^/]+))?)?$/);
    if (directPullMatch) {
      const [, owner, name, numberText, childAction, childId] = directPullMatch;
      const store = getStore();
      const repo = store.getRepository(owner, name);
      if (!repo) {
        sendError(res, 404, "没有找到这个仓库。");
        return;
      }
      if (!canReadRepo(repo, user)) {
        requireForbidden(res, "这个仓库是私有的，请使用仓库拥有者账号登录。");
        return;
      }

      if (!numberText) {
        if (req.method === "GET") {
          const result = store.queryPullRequests(pullRequestListOptions(parsedUrl.searchParams, { repoId: repo.id }));
          const pullRequests = result.pullRequests.map((pullRequest) => redactPullRequestForTakedown(user, repo, pullRequest, false));
          sendJson(res, 200, {
            branches: repoBranches(repo),
            pullRequests,
            pagination: result.pagination,
            counts: result.counts,
          });
          return;
        }

        if (req.method === "POST") {
          if (!user) {
            requireLogin(res);
            return;
          }
          const body = await readBody(req);
          if (
            !enforceAbuseBudget(req, res, {
              scope: "pull.create",
              limit: ABUSE_LIMITS.pullCreate,
              actor: user.username,
              detail: "Pull Request 创建接口触发高频限制",
            })
          ) {
            return;
          }
          const title = plainText(body.title, 160);
          const baseBranch = String(body.baseBranch || repo.defaultBranch || "main").trim();
          const headBranch = String(body.headBranch || "").trim();
          if (!title) {
            sendError(res, 400, "合并请求标题不能为空。");
            return;
          }
          const pullBody = plainText(body.body, 4000);
          if (rejectSuspiciousText(res, `${title}\n${pullBody}`, "合并请求内容")) {
            return;
          }
          if (!baseBranch || !headBranch || baseBranch === headBranch) {
            sendError(res, 400, "请选择不同的目标分支和来源分支。");
            return;
          }
          if (!branchExists(repo, baseBranch) || !branchExists(repo, headBranch)) {
            sendError(res, 400, "目标分支或来源分支不存在。");
            return;
          }

          const createdAt = now();
          const linkedIssueNumbers = parseIssueNumbers(body.issueNumber, body.linkedIssues, body.title, body.body);
          const linkedIssueIds = linkedIssueNumbers
            .map((issueNumber) => store.getIssue(repo.id, issueNumber))
            .filter(Boolean)
            .map((issue) => issue.id);
          const pullRequest = store.createPullRequest({
            id: randomId("pr"),
            repoId: repo.id,
            number: store.nextPullRequestNumber(repo.id),
            title,
            body: pullBody,
            author: user.username,
            baseBranch,
            headBranch,
            status: "open",
            comments: [],
            linkedIssueIds,
            createdAt,
            updatedAt: createdAt,
            mergedAt: null,
            mergedBy: null,
          });
          syncPullRequestSubscriptions(repo, pullRequest, createdAt);
          const mentioned = notifyMentionedUsers({
            repo,
            actor: user,
            subjectType: "pull",
            subject: pullRequest,
            text: textParts(title, body.body),
            eventId: "opened",
            url: pullRequestPublicPath(repo, pullRequest),
            createdAt,
          });
          notifyPullRequestSubscribers(repo, pullRequest, {
            actor: user,
            type: "pull.opened",
            title: `${user.username} 创建了合并请求 #${pullRequest.number}`,
            body: notificationSnippet(`${pullRequest.title} ${pullRequest.body}`),
            eventId: "opened",
            createdAt,
            skip: mentioned,
          });
          recordCommunityActivity({
            repo,
            user,
            eventType: "pull.opened",
            action: "创建了合并请求",
            detail: `#${pullRequest.number} ${pullRequest.title}`,
            subjectType: "pull",
            subjectId: pullRequest.id,
            subjectNumber: pullRequest.number,
            url: pullRequestPublicPath(repo, pullRequest),
            createdAt,
          });
          store.updateRepository(repo.id, { updatedAt: createdAt });
          sendJson(res, 201, redactPullRequestForTakedown(user, repo, pullRequest, true));
          return;
        }
      }

      const pullRequest = numberText ? store.getPullRequest(repo.id, Number(numberText)) : null;
      if (numberText && !pullRequest) {
        sendError(res, 404, "没有找到这个合并请求。");
        return;
      }

      if (childAction === "subscription") {
        if (!user) {
          requireLogin(res);
          return;
        }
        if (req.method === "GET") {
          sendJson(res, 200, { subscription: pullRequestSubscriptionSummary(pullRequest, user) });
          return;
        }
        if (req.method === "PUT") {
          store.subscribePullRequest(pullRequest.id, user.username, "manual", now());
          sendJson(res, 200, { ok: true, pullRequest: redactPullRequestForTakedown(user, repo, store.getPullRequestById(pullRequest.id), true) });
          return;
        }
        if (req.method === "DELETE") {
          store.unsubscribePullRequest(pullRequest.id, user.username);
          sendJson(res, 200, { ok: true, pullRequest: redactPullRequestForTakedown(user, repo, store.getPullRequestById(pullRequest.id), true) });
          return;
        }
        sendError(res, 405, "订阅接口只支持读取、订阅和取消订阅。");
        return;
      }

      if (req.method === "GET" && !childAction) {
        sendJson(res, 200, redactPullRequestForTakedown(user, repo, pullRequest, true));
        return;
      }

      if (req.method === "PATCH" && !childAction) {
        if (!canWriteRepo(repo, user)) {
          requireForbidden(res, "只有仓库拥有者可以合并 Pull Request。");
          return;
        }
        const body = await readBody(req);
        if (body.action !== "merge") {
          sendError(res, 400, "当前只支持 merge 操作。");
          return;
        }
        if (pullRequest.status !== "open") {
          sendError(res, 400, "这个合并请求已经处理过。");
          return;
        }

        const mergeStrategy = normalizeMergeStrategy(body.strategy || body.mergeStrategy || "merge");
        if (!mergeStrategy) {
          sendError(res, 400, "合并策略只能是 merge、squash 或 rebase。");
          return;
        }
        mergePullRequest(repo, pullRequest, user, mergeStrategy);
        const updatedPullRequest = store.updatePullRequest(pullRequest.id, {
          status: pullRequest.status,
          updatedAt: pullRequest.updatedAt,
          mergedAt: pullRequest.mergedAt,
          mergedBy: pullRequest.mergedBy,
          mergeCommit: pullRequest.mergeCommit,
          mergeStrategy: pullRequest.mergeStrategy,
        });
        syncPullRequestSubscriptions(repo, updatedPullRequest, pullRequest.updatedAt);
        notifyPullRequestSubscribers(repo, updatedPullRequest, {
          actor: user,
          type: "pull.merged",
          title: `${user.username} 合并了合并请求 #${updatedPullRequest.number}`,
          body: notificationSnippet(updatedPullRequest.title),
          eventId: `merged:${updatedPullRequest.mergeCommit || pullRequest.updatedAt}`,
          createdAt: pullRequest.updatedAt,
        });
        recordCommunityActivity({
          repo,
          user,
          eventType: "pull.merged",
          action: "合并了合并请求",
          detail: `#${updatedPullRequest.number} ${updatedPullRequest.title} · ${mergeStrategyLabel(updatedPullRequest.mergeStrategy || "merge")}`,
          subjectType: "pull",
          subjectId: updatedPullRequest.id,
          subjectNumber: updatedPullRequest.number,
          url: pullRequestPublicPath(repo, updatedPullRequest),
          createdAt: pullRequest.updatedAt,
        });
        store.updateRepository(repo.id, { updatedAt: pullRequest.updatedAt });
        sendJson(res, 200, redactPullRequestForTakedown(user, repo, updatedPullRequest, true));
        return;
      }

      if ((childAction === "comments" || childAction === "line-comments") && childId) {
        if (!user) {
          requireLogin(res);
          return;
        }
        const commentId = decodeURIComponent(childId);
        const isLineComment = childAction === "line-comments";
        const comment = isLineComment
          ? store.getPullRequestLineComment(pullRequest.id, commentId)
          : store.getPullRequestComment(pullRequest.id, commentId);
        if (!comment) {
          sendError(res, 404, "没有找到这条评论。");
          return;
        }

        if (req.method === "PATCH") {
          if (!canEditComment(comment, user)) {
            requireForbidden(res, "只有评论作者可以编辑这条评论。");
            return;
          }
          const body = await readBody(req);
          const commentBody = plainText(body.body, 4000);
          if (!commentBody) {
            sendError(res, 400, "评论内容不能为空。");
            return;
          }
          if (rejectSuspiciousText(res, commentBody, "评论内容")) {
            return;
          }
          const updatedAt = now();
          const changedPullRequest = isLineComment
            ? store.updatePullRequestLineComment(pullRequest.id, comment.id, { body: commentBody, updatedAt })
            : store.updatePullRequestComment(pullRequest.id, comment.id, { body: commentBody, updatedAt });
          const updatedPullRequest = store.updatePullRequest(changedPullRequest.id, { updatedAt });
          store.updateRepository(repo.id, { updatedAt });
          sendJson(res, 200, redactPullRequestForTakedown(user, repo, updatedPullRequest, true));
          return;
        }

        if (req.method === "DELETE") {
          if (!canDeleteComment(repo, comment, user)) {
          requireForbidden(res, "只有评论作者、仓库 owner 或写权限协作者可以删除这条评论。");
            return;
          }
          const updatedAt = now();
          const changedPullRequest = isLineComment
            ? store.deletePullRequestLineComment(pullRequest.id, comment.id, updatedAt)
            : store.deletePullRequestComment(pullRequest.id, comment.id, updatedAt);
          const updatedPullRequest = store.updatePullRequest(changedPullRequest.id, { updatedAt });
          store.updateRepository(repo.id, { updatedAt });
          sendJson(res, 200, redactPullRequestForTakedown(user, repo, updatedPullRequest, true));
          return;
        }

        sendError(res, 405, "评论接口只支持编辑和删除。");
        return;
      }

      if (req.method === "POST" && childAction === "comments") {
        if (!user) {
          requireLogin(res);
          return;
        }
        const body = await readBody(req);
        if (
          !enforceAbuseBudget(req, res, {
            scope: "pull.comment",
            limit: ABUSE_LIMITS.pullComment,
            actor: user.username,
            detail: "Pull Request 评论接口触发高频限制",
          })
        ) {
          return;
        }
        const commentBody = plainText(body.body, 4000);
        if (!commentBody) {
          sendError(res, 400, "评论内容不能为空。");
          return;
        }
        if (rejectSuspiciousText(res, commentBody, "评论内容")) {
          return;
        }

        const updatedAt = now();
        const commentId = randomId("prc");
        store.addPullRequestComment(pullRequest.id, {
          id: commentId,
          author: user.username,
          body: commentBody,
          createdAt: updatedAt,
        });
        const updatedPullRequest = store.updatePullRequest(pullRequest.id, { updatedAt });
        syncPullRequestSubscriptions(repo, updatedPullRequest, updatedAt);
        store.subscribePullRequest(updatedPullRequest.id, user.username, "participant", updatedAt);
        const mentioned = notifyMentionedUsers({
          repo,
          actor: user,
          subjectType: "pull",
          subject: updatedPullRequest,
          text: commentBody,
          eventId: commentId,
          url: pullRequestPublicPath(repo, updatedPullRequest),
          createdAt: updatedAt,
        });
        notifyPullRequestSubscribers(repo, updatedPullRequest, {
          actor: user,
          type: "pull.comment",
          title: `${user.username} 评论了合并请求 #${updatedPullRequest.number}`,
          body: notificationSnippet(commentBody),
          eventId: commentId,
          createdAt: updatedAt,
          skip: mentioned,
        });
        recordCommunityActivity({
          repo,
          user,
          eventType: "pull.comment",
          action: "评论了合并请求",
          detail: `#${updatedPullRequest.number} ${notificationSnippet(commentBody, updatedPullRequest.title)}`,
          subjectType: "pull",
          subjectId: updatedPullRequest.id,
          subjectNumber: updatedPullRequest.number,
          url: pullRequestPublicPath(repo, updatedPullRequest),
          createdAt: updatedAt,
        });
        store.updateRepository(repo.id, { updatedAt });
        sendJson(res, 201, redactPullRequestForTakedown(user, repo, updatedPullRequest, true));
        return;
      }

      if (req.method === "POST" && childAction === "reviews") {
        if (!user) {
          requireLogin(res);
          return;
        }
        const body = await readBody(req);
        if (
          !enforceAbuseBudget(req, res, {
            scope: "pull.review",
            limit: ABUSE_LIMITS.pullComment,
            actor: user.username,
            detail: "Pull Request 审阅接口触发高频限制",
          })
        ) {
          return;
        }
        const state = String(body.state || "commented").trim();
        if (!["approved", "changes_requested", "commented"].includes(state)) {
            sendError(res, 400, "审阅状态只能是 approved、changes_requested 或 commented。");
          return;
        }
        const reviewBody = plainText(body.body, 4000);
        if (state === "commented" && !reviewBody) {
          sendError(res, 400, "普通审阅需要填写评论内容。");
          return;
        }
        if (rejectSuspiciousText(res, reviewBody, "审阅内容")) {
          return;
        }

        const updatedAt = now();
        const reviewId = randomId("prr");
        store.addPullRequestReview(pullRequest.id, {
          id: reviewId,
          author: user.username,
          state,
          body: reviewBody,
          createdAt: updatedAt,
        });
        const updatedPullRequest = store.updatePullRequest(pullRequest.id, { updatedAt });
        syncPullRequestSubscriptions(repo, updatedPullRequest, updatedAt);
        store.subscribePullRequest(updatedPullRequest.id, user.username, "reviewer", updatedAt);
        const mentioned = notifyMentionedUsers({
          repo,
          actor: user,
          subjectType: "pull",
          subject: updatedPullRequest,
          text: reviewBody,
          eventId: reviewId,
          url: pullRequestPublicPath(repo, updatedPullRequest),
          createdAt: updatedAt,
        });
        notifyPullRequestSubscribers(repo, updatedPullRequest, {
          actor: user,
          type: "pull.review",
          title: `${user.username} ${pullReviewStateText(state)}合并请求 #${updatedPullRequest.number}`,
          body: notificationSnippet(reviewBody, pullReviewStateText(state)),
          eventId: reviewId,
          createdAt: updatedAt,
          skip: mentioned,
        });
        recordCommunityActivity({
          repo,
          user,
          eventType: "pull.review",
          action: `${pullReviewStateText(state)}合并请求`,
          detail: `#${updatedPullRequest.number} ${updatedPullRequest.title}`,
          subjectType: "pull",
          subjectId: updatedPullRequest.id,
          subjectNumber: updatedPullRequest.number,
          url: pullRequestPublicPath(repo, updatedPullRequest),
          createdAt: updatedAt,
        });
        store.updateRepository(repo.id, { updatedAt });
        sendJson(res, 201, redactPullRequestForTakedown(user, repo, updatedPullRequest, true));
        return;
      }

      if (req.method === "POST" && childAction === "line-comments") {
        if (!user) {
          requireLogin(res);
          return;
        }
        const body = await readBody(req);
        if (
          !enforceAbuseBudget(req, res, {
            scope: "pull.line_comment",
            limit: ABUSE_LIMITS.pullComment,
            actor: user.username,
            detail: "Pull Request 行评论接口触发高频限制",
          })
        ) {
          return;
        }
        const filePath = normalizeGitPath(body.filePath || "");
        const side = body.side === "left" ? "left" : "right";
        const oldLine = Number(body.oldLine || 0);
        const newLine = Number(body.newLine || 0);
        const commentBody = plainText(body.body, 2000);
        if (!filePath) {
          sendError(res, 400, "请选择要评论的文件。");
          return;
        }
        if (!commentBody) {
          sendError(res, 400, "行评论内容不能为空。");
          return;
        }
        if (rejectSuspiciousText(res, commentBody, "行评论内容")) {
          return;
        }
        if (side === "left" && (!Number.isInteger(oldLine) || oldLine < 1)) {
          sendError(res, 400, "左侧评论需要填写有效旧行号。");
          return;
        }
        if (side === "right" && (!Number.isInteger(newLine) || newLine < 1)) {
          sendError(res, 400, "右侧评论需要填写有效新行号。");
          return;
        }

        const updatedAt = now();
        const lineCommentId = randomId("prlc");
        store.addPullRequestLineComment(pullRequest.id, {
          id: lineCommentId,
          author: user.username,
          filePath,
          oldLine: side === "left" ? oldLine : null,
          newLine: side === "right" ? newLine : null,
          side,
          body: commentBody,
          createdAt: updatedAt,
        });
        const updatedPullRequest = store.updatePullRequest(pullRequest.id, { updatedAt });
        syncPullRequestSubscriptions(repo, updatedPullRequest, updatedAt);
        store.subscribePullRequest(updatedPullRequest.id, user.username, "participant", updatedAt);
        const mentioned = notifyMentionedUsers({
          repo,
          actor: user,
          subjectType: "pull",
          subject: updatedPullRequest,
          text: commentBody,
          eventId: lineCommentId,
          url: pullRequestPublicPath(repo, updatedPullRequest),
          createdAt: updatedAt,
        });
        notifyPullRequestSubscribers(repo, updatedPullRequest, {
          actor: user,
          type: "pull.line_comment",
          title: `${user.username} 在合并请求 #${updatedPullRequest.number} 添加了行评论`,
          body: notificationSnippet(`${filePath}: ${commentBody}`),
          eventId: lineCommentId,
          createdAt: updatedAt,
          skip: mentioned,
        });
        recordCommunityActivity({
          repo,
          user,
          eventType: "pull.line_comment",
          action: "添加了行评论",
          detail: `#${updatedPullRequest.number} ${filePath}`,
          subjectType: "pull",
          subjectId: updatedPullRequest.id,
          subjectNumber: updatedPullRequest.number,
          url: pullRequestPublicPath(repo, updatedPullRequest),
          createdAt: updatedAt,
        });
        store.updateRepository(repo.id, { updatedAt });
        sendJson(res, 201, redactPullRequestForTakedown(user, repo, updatedPullRequest, true));
        return;
      }

      if (req.method === "POST" && childAction === "issues") {
        if (!user) {
          requireLogin(res);
          return;
        }
        const body = await readBody(req);
        const issueNumber = Number(body.issueNumber || body.number || 0);
        if (!Number.isInteger(issueNumber) || issueNumber < 1) {
          sendError(res, 400, "请选择要关联的 Issue。");
          return;
        }
        const issue = store.getIssue(repo.id, issueNumber);
        if (!issue) {
          sendError(res, 404, "没有找到这个 Issue。");
          return;
        }

        const updatedAt = now();
        store.linkPullRequestIssue(pullRequest.id, issue.id, updatedAt);
        const updatedPullRequest = store.updatePullRequest(pullRequest.id, { updatedAt });
        syncPullRequestSubscriptions(repo, updatedPullRequest, updatedAt);
        store.updateRepository(repo.id, { updatedAt });
        sendJson(res, 201, redactPullRequestForTakedown(user, repo, updatedPullRequest, true));
        return;
      }
    }

    const issueBulkMatch = pathname.match(/^\/api\/repos\/([^/]+)\/([^/]+)\/issues\/bulk$/);
    if (issueBulkMatch) {
      const [, owner, name] = issueBulkMatch;
      const store = getStore();
      const repo = store.getRepository(owner, name);
      if (!repo) {
        sendError(res, 404, "没有找到这个仓库。");
        return;
      }
      if (!canReadRepo(repo, user)) {
        requireForbidden(res, "这个仓库是私有的，请使用仓库拥有者账号登录。");
        return;
      }
      if (req.method !== "PATCH") {
        sendError(res, 405, "批量 Issue 接口只支持 PATCH。");
        return;
      }
      if (!canWriteRepo(repo, user)) {
        requireForbidden(res, "只有仓库 owner 或写权限协作者可以批量修改 Issue。");
        return;
      }

      const body = await readBody(req);
      const issueNumbers = [
        ...new Set(
          (Array.isArray(body.issueNumbers) ? body.issueNumbers : [])
            .map((value) => Number(value))
            .filter((value) => Number.isInteger(value) && value > 0)
        ),
      ];
      if (!issueNumbers.length) {
        sendError(res, 400, "请先选择要修改的 Issue。");
        return;
      }

      const changes = {};
      if (Object.hasOwn(body, "labels")) {
        changes.labels = parseIssueLabels(body.labels);
        ensureIssueLabels(repo, changes.labels);
      }
      if (Object.hasOwn(body, "assignees")) {
        try {
          changes.assignees = normalizeIssueAssignees(repo, body.assignees);
        } catch (error) {
          sendError(res, 400, error.message);
          return;
        }
      }
      if (!Object.keys(changes).length) {
        sendError(res, 400, "没有可修改的字段。");
        return;
      }

      const updatedAt = now();
      const updatedIssues = [];
      for (const issueNumber of issueNumbers) {
        const issue = store.getIssue(repo.id, issueNumber);
        if (!issue) {
          sendError(res, 404, `没有找到 Issue #${issueNumber}。`);
          return;
        }
        const updatedIssue = store.updateIssue(issue.id, { ...changes, updatedAt });
        syncIssueSubscriptions(repo, updatedIssue, updatedAt);
        updatedIssues.push(issueSummary(updatedIssue, user));
      }
      store.updateRepository(repo.id, { updatedAt });
      sendJson(res, 200, { ok: true, updated: updatedIssues.length, issues: updatedIssues, meta: issueMeta(repo) });
      return;
    }

    const directIssueDetailMatch = pathname.match(/^\/api\/repos\/([^/]+)\/([^/]+)\/issues\/(\d+)(?:\/(comments|subscription)(?:\/([^/]+))?)?$/);
    if (directIssueDetailMatch) {
      const [, owner, name, numberText, childAction, childId] = directIssueDetailMatch;
      const store = getStore();
      const repo = store.getRepository(owner, name);
      if (!repo) {
        sendError(res, 404, "没有找到这个仓库。");
        return;
      }
      if (!canReadRepo(repo, user)) {
        requireForbidden(res, "这个仓库是私有的，请使用仓库拥有者账号登录。");
        return;
      }

      const issue = store.getIssue(repo.id, Number(numberText));
      if (!issue) {
        sendError(res, 404, "没有找到这个 Issue。");
        return;
      }

      if (childAction === "subscription") {
        if (!user) {
          requireLogin(res);
          return;
        }
        if (req.method === "GET") {
          sendJson(res, 200, { subscription: issueSubscriptionSummary(issue, user) });
          return;
        }
        if (req.method === "PUT") {
          store.subscribeIssue(issue.id, user.username, "manual", now());
          sendJson(res, 200, { ok: true, issue: issueSummary(store.getIssueById(issue.id), user) });
          return;
        }
        if (req.method === "DELETE") {
          store.unsubscribeIssue(issue.id, user.username);
          sendJson(res, 200, { ok: true, issue: issueSummary(store.getIssueById(issue.id), user) });
          return;
        }
        sendError(res, 405, "订阅接口只支持读取、订阅和取消订阅。");
        return;
      }

      if (req.method === "GET" && !childAction) {
        sendJson(res, 200, issueSummary(issue, user));
        return;
      }

      if (req.method === "PATCH" && !childAction) {
        if (!canWriteRepo(repo, user)) {
          requireForbidden(res, "只有仓库 owner 或写权限协作者可以编辑 Issue。");
          return;
        }
        const body = await readBody(req);
        const updatedAt = now();
        const previousStatus = issue.status;
        const changes = { updatedAt };
        if (Object.hasOwn(body, "title")) {
          const title = plainText(body.title, 160);
          if (!title) {
            sendError(res, 400, "Issue 标题不能为空。");
            return;
          }
          if (rejectSuspiciousText(res, title, "Issue 标题")) {
            return;
          }
          changes.title = title;
        }
        if (Object.hasOwn(body, "status")) {
          if (body.status !== "open" && body.status !== "closed") {
            sendError(res, 400, "只支持 open 或 closed 状态。");
            return;
          }
          changes.status = body.status;
        }
        if (Object.hasOwn(body, "type")) changes.type = String(body.type || "讨论").trim() || "讨论";
        if (Object.hasOwn(body, "labels")) {
          changes.labels = parseIssueLabels(body.labels);
          ensureIssueLabels(repo, changes.labels);
        }
        if (Object.hasOwn(body, "assignees")) {
          try {
            changes.assignees = normalizeIssueAssignees(repo, body.assignees);
          } catch (error) {
            sendError(res, 400, error.message);
            return;
          }
        }
        let updatedIssue = store.updateIssue(issue.id, changes);
        if (Object.hasOwn(body, "body")) {
          const issueBody = plainText(body.body, 4000);
          if (rejectSuspiciousText(res, issueBody, "Issue 内容")) {
            return;
          }
          updatedIssue = store.updateIssueRootComment(issue.id, {
            author: issue.author,
            body: issueBody,
            updatedAt,
          });
        }
        syncIssueSubscriptions(repo, updatedIssue, updatedAt);
        const mentioned = Object.hasOwn(body, "body")
          ? notifyMentionedUsers({
              repo,
              actor: user,
              subjectType: "issue",
              subject: updatedIssue,
              text: body.body,
              eventId: `body:${updatedAt}`,
              url: issuePublicPath(repo, updatedIssue),
              createdAt: updatedAt,
            })
          : new Set();
        if (Object.hasOwn(changes, "status") && changes.status !== previousStatus) {
          notifyIssueSubscribers(repo, updatedIssue, {
            actor: user,
            type: `issue.${changes.status}`,
          title: `${user.username} ${issueStatusText(changes.status)} Issue #${updatedIssue.number}`,
            body: notificationSnippet(updatedIssue.title),
            eventId: `status:${previousStatus}:${changes.status}:${updatedAt}`,
            createdAt: updatedAt,
            skip: mentioned,
          });
          recordCommunityActivity({
            repo,
            user,
            eventType: `issue.${changes.status}`,
            action: `${issueStatusText(changes.status)} Issue`,
            detail: `#${updatedIssue.number} ${updatedIssue.title}`,
            subjectType: "issue",
            subjectId: updatedIssue.id,
            subjectNumber: updatedIssue.number,
            url: issuePublicPath(repo, updatedIssue),
            createdAt: updatedAt,
          });
        }
        store.updateRepository(repo.id, { updatedAt });
        sendJson(res, 200, issueSummary(updatedIssue, user));
        return;
      }

      if (req.method === "DELETE" && !childAction) {
        if (!canWriteRepo(repo, user)) {
          requireForbidden(res, "只有仓库 owner 或写权限协作者可以删除 Issue。");
          return;
        }
        store.deleteIssue(issue.id);
        const updatedAt = now();
        store.updateRepository(repo.id, { updatedAt });
        sendJson(res, 200, { ok: true, deletedIssue: issue.number });
        return;
      }

      if (childAction === "comments" && childId) {
        if (!user) {
          requireLogin(res);
          return;
        }
        const comment = store.getIssueComment(issue.id, decodeURIComponent(childId));
        if (!comment) {
          sendError(res, 404, "没有找到这条评论。");
          return;
        }
        if (comment.position === 1) {
          sendError(res, 400, "Issue 正文请在编辑 Issue 时修改，不能作为普通评论处理。");
          return;
        }

        if (req.method === "PATCH") {
          if (!canEditComment(comment, user)) {
            requireForbidden(res, "只有评论作者可以编辑这条评论。");
            return;
          }
          const body = await readBody(req);
          const commentBody = plainText(body.body, 4000);
          if (!commentBody) {
            sendError(res, 400, "评论内容不能为空。");
            return;
          }
          if (rejectSuspiciousText(res, commentBody, "评论内容")) {
            return;
          }
          const updatedAt = now();
          const changedIssue = store.updateIssueComment(issue.id, comment.id, { body: commentBody, updatedAt });
          const updatedIssue = store.updateIssue(changedIssue.id, { updatedAt });
          store.updateRepository(repo.id, { updatedAt });
          sendJson(res, 200, issueSummary(updatedIssue, user));
          return;
        }

        if (req.method === "DELETE") {
          if (!canDeleteComment(repo, comment, user)) {
          requireForbidden(res, "只有评论作者、仓库 owner 或写权限协作者可以删除这条评论。");
            return;
          }
          const updatedAt = now();
          const changedIssue = store.deleteIssueComment(issue.id, comment.id, updatedAt);
          const updatedIssue = store.updateIssue(changedIssue.id, { updatedAt });
          store.updateRepository(repo.id, { updatedAt });
          sendJson(res, 200, issueSummary(updatedIssue, user));
          return;
        }

        sendError(res, 405, "评论接口只支持编辑和删除。");
        return;
      }

      if (req.method === "POST" && childAction === "comments") {
        if (!user) {
          requireLogin(res);
          return;
        }
        const body = await readBody(req);
        if (
          !enforceAbuseBudget(req, res, {
            scope: "issue.comment",
            limit: ABUSE_LIMITS.issueComment,
            actor: user.username,
            detail: "Issue 评论接口触发高频限制",
          })
        ) {
          return;
        }
        const commentBody = plainText(body.body, 4000);
        if (!commentBody) {
          sendError(res, 400, "评论内容不能为空。");
          return;
        }
        if (rejectSuspiciousText(res, commentBody, "评论内容")) {
          return;
        }

        const updatedAt = now();
        const commentId = randomId("ic");
        const updatedIssue = store.addIssueComment(issue.id, {
          id: commentId,
          author: user.username,
          body: commentBody,
          createdAt: updatedAt,
        });
        const finalIssue = store.updateIssue(issue.id, { updatedAt });
        syncIssueSubscriptions(repo, finalIssue, updatedAt);
        store.subscribeIssue(finalIssue.id, user.username, "participant", updatedAt);
        const mentioned = notifyMentionedUsers({
          repo,
          actor: user,
          subjectType: "issue",
          subject: finalIssue,
          text: commentBody,
          eventId: commentId,
          url: issuePublicPath(repo, finalIssue),
          createdAt: updatedAt,
        });
        notifyIssueSubscribers(repo, finalIssue, {
          actor: user,
          type: "issue.comment",
          title: `${user.username} 评论了 Issue #${finalIssue.number}`,
          body: notificationSnippet(commentBody),
          eventId: commentId,
          createdAt: updatedAt,
          skip: mentioned,
        });
        recordCommunityActivity({
          repo,
          user,
          eventType: "issue.comment",
          action: "评论了 Issue",
          detail: `#${finalIssue.number} ${notificationSnippet(commentBody, finalIssue.title)}`,
          subjectType: "issue",
          subjectId: finalIssue.id,
          subjectNumber: finalIssue.number,
          url: issuePublicPath(repo, finalIssue),
          createdAt: updatedAt,
        });
        store.updateRepository(repo.id, { updatedAt });
        sendJson(res, 201, issueSummary({ ...updatedIssue, updatedAt: finalIssue.updatedAt }, user));
        return;
      }
    }

    const directIssueCreateMatch = pathname.match(/^\/api\/repos\/([^/]+)\/([^/]+)\/issues$/);
    if (directIssueCreateMatch) {
      const [, owner, name] = directIssueCreateMatch;
      const store = getStore();
      const repo = store.getRepository(owner, name);
      if (!repo) {
        sendError(res, 404, "没有找到这个仓库。");
        return;
      }
      if (!canReadRepo(repo, user)) {
        requireForbidden(res, "这个仓库是私有的，请使用仓库拥有者账号登录。");
        return;
      }
      if (req.method === "GET") {
        const result = store.queryIssues(issueListOptions(parsedUrl.searchParams, { repoId: repo.id }));
        result.issues = result.issues.map((issue) => issueSummary(issue, user));
        sendJson(res, 200, result);
        return;
      }
      if (req.method !== "POST") {
        sendError(res, 405, "只支持查看或创建 Issue。");
        return;
      }
      if (!user) {
        requireLogin(res);
        return;
      }

      const body = await readBody(req);
      if (
        !enforceAbuseBudget(req, res, {
          scope: "issue.create",
          limit: ABUSE_LIMITS.issueCreate,
          actor: user.username,
          detail: "Issue 创建接口触发高频限制",
        })
      ) {
        return;
      }
      const title = plainText(body.title, 160);
      if (!title) {
        sendError(res, 400, "Issue 标题不能为空。");
        return;
      }

      const createdAt = now();
      const template = body.templateId ? store.getRepositoryIssueTemplate(repo.id, String(body.templateId)) : null;
      const labels = Object.hasOwn(body, "labels") ? parseIssueLabels(body.labels) : parseIssueLabels(template?.labels || []);
      let assignees = [];
      try {
        assignees = normalizeIssueAssignees(repo, Object.hasOwn(body, "assignees") ? body.assignees : template?.assignees || []);
      } catch (error) {
        sendError(res, 400, error.message);
        return;
      }
      ensureIssueLabels(repo, labels);
      const bodyText = plainText(body.body || template?.body || "等待补充更多上下文。", 4000);
      if (rejectSuspiciousText(res, `${title}\n${bodyText}`, "Issue 内容")) {
        return;
      }
      const rootCommentId = randomId("ic");
      const issue = store.createIssue({
        id: randomId("i"),
        repoId: repo.id,
        number: store.nextIssueNumber(repo.id),
        title,
        status: "open",
        type: String(body.type || template?.type || "讨论").trim(),
        author: user.username,
        labels,
        assignees,
        comments: [
          {
            id: rootCommentId,
            author: user.username,
            body: bodyText,
            createdAt,
          },
        ],
        createdAt,
        updatedAt: createdAt,
      });
      syncIssueSubscriptions(repo, issue, createdAt);
      const mentioned = notifyMentionedUsers({
        repo,
        actor: user,
        subjectType: "issue",
        subject: issue,
        text: textParts(title, bodyText),
        eventId: rootCommentId,
        url: issuePublicPath(repo, issue),
        createdAt,
      });
      notifyIssueSubscribers(repo, issue, {
        actor: user,
        type: "issue.opened",
        title: `${user.username} 创建了 Issue #${issue.number}`,
        body: notificationSnippet(`${issue.title} ${bodyText}`),
        eventId: "opened",
        createdAt,
        skip: mentioned,
      });
      recordCommunityActivity({
        repo,
        user,
        eventType: "issue.opened",
        action: "创建了 Issue",
        detail: `#${issue.number} ${issue.title}`,
        subjectType: "issue",
        subjectId: issue.id,
        subjectNumber: issue.number,
        url: issuePublicPath(repo, issue),
        createdAt,
      });
      store.updateRepository(repo.id, { updatedAt: createdAt });
      sendJson(res, 201, issueSummary(issue, user));
      return;
    }

    if (req.method === "GET" && pathname === "/api/bootstrap") {
      sendJson(res, 200, user ? bootstrapData(user, host) : publicBootstrapData());
      return;
    }

    const commitDetailMatch = pathname.match(/^\/api\/repos\/([^/]+)\/([^/]+)\/commits\/([^/]+)$/);
    if (commitDetailMatch) {
      const [, owner, name, hash] = commitDetailMatch;
      const repo = getStore().getRepository(owner, name);
      if (!repo) {
        sendError(res, 404, "没有找到这个仓库。");
        return;
      }
      if (!canReadRepo(repo, user)) {
        requireForbidden(res, "这个仓库是私有的，请使用仓库拥有者账号登录。");
        return;
      }
      if (req.method === "GET") {
        const repoTakedown = activeTakedown("repository", repo.id);
        if (repoTakedown && !canReviewContent(user)) {
          sendJson(res, 200, {
            hash,
            message: TAKEDOWN_NOTICE,
            author: "",
            date: "",
            files: [],
            takedown: publicTakedown(repoTakedown),
          });
          return;
        }
        sendJson(res, 200, getCommitDetail(repo, hash));
        return;
      }
    }

    const repoApiMatch = pathname.match(/^\/api\/repos\/([^/]+)\/([^/]+)\/(tree|file|readme|commits|pushes)$/);
    if (repoApiMatch) {
      const [, owner, name, action] = repoApiMatch;
      const repo = getStore().getRepository(owner, name);
      if (!repo) {
        sendError(res, 404, "没有找到这个仓库。");
        return;
      }
      if (!canReadRepo(repo, user)) {
        requireForbidden(res, "这个仓库是私有的，请使用仓库拥有者账号登录。");
        return;
      }
      const repoTakedown = activeTakedown("repository", repo.id);
      if (repoTakedown && !canReviewContent(user)) {
        const branch = resolveBranch(repo, parsedUrl.searchParams.get("branch") || "");
        if (req.method === "GET" && action === "tree") {
          sendJson(res, 200, { branch, path: normalizeGitPath(parsedUrl.searchParams.get("path") || ""), items: [], takedown: publicTakedown(repoTakedown) });
          return;
        }
        if (req.method === "GET" && action === "file") {
          sendJson(res, 200, {
            branch,
            path: normalizeGitPath(parsedUrl.searchParams.get("path") || ""),
            content: TAKEDOWN_NOTICE,
            size: 0,
            lastCommit: null,
            takedown: publicTakedown(repoTakedown),
          });
          return;
        }
        if (req.method === "GET" && action === "readme") {
          sendJson(res, 200, { fileName: "README.md", content: TAKEDOWN_NOTICE, branch, takedown: publicTakedown(repoTakedown) });
          return;
        }
        if (req.method === "GET" && action === "commits") {
          sendJson(res, 200, { branch, commits: [], commitActivities: [], takedown: publicTakedown(repoTakedown) });
          return;
        }
        if (req.method === "GET" && action === "pushes") {
          sendJson(res, 200, {
            commitActivities: [],
            refActivities: [],
            branches: [],
            authors: [],
            pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 },
            takedown: publicTakedown(repoTakedown),
          });
          return;
        }
      }

      if (req.method === "GET" && action === "tree") {
        const branch = resolveBranch(repo, parsedUrl.searchParams.get("branch") || "");
        sendJson(res, 200, {
          branch,
          path: normalizeGitPath(parsedUrl.searchParams.get("path") || ""),
          items: getTree(repo, parsedUrl.searchParams.get("path") || "", branch),
        });
        return;
      }

      if (req.method === "GET" && action === "file") {
        const filePath = parsedUrl.searchParams.get("path") || "";
        const branch = resolveBranch(repo, parsedUrl.searchParams.get("branch") || "");
        sendJson(res, 200, getFile(repo, filePath, branch));
        return;
      }

      if (req.method === "GET" && action === "readme") {
        sendJson(res, 200, getReadme(repo, parsedUrl.searchParams.get("branch") || ""));
        return;
      }

      if (req.method === "GET" && action === "commits") {
        const branch = resolveBranch(repo, parsedUrl.searchParams.get("branch") || "");
        sendJson(res, 200, {
          branch,
          commits: getCommits(repo, branch),
          commitActivities: getStore().listCommitActivities({ repoId: repo.id, limit: 20 }),
        });
        return;
      }

      if (req.method === "GET" && action === "pushes") {
        const store = getStore();
        const options = commitActivityListOptions(parsedUrl.searchParams, { repoId: repo.id });
        sendJson(res, 200, {
          ...store.queryCommitActivities(options),
          refActivities: store.listRefActivities({ repoId: repo.id, branch: options.branch, author: options.author, q: options.q, limit: 50 }),
          branches: [...new Set([...repoBranches(repo), ...store.listCommitActivityBranches({ repoId: repo.id }), ...store.listRefActivityBranches({ repoId: repo.id })])],
          authors: [...new Set([...store.listCommitActivityAuthors({ repoId: repo.id }), ...store.listRefActivityActors({ repoId: repo.id })])],
        });
        return;
      }
    }

    sendError(res, 404, "接口不存在。");
  } catch (error) {
    writeLog("error", "api.unhandled_error", {
      method: req.method,
      path: parsedUrl.pathname,
      error: error.message,
      stack: error.stack || "",
    });
    sendError(res, 500, error.message);
  }
}

function serveStatic(req, res, parsedUrl) {
  const requested = decodeURIComponent(parsedUrl.pathname);
  const relativePath = requested === "/" ? "index.html" : requested.replace(/^\/+/, "");
  let filePath = path.normalize(path.join(PUBLIC_DIR, relativePath));

  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(PUBLIC_DIR, "index.html");
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    "Content-Type": MIME[ext] || "application/octet-stream",
  });
  fs.createReadStream(filePath).pipe(res);
}

assertStartupSecurityConfig();
ensureDir(PUBLIC_DIR);
initializeData();

process.on("unhandledRejection", (reason) => {
  const error = reason instanceof Error ? reason : new Error(String(reason || "unknown rejection"));
  writeLog("error", "process.unhandled_rejection", {
    error: error.message,
    stack: error.stack || "",
  });
});

process.on("uncaughtException", (error) => {
  writeLog("error", "process.uncaught_exception", {
    error: error.message,
    stack: error.stack || "",
  });
  process.exit(1);
});

function handleRequest(req, res) {
  const parsedUrl = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const startedAt = Date.now();
  if (ACCESS_LOG_ENABLED) {
    res.on("finish", () => {
      writeLog("info", "http.request", {
        method: req.method,
        path: parsedUrl.pathname,
        status: res.statusCode,
        durationMs: Date.now() - startedAt,
        git: parsedUrl.pathname.startsWith("/git/"),
        api: parsedUrl.pathname.startsWith("/api/"),
      });
    });
  }
  if (parsedUrl.pathname.startsWith("/git/")) {
    handleGitHttp(req, res, parsedUrl);
    return;
  }
  if (parsedUrl.pathname.startsWith("/api/")) {
    handleApi(req, res, parsedUrl);
    return;
  }
  serveStatic(req, res, parsedUrl);
}

function startServer() {
  const server = http.createServer(handleRequest);
  server.listen(PORT, HOST || undefined, () => {
    const hostText = HOST || "localhost";
    console.log(`爪栈本地服务已启动：http://${hostText}:${PORT}`);
    writeLog("info", "server.started", {
      host: hostText,
      port: PORT,
      accessLog: ACCESS_LOG_ENABLED,
      logFile: LOG_FILE,
      errorLogFile: ERROR_LOG_FILE,
    });
  });
  return server;
}

if (require.main === module) {
  startServer();
}

module.exports = {
  handleRequest,
  startServer,
};
