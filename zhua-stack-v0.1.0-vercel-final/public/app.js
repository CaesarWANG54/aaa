const app = document.getElementById("app");
const bootStartedAt = performance.now();
const splashMinDuration = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 120 : 1080;
const legalRouteNames = new Set(["terms", "privacy", "community-rules", "copyright", "report", "legal"]);
const publicRouteNames = new Set(["login", "register", "legal"]);
const PROFILE_AVATAR_MAX_BYTES = 2 * 1024 * 1024;
const PROFILE_AVATAR_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const PROFILE_AVATAR_TYPE_BY_EXTENSION = new Map([
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".png", "image/png"],
  [".webp", "image/webp"],
  [".gif", "image/gif"],
]);

const state = {
  bootstrapped: false,
  loading: false,
  error: "",
  query: "",
  route: parseRoute(location.pathname, location.search),
  auth: {
    user: null,
  },
  csrfToken: "",
  data: {
    meta: {},
    legalMeta: {},
    users: [],
    repositories: [],
    issues: [],
    pullRequests: [],
    activities: [],
    commitActivities: [],
    marketplace: [],
    rankings: { skills: [], agents: [] },
    assetGroups: [],
  },
  loginCaptcha: null,
  registerCaptcha: null,
  smsCaptcha: null,
  registerFlow: {
    step: 1,
    draft: {},
    smsCountdownUntil: 0,
    smsTimer: null,
    notice: null,
  },
  ui: {
    routeLoadingUntil: 0,
    routeLoadingTimer: null,
    meteorAnimationId: null,
    meteorResizeHandler: null,
  },
  marketplace: {
    lists: {},
    details: {},
    loading: {},
    errors: {},
  },
  moderation: {
    data: null,
    loading: false,
    error: "",
  },
  repoCache: {},
  issueLists: {},
  searchLists: {},
  security: {
    data: null,
    loading: false,
    error: "",
  },
  notifications: {
    unreadCount: 0,
    data: null,
    loading: false,
    error: "",
    key: "",
  },
  activityFeed: {
    data: null,
    loading: false,
    error: "",
    key: "",
  },
  repositoryDirectory: {
    data: null,
    loading: false,
    error: "",
    key: "",
  },
  pullDirectory: {
    data: null,
    loading: false,
    error: "",
    key: "",
  },
  projects: {
    data: null,
    loading: false,
    error: "",
    key: "",
  },
  discussions: {
    data: null,
    loading: false,
    error: "",
    key: "",
  },
  discussionDetails: {},
  subscriptionPrefs: {
    data: null,
    loading: false,
    error: "",
    key: "",
  },
  notificationTypePrefs: {
    data: null,
    loading: false,
    error: "",
  },
  collaboratorInvitations: {
    data: null,
    loading: false,
    error: "",
  },
  organizationInvitations: {
    data: null,
    loading: false,
    error: "",
  },
  organizations: {
    list: null,
    listLoading: false,
    listError: "",
    details: {},
    loading: {},
    errors: {},
  },
  profileDrafts: {},
  flash: null,
};

const navGroups = [
  {
    items: [
      { href: "/home", label: "工作台", icon: "home" },
      { href: "/repositories", label: "全部仓库", icon: "repo" },
      { href: "/issues", label: "全部议题", icon: "issue" },
      { href: "/pulls", label: "全部合并请求", icon: "branch" },
    ],
  },
  {
    items: [
      { href: "/projects", label: "项目", icon: "project" },
      { href: "/discussions", label: "讨论", icon: "discussion" },
      { href: "/skills", label: "Skill", icon: "code" },
      { href: "/agents", label: "Agent", icon: "repo" },
      { href: "/groups", label: "小组 / 组织", icon: "users" },
    ],
  },
  {
    items: [
      { href: "/explore", label: "发现", icon: "compass" },
      { href: "/notifications", label: "通知", icon: "bell" },
    ],
  },
  {
    adminOnly: true,
    items: [{ href: "/review", label: "审核中心", icon: "shield" }],
  },
  {
    items: [{ href: "/settings", label: "设置", icon: "settings" }],
  },
];

const mobileNavItems = [
  { href: "/home", label: "工作台", icon: "home" },
  { href: "/explore", label: "发现", icon: "compass" },
  { href: "/issues", label: "议题", icon: "issue" },
  { href: "/new", label: "新建", icon: "plus" },
  { href: "me", label: "我的", icon: "user" },
];

const issueTypeLabels = ["缺陷", "需求", "文档", "讨论", "安全"];
const licenseOptions = ["MIT", "Apache-2.0", "GPL-3.0", "AGPL-3.0", "BSD-3-Clause", "MulanPSL-2.0", "未选择"];
const fallbackModerationMeta = {
  version: "v0.1.0",
  operatingLines: [
    { key: "product", title: "产品运营", text: "发布节奏、内容入口、榜单和新用户引导按版本维护。" },
    { key: "safety", title: "内容审核", text: "用户资料、Skill、Agent、评论、举报和下架进入同一套状态机。" },
    { key: "technical", title: "技术维护", text: "SQLite 迁移、备份、日志、Git hook 和检查脚本一起纳入发布流程。" },
  ],
  statuses: [
    { value: "draft", label: "草稿", description: "作者编辑中。" },
    { value: "pending", label: "待审核", description: "等待复核。" },
    { value: "approved", label: "已通过", description: "公开展示。" },
    { value: "rejected", label: "未通过", description: "作者可见原因。" },
    { value: "hidden", label: "已隐藏", description: "维护者临时隐藏。" },
    { value: "takedown", label: "已下架", description: "投诉或高风险下架。" },
    { value: "archived", label: "已归档", description: "历史记录。" },
  ],
  subjectTypes: [
    { value: "user_profile", label: "用户资料" },
    { value: "marketplace_asset", label: "Skill / Agent" },
    { value: "marketplace_comment", label: "Skill / Agent 评论" },
  ],
  rejectionReasons: [
    { code: "spam", label: "广告或引流", text: "内容疑似广告、引流或批量灌水，请删除无关推广信息后重新提交。" },
    { code: "unsafe_link", label: "危险链接", text: "内容包含不安全链接、可疑脚本或无法确认来源的外链，请替换为可信来源。" },
    { code: "format", label: "格式不合规", text: "内容为空、超长或格式不符合发布要求，请按页面提示修改后重新提交。" },
  ],
  summary: { moderationByStatus: {}, moderationBySubject: {}, reportsByStatus: {}, takedownsByStatus: {} },
  releaseChecks: ["npm run check", "npm run db:check", "npm run db:integrity", "npm run api:smoke", "npm run browser:check"],
};
const legalPageOrder = ["terms", "privacy", "community-rules", "copyright", "report", "legal"];
const legalPages = {
  terms: {
    path: "/terms",
    title: "用户协议",
    versionKey: "termsVersion",
    intro: "使用爪栈即表示你理解并同意这些基础条款。第一版用于本地原型和公开测试，正式上线前应由主体公司和法律顾问复核。",
    sections: [
      ["账号和安全", "你应使用真实、可联系的账号信息，妥善保管密码和登录会话。发现账号异常时，请及时修改密码并撤销可疑会话。"],
      ["代码托管", "你可以创建公开或私有仓库。你需要确保自己有权上传、托管、发布和授权相关代码、文档、Issue、Pull Request 与评论。"],
      ["服务边界", "当前平台是本地原型，不承诺持续可用、数据永不丢失或适用于生产商业场景。上线前应配置备份、日志、HTTPS、审核和安全策略。"],
      ["违规处理", "平台维护者可以对违法、侵权、恶意攻击、垃圾广告、绕过审核或危害服务安全的内容采取隐藏、拒绝、删除、限制账号等措施。"],
    ],
  },
  privacy: {
    path: "/privacy",
    title: "隐私政策",
    versionKey: "privacyVersion",
    intro: "本政策说明爪栈会如何处理账号、内容、登录、安全审计和通知相关数据。",
    sections: [
      ["收集范围", "平台会保存账号资料、登录会话、仓库、Issue、Pull Request、Skill、Agent、评论、通知、审核记录、审计日志和必要的访问日志。"],
      ["使用目的", "这些数据用于账号登录、权限判断、代码托管、内容审核、通知提醒、安全排查、滥用防控和服务维护。"],
      ["安全措施", "密码和 Git 令牌以哈希形式保存。短信、人机验证、评论和用户资料入口会进行限频、审核或安全检查。"],
      ["用户权利", "你可以在账号页面管理资料、安全设置和令牌。涉及删除账号、导出数据或隐私投诉时，请通过法律页中的联系邮箱发起请求。"],
    ],
  },
  "community-rules": {
    path: "/community-rules",
    title: "社区规范",
    versionKey: "communityRulesVersion",
    intro: "爪栈面向中文开发者，鼓励开放、克制、可复现、尊重彼此的技术协作。",
    sections: [
      ["允许的内容", "欢迎发布开源代码、技术文档、可复用 Skill、Agent、Issue 复现、PR 讨论、评审意见和社区协作经验。"],
      ["禁止的内容", "禁止违法违规、侵权盗版、恶意代码、钓鱼诈骗、垃圾广告、刷量引流、人身攻击、泄露隐私、绕过审核和破坏服务稳定的行为。"],
      ["审核规则", "用户资料、Skill、Agent 和对应评论会先进入审核队列，通过后再公开展示。明显图片、广告或灌水内容会被直接拒绝。"],
      ["处理方式", "维护者可根据严重程度采取提醒、拒绝审核、删除内容、限制发布、撤销会话、撤销令牌或保留日志供进一步处理。"],
    ],
  },
  copyright: {
    path: "/copyright",
    title: "版权与开源侵权投诉",
    versionKey: "copyrightVersion",
    intro: "如果你认为站内代码、文档、Skill 或 Agent 侵犯你的版权、商标、开源许可证或其他合法权益，可以提交投诉。",
    sections: [
      ["投诉材料", "请提供权利人身份、被投诉链接、权属证明、侵权说明、联系方式，以及你对材料真实性负责的声明。"],
      ["处理流程", "平台收到完整材料后会记录审计日志，必要时先行下架或隐藏相关内容，并通知上传者补充授权或申诉材料。"],
      ["开源许可证", "上传者应保留原项目版权声明、许可证文本和必要的修改说明，不得误导他人认为未授权内容由自己原创。"],
      ["联系邮箱", "版权与开源侵权投诉请发送至法律页列出的联系邮箱，并在标题中注明“版权投诉”。"],
    ],
  },
  report: {
    path: "/report",
    title: "违法信息举报",
    versionKey: "reportVersion",
    intro: "如果你发现违法违规、诈骗、恶意代码、隐私泄露或其他高风险内容，请尽快举报。",
    sections: [
      ["举报范围", "包括违法信息、恶意软件、钓鱼链接、隐私泄露、广告黑产、绕过审核、攻击服务、侵犯未成年人权益等。"],
      ["需要提供", "请提供页面链接、截图或复现说明、风险类型、发现时间、联系方式。紧急安全风险请在邮件标题中注明“紧急”。"],
      ["处理方式", "维护者会根据证据进行审核、隐藏、删除、限制账号或保留日志。必要时将配合有权机关依法处理。"],
      ["防滥用", "恶意举报、伪造证据或批量骚扰同样违反社区规范，可能导致账号受限。"],
    ],
  },
  legal: {
    path: "/legal",
    title: "公司信息与联系方式",
    versionKey: "termsVersion",
    intro: "这里展示平台主体、备案和联系信息。当前仍为本地原型，占位信息上线前必须替换为真实资料。",
    sections: [
      ["主体信息", "公司名称、ICP备案号、公安备案号和联系邮箱由服务端 /api/bootstrap 的 legalMeta 提供。"],
      ["联系用途", "账号安全、内容审核、版权投诉、违法信息举报、隐私请求和生产部署咨询都可以通过联系邮箱发起。"],
      ["备案展示", "正式上线到中国大陆可访问服务前，应完成所需 ICP 备案、公安备案和经营资质确认。"],
    ],
  },
};

function parseRoute(pathname, search = "") {
  const parts = pathname.split("/").filter(Boolean).map(decodeURIComponent);
  const params = new URLSearchParams(search);

  if (parts.length === 0) return { name: "home", params, parts };
  if (parts[0] === "home") return { name: "home", params, parts };
  if (parts[0] === "explore") return { name: "explore", params, parts };
  if (parts[0] === "repositories") return { name: "repositories", params, parts };
  if (parts[0] === "pulls") return { name: "pulls", params, parts };
  if (parts[0] === "projects") return { name: "projects", params, parts };
  if (parts[0] === "discussions" && parts[1]) return { name: "discussionDetail", discussionId: parts[1], params, parts };
  if (parts[0] === "discussions") return { name: "discussions", params, parts };
  if (parts[0] === "marketplace") return { name: "marketplaceHub", params, parts };
  if (parts[0] === "skills" && parts[1] === "new") return { name: "newAsset", assetType: "skill", params, parts };
  if (parts[0] === "agents" && parts[1] === "new") return { name: "newAsset", assetType: "agent", params, parts };
  if (parts[0] === "skills" && parts[1] && parts[2] === "edit") return { name: "editAsset", assetType: "skill", slug: parts[1], params, parts };
  if (parts[0] === "agents" && parts[1] && parts[2] === "edit") return { name: "editAsset", assetType: "agent", slug: parts[1], params, parts };
  if (parts[0] === "skills" && parts[1]) return { name: "assetDetail", assetType: "skill", slug: parts[1], params, parts };
  if (parts[0] === "agents" && parts[1]) return { name: "assetDetail", assetType: "agent", slug: parts[1], params, parts };
  if (parts[0] === "skills") return { name: "marketplace", assetType: "skill", params, parts };
  if (parts[0] === "agents") return { name: "marketplace", assetType: "agent", params, parts };
  if (parts[0] === "groups") return { name: "assetGroups", params, parts };
  if (parts[0] === "review") return { name: "moderation", params, parts };
  if (parts[0] === "activity") return { name: "activity", params, parts };
  if (parts[0] === "search") return { name: "search", params, parts };
  if (parts[0] === "issues") return { name: "issues", params, parts };
  if (parts[0] === "notifications") return { name: "notifications", params, parts };
  if (parts[0] === "help" && parts[1] === "git-push") return { name: "gitPushGuide", params, parts };
  if (parts[0] === "orgs" && parts[1]) return { name: "organizationDetail", orgSlug: parts[1], params, parts };
  if (parts[0] === "orgs") return { name: "organizations", params, parts };
  if (parts[0] === "new") return { name: "newRepo", params, parts };
  if (parts[0] === "login") return { name: "login", params, parts };
  if (parts[0] === "register") return { name: "register", params, parts };
  if (parts[0] === "legal-consent") return { name: "legalConsent", params, parts };
  if (legalRouteNames.has(parts[0])) return { name: "legal", legalKey: parts[0], params, parts };
  if (parts[0] === "settings" && !parts[1]) return { name: "settings", params, parts };
  if (parts[0] === "settings" && parts[1] === "notifications") return { name: "notificationSettings", params, parts };
  if (parts[0] === "settings" && parts[1] === "security") return { name: "security", params, parts };
  if (parts[0] === "users" && parts[1]) return { name: "user", username: parts[1], params, parts };

  if (parts.length >= 2) {
    const [owner, repo, section, number] = parts;
    if (section === "issues" && number) {
      return { name: "issueDetail", owner, repo, number: Number(number), params, parts };
    }
    if (section === "pulls" && number === "new") return { name: "newPull", owner, repo, params, parts };
    if (section === "pulls" && number && parts[4] === "files") {
      return { name: "pullFiles", owner, repo, number: Number(number), params, parts };
    }
    if (section === "pulls" && number) {
      return { name: "pullDetail", owner, repo, number: Number(number), params, parts };
    }
    if (section === "issues") return { name: "repoIssues", owner, repo, params, parts };
    if (section === "pulls") return { name: "repoPulls", owner, repo, params, parts };
    if (section === "commits" && number) return { name: "commitDetail", owner, repo, hash: number, params, parts };
    if (section === "commits") return { name: "repoCommits", owner, repo, params, parts };
    if (section === "pushes") return { name: "repoPushes", owner, repo, params, parts };
    if (section === "releases") return { name: "repoReleases", owner, repo, params, parts };
    if (section === "insights") return { name: "repoInsights", owner, repo, params, parts };
    if (section === "fork") return { name: "repoFork", owner, repo, params, parts };
    if (section === "settings" && number === "issues") return { name: "repoIssueSettings", owner, repo, params, parts };
    if (section === "settings") return { name: "repoSettings", owner, repo, params, parts };
    return { name: "repo", owner, repo, params, parts };
  }

  return { name: "notFound", params, parts };
}

function navigate(href) {
  const url = new URL(href, location.origin);
  state.flash = null;
  markRouteLoading();
  const targetRoute = parseRoute(url.pathname, url.search);
  let nextPath = url.pathname;
  let nextSearch = url.search;
  if (state.auth.user && url.pathname === "/") {
    nextPath = "/home";
    nextSearch = "";
  } else if (!state.auth.user && !isPublicRoute(targetRoute)) {
    nextPath = "/login";
    nextSearch = `?redirect=${encodeURIComponent(safeRedirectPath(`${url.pathname}${url.search || ""}`))}`;
  } else if (requiresLegalConsent() && !legalConsentAllowedPath(url.pathname)) {
    nextPath = "/legal-consent";
    nextSearch = "";
  }
  history.pushState({}, "", `${nextPath}${nextSearch}`);
  state.route = parseRoute(location.pathname, location.search);
  state.query = state.route.params.get("q") || "";
  render();
}

function markRouteLoading(duration = 220) {
  if (state.ui.routeLoadingTimer) clearTimeout(state.ui.routeLoadingTimer);
  state.ui.routeLoadingUntil = Date.now() + duration;
  state.ui.routeLoadingTimer = setTimeout(() => {
    state.ui.routeLoadingUntil = 0;
    state.ui.routeLoadingTimer = null;
    document.querySelector(".route-progress")?.remove();
  }, duration);
}

function renderRouteProgress() {
  return Date.now() < (state.ui.routeLoadingUntil || 0)
    ? `<div class="route-progress" aria-hidden="true"></div>`
    : "";
}

function legalConsentAllowedPath(pathname) {
  return pathname === "/legal-consent" || legalRouteNames.has(pathname.replace(/^\//, ""));
}

function isPublicRoute(route = state.route) {
  return publicRouteNames.has(route.name);
}

function currentPathWithSearch() {
  return `${location.pathname}${location.search || ""}`;
}

function safeRedirectPath(value) {
  const raw = String(value || "").trim();
  if (!raw || raw.startsWith("/login") || raw.startsWith("/register")) return "/home";
  if (!raw.startsWith("/") || raw.startsWith("//")) return "/home";
  return raw;
}

function loginRedirectHref(target = currentPathWithSearch()) {
  return `/login?redirect=${encodeURIComponent(safeRedirectPath(target))}`;
}

function redirectToLogin(target = currentPathWithSearch(), { replace = true } = {}) {
  const href = loginRedirectHref(target);
  if (`${location.pathname}${location.search || ""}` === href) return;
  if (replace) {
    history.replaceState({}, "", href);
  } else {
    history.pushState({}, "", href);
  }
  state.route = parseRoute(location.pathname, location.search);
  state.query = state.route.params.get("q") || "";
}

function requiresLegalConsent() {
  return Boolean(state.auth.user && state.data.legalConsent && !state.data.legalConsent.hasAcceptedCurrent);
}

function isUnsafeMethod(method) {
  return ["POST", "PUT", "PATCH", "DELETE"].includes(String(method || "GET").toUpperCase());
}

async function refreshCsrfToken() {
  const response = await fetch("/api/csrf", {
    credentials: "same-origin",
    headers: { Accept: "application/json" },
  });
  let payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.csrfToken) {
    throw new Error(payload.error || "无法获取安全校验 token，请刷新页面后重试。");
  }
  state.csrfToken = payload.csrfToken;
  return state.csrfToken;
}

async function ensureCsrfToken() {
  if (state.csrfToken) return state.csrfToken;
  return refreshCsrfToken();
}

function clearAuthenticatedUiState() {
  state.auth.user = null;
  state.profileDrafts = {};
  resetNotifications();
  resetSubscriptionPreferences();
  resetNotificationTypePreferences();
  resetCollaboratorInvitations();
  resetOrganizationInvitations();
  resetOrganizations();
}

function handleUnauthorizedResponse(options = {}) {
  clearAuthenticatedUiState();
  if (options.redirectOnUnauthorized !== false && !isPublicRoute()) {
    redirectToLogin(currentPathWithSearch());
    render();
  }
}

async function api(path, options = {}) {
  const method = String(options.method || "GET").toUpperCase();
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };
  if (isUnsafeMethod(method)) {
    headers["X-CSRF-Token"] = await ensureCsrfToken();
  }

  const requestOptions = {
    ...options,
    method,
    headers,
    credentials: options.credentials || "same-origin",
  };

  let response = await fetch(path, requestOptions);

  let payload = await response.json().catch(() => ({}));
  if (!response.ok && response.status === 403 && isUnsafeMethod(method)) {
    state.csrfToken = "";
    headers["X-CSRF-Token"] = await ensureCsrfToken();
    response = await fetch(path, { ...requestOptions, headers });
    payload = await response.json().catch(() => ({}));
  }
  if (!response.ok) {
    if (response.status === 401) {
      handleUnauthorizedResponse(options);
    }
    const error = new Error(payload.error || "请求失败，请稍后重试。");
    error.status = response.status;
    throw error;
  }
  return payload;
}

async function loadBootstrap({ quiet = false } = {}) {
  if (!quiet) {
    state.loading = true;
    state.error = "";
    renderBoot();
  }

  try {
    const data = await api("/api/bootstrap");
    state.data = data;
    state.auth.user = data.currentUser || null;
    if (state.auth.user) {
      await refreshNotificationCount({ renderAfter: false });
    } else {
      resetNotifications();
      resetSubscriptionPreferences();
      resetNotificationTypePreferences();
      resetCollaboratorInvitations();
      resetOrganizationInvitations();
      resetOrganizations();
    }
    if (requiresLegalConsent() && !legalConsentAllowedPath(location.pathname)) {
      history.replaceState({}, "", "/legal-consent");
      state.route = parseRoute(location.pathname, location.search);
    }
    state.bootstrapped = true;
  } catch (error) {
    state.error = error.message;
  } finally {
    if (!quiet) {
      const remaining = splashMinDuration - (performance.now() - bootStartedAt);
      if (remaining > 0) {
        await new Promise((resolve) => setTimeout(resolve, remaining));
      }
    }
    state.loading = false;
    render();
  }
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function formatDate(value) {
  if (!value) return "刚刚";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("zh-CN", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function icon(name) {
  const icons = {
    home: '<path d="M3 10.5 12 3l9 7.5V21a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-10.5Z"/>',
    compass: '<path d="M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z"/><path d="m16 8-2.4 5.6L8 16l2.4-5.6L16 8Z"/>',
    issue: '<path d="M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z"/><path d="M12 8h.01"/><path d="M12 12v5"/>',
    plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    repo: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z"/>',
    branch: '<path d="M6 3v12"/><path d="M18 9a3 3 0 1 0-3-3"/><path d="M6 15a3 3 0 1 0 3 3"/><path d="M18 9v1a5 5 0 0 1-5 5H9"/>',
    user: '<path d="M20 21a8 8 0 0 0-16 0"/><path d="M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z"/>',
    search: '<path d="m21 21-4.3-4.3"/><path d="M10.8 18a7.2 7.2 0 1 0 0-14.4 7.2 7.2 0 0 0 0 14.4Z"/>',
    bell: '<path d="M10 21h4"/><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z"/>',
    activity: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2"/><path d="M9.5 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    star: '<path d="m12 3 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.8 6.2 21l1.1-6.5-4.7-4.6 6.5-.9L12 3Z"/>',
    fork: '<path d="M6 3v5"/><path d="M18 3v5"/><path d="M6 8a3 3 0 0 0 3 3h3a3 3 0 0 1 3 3v1"/><path d="M18 8a3 3 0 0 1-3 3h-3"/><path d="M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z"/><path d="M18 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/>',
    clock: '<path d="M12 6v6l4 2"/><path d="M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z"/>',
    copy: '<path d="M8 8h12v12H8z"/><path d="M4 16V4h12"/>',
    code: '<path d="m8 9-4 3 4 3"/><path d="m16 9 4 3-4 3"/><path d="m14 4-4 16"/>',
    project: '<path d="M4 5h16"/><path d="M4 12h16"/><path d="M4 19h16"/><path d="M8 5v14"/><path d="M16 5v14"/>',
    discussion: '<path d="M21 12a8 8 0 0 1-8 8H7l-4 3v-6.2A8 8 0 1 1 21 12Z"/><path d="M8 10h8"/><path d="M8 14h5"/>',
    settings: '<path d="M12 15.5A3.5 3.5 0 1 0 12 8a3.5 3.5 0 0 0 0 7.5Z"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 .6l-.08.1a2 2 0 0 1-3.84 0L10 20a1.7 1.7 0 0 0-1-.6 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-.6-1l-.1-.08a2 2 0 0 1 0-3.84L4 10a1.7 1.7 0 0 0 .6-1 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-.6l.08-.1a2 2 0 0 1 3.84 0L14 4a1.7 1.7 0 0 0 1 .6 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9c.14.36.35.7.6 1l.1.08a2 2 0 0 1 0 3.84L20 14a1.7 1.7 0 0 0-.6 1Z"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-5"/>',
  };
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${icons[name] || icons.repo}</svg>`;
}

function currentUser() {
  return state.auth.user || {
    username: "guest",
    displayName: "访客",
    role: "开发者",
    avatar: "/assets/paw-logo.jpg",
  };
}

function usernameMatches(left, right) {
  return String(left || "").trim().toLowerCase() === String(right || "").trim().toLowerCase();
}

function currentUserOwnsProfile(user) {
  return Boolean(state.auth.user && user && usernameMatches(state.auth.user.username, user.username));
}

function profileDraftKey(username) {
  return String(username || "").trim().toLowerCase();
}

function getProfileDraft(username) {
  return state.profileDrafts[profileDraftKey(username)] || null;
}

function saveProfileDraft(username, draft) {
  const key = profileDraftKey(username);
  if (!key || !draft) return;
  state.profileDrafts[key] = {
    ...(state.profileDrafts[key] || {}),
    ...draft,
  };
}

function syncProfileDraftFromForm(form) {
  const username = state.auth.user?.username;
  if (!form || !username) return;
  const formData = new FormData(form);
  saveProfileDraft(username, {
    displayName: String(formData.get("displayName") || "").trim(),
    avatar: String(formData.get("avatar") || "").trim(),
    bio: String(formData.get("bio") || "").trim(),
  });
}

function uniqueIssuesById(items = []) {
  const seen = new Set();
  return items.filter((item) => {
    const key = String(item?.id || item?.number || "").trim();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function textHasImageReference(text) {
  const source = String(text || "");
  return /!\[[^\]]*]\(/.test(source) || /<\s*img\b/i.test(source) || /data:image\//i.test(source) || /\.(png|jpe?g|gif|webp|svg)(\?|#|\s|$)/i.test(source);
}

function setFormMessage(node, text, type = "") {
  if (!node) return;
  node.textContent = text;
  const extraClasses = [...node.classList].filter((name) => !["form-message", "error", "success"].includes(name));
  node.className = ["form-message", ...extraClasses, type].filter(Boolean).join(" ");
}

function profileAvatarField(form) {
  return form?.querySelector("[data-profile-avatar-input]");
}

function clearProfileAvatarObjectUrl(preview) {
  if (!preview?.dataset?.objectUrl) return;
  URL.revokeObjectURL(preview.dataset.objectUrl);
  delete preview.dataset.objectUrl;
}

function syncProfileAvatarPreview(form, previewUrl = "", note = "") {
  if (!form) return;
  const preview = form.querySelector("[data-profile-avatar-preview]");
  const caption = form.querySelector("[data-profile-avatar-caption]");
  const avatarInput = profileAvatarField(form);
  if (!preview || !avatarInput) return;
  clearProfileAvatarObjectUrl(preview);
  const resolvedUrl = previewUrl || String(avatarInput.value || "").trim() || "/assets/paw-logo.jpg";
  if (previewUrl.startsWith("blob:")) preview.dataset.objectUrl = previewUrl;
  preview.src = resolvedUrl;
  const displayName = String(form.querySelector('[name="displayName"]')?.value || state.auth.user?.displayName || "用户头像").trim();
  preview.alt = displayName || "用户头像";
  if (caption) {
    caption.textContent =
      note ||
      (resolvedUrl.startsWith("/uploads/avatars/")
        ? "已上传站内头像，继续保存后会进入审核。"
        : resolvedUrl === "/assets/paw-logo.jpg"
          ? "当前使用默认头像。"
          : "当前预览的是即将提交审核的头像地址。");
  }
}

function validateMarketplaceAssetPayload(payload) {
  if (!payload.title) throw new Error("名称不能为空。");
  if (!payload.summary) throw new Error("简介不能为空。");
  if (textHasImageReference(payload.summary) || textHasImageReference(payload.body) || textHasImageReference(payload.installText) || textHasImageReference(payload.runExample)) {
    throw new Error("当前只支持纯文字提交，图片、附件和图片链接请改成文字说明。");
  }
}

function validateMarketplaceCommentBody(body) {
  if (!body) throw new Error("评论内容不能为空。");
  if (textHasImageReference(body)) {
    throw new Error("评论区只支持纯文字，不支持图片或附件链接。");
  }
}

function profileAvatarMimeType(file) {
  const declaredType = String(file?.type || "").trim().toLowerCase();
  if (PROFILE_AVATAR_TYPES.has(declaredType)) return declaredType;
  const fileName = String(file?.name || "").trim().toLowerCase();
  const matchedExtension = [...PROFILE_AVATAR_TYPE_BY_EXTENSION.keys()].find((extension) => fileName.endsWith(extension));
  return matchedExtension ? PROFILE_AVATAR_TYPE_BY_EXTENSION.get(matchedExtension) || "" : "";
}

function isProfileAvatarUploading(form) {
  return form?.dataset?.avatarUploading === "true";
}

function setProfileAvatarUploading(form, uploading) {
  if (!form) return;
  form.dataset.avatarUploading = uploading ? "true" : "false";
  const dropzone = form.querySelector("[data-avatar-dropzone]");
  const input = form.querySelector("[data-avatar-upload-input]");
  if (dropzone) {
    dropzone.classList.toggle("is-disabled", uploading);
    dropzone.setAttribute("aria-disabled", uploading ? "true" : "false");
    dropzone.setAttribute("aria-busy", uploading ? "true" : "false");
  }
  if (input) input.disabled = uploading;
}

function validateProfileAvatarFile(file) {
  if (!file) throw new Error("请选择要上传的头像图片。");
  if (!profileAvatarMimeType(file)) {
    throw new Error("头像只支持 JPG、PNG、WebP 或 GIF。");
  }
  if (file.size > PROFILE_AVATAR_MAX_BYTES) {
    throw new Error("头像图片不能超过 2 MB。");
  }
}

async function uploadBinary(path, file, { onProgress, redirectOnUnauthorized = true } = {}) {
  let retried = false;
  while (true) {
    const token = await ensureCsrfToken();
    try {
      return await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", path);
        xhr.responseType = "json";
        xhr.withCredentials = true;
        xhr.setRequestHeader("Content-Type", profileAvatarMimeType(file) || "application/octet-stream");
        xhr.setRequestHeader("X-CSRF-Token", token);
        xhr.setRequestHeader("X-Zhua-Filename", encodeURIComponent(file.name || "avatar"));
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable && typeof onProgress === "function") {
            onProgress(Math.round((event.loaded / event.total) * 100));
          }
        };
        xhr.onload = () => {
          const payload = xhr.response || JSON.parse(xhr.responseText || "{}");
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(payload);
            return;
          }
          const error = new Error(payload.error || "上传失败，请稍后重试。");
          error.status = xhr.status;
          reject(error);
        };
        xhr.onerror = () => reject(new Error("上传失败，请检查网络后重试。"));
        xhr.send(file);
      });
    } catch (error) {
      if (error.status === 403 && !retried) {
        retried = true;
        state.csrfToken = "";
        continue;
      }
      if (error.status === 401) {
        handleUnauthorizedResponse({ redirectOnUnauthorized });
      }
      throw error;
    }
  }
}

function isGlobalSearchLoading() {
  if (state.route.name !== "search") return false;
  const filters = getSearchFilters();
  const key = searchListPath(filters);
  return Boolean(state.searchLists[key]?.loading);
}

function isActiveNav(href) {
  if (href === "/home") return state.route.name === "home";
  if (href === "/explore") return state.route.name === "explore";
  if (href === "/repositories") return state.route.name === "repositories";
  if (href === "/issues") return state.route.name === "issues";
  if (href === "/pulls") return state.route.name === "pulls";
  if (href === "/projects") return state.route.name === "projects";
  if (href === "/discussions") return state.route.name === "discussions";
  if (href === "/skills") {
    return ["marketplace", "newAsset", "editAsset", "assetDetail"].includes(state.route.name) && state.route.assetType === "skill";
  }
  if (href === "/agents") {
    return ["marketplace", "newAsset", "editAsset", "assetDetail"].includes(state.route.name) && state.route.assetType === "agent";
  }
  if (href === "/marketplace") {
    return ["marketplaceHub", "marketplace", "newAsset", "assetDetail"].includes(state.route.name);
  }
  if (href === "/groups") {
    return ["assetGroups", "organizations", "organizationDetail"].includes(state.route.name);
  }
  if (href === "/notifications") return state.route.name === "notifications";
  if (href === "/settings") return ["settings", "security", "notificationSettings"].includes(state.route.name);
  if (href === "/review") return state.route.name === "moderation";
  return location.pathname === href || location.pathname.startsWith(`${href}/`);
}

function activeNavAttrs(href) {
  return isActiveNav(href) ? `class="active" aria-current="page"` : `class=""`;
}

function topRepositories(limit = 5) {
  return [...state.data.repositories].sort((a, b) => b.stars - a.stars).slice(0, limit);
}

function recentIssues(limit = 5) {
  return [...state.data.issues]
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
    .slice(0, limit);
}

function issueRepo(issue) {
  return state.data.repositories.find((repo) => repo.id === issue.repoId);
}

function repoById(repoId) {
  return state.data.repositories.find((repo) => repo.id === repoId);
}

function repoUrl(repo) {
  return `/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.name)}`;
}

function userUrl(username) {
  return `/users/${encodeURIComponent(username)}`;
}

function findUser(username) {
  return state.data.users.find((user) => user.username.toLowerCase() === String(username || "").toLowerCase());
}

function renderBoot() {
  app.innerHTML = `
    <div class="boot-screen">
      <div class="boot-logo-wrap" aria-hidden="true">
        <span class="boot-ring"></span>
        <img src="/assets/paw-logo.jpg" alt="" />
      </div>
      <p>${state.error ? escapeHtml(state.error) : "正在打开爪栈..."}</p>
    </div>
  `;
}

function render() {
  if (!state.bootstrapped) {
    renderBoot();
    return;
  }

  if (state.auth.user && location.pathname === "/") {
    history.replaceState({}, "", "/home");
    state.route = parseRoute(location.pathname, location.search);
    state.query = state.route.params.get("q") || "";
  }

  if (!state.auth.user && !isPublicRoute()) {
    redirectToLogin(currentPathWithSearch());
  }

  if (!state.auth.user && isPublicRoute()) {
    const authRouteClass = `auth-route-${state.route.name}`;
    app.innerHTML = `
      <div class="app-shell auth-only-shell ${authRouteClass}">
        ${renderLoginMeteorLayer()}
        <main class="page-main auth-page-main" id="page-main">
          ${renderRoute()}
          ${renderLegalFooter()}
        </main>
      </div>
    `;
    setupLoginMeteorCanvas();
    return;
  }
  stopLoginMeteorCanvas();

  app.innerHTML = `
    <div class="app-shell route-${escapeHtml(state.route.name)}">
      ${renderTopbar()}
      ${renderRouteProgress()}
      <div class="shell-body">
        ${renderSidebar()}
        <main class="page-main" id="page-main">
          ${renderRoute()}
          ${renderLegalFooter()}
        </main>
      </div>
      ${renderMobileNav()}
    </div>
  `;
}

function renderLoginMeteorLayer() {
  if (state.route.name !== "login") return "";
  return `
    <div class="login-meteor-layer" aria-hidden="true">
      <canvas class="login-meteor-canvas"></canvas>
    </div>
  `;
}

function stopLoginMeteorCanvas() {
  if (state.ui.meteorAnimationId) {
    cancelAnimationFrame(state.ui.meteorAnimationId);
    state.ui.meteorAnimationId = null;
  }
  if (state.ui.meteorResizeHandler) {
    window.removeEventListener("resize", state.ui.meteorResizeHandler);
    state.ui.meteorResizeHandler = null;
  }
}

function setupLoginMeteorCanvas() {
  stopLoginMeteorCanvas();
  const canvas = document.querySelector(".login-meteor-canvas");
  if (!canvas || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  let width = 0;
  let height = 0;
  let meteors = [];

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = canvas.clientWidth || window.innerWidth;
    height = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = width < 560 ? 3 : 7;
    meteors = Array.from({ length: count }, (_, index) => ({
      x: width * (0.48 + ((index * 0.17) % 0.52)),
      y: height * (0.06 + ((index * 0.11) % 0.46)),
      length: width < 560 ? 96 + index * 12 : 120 + index * 17,
      duration: 5200 + index * 760,
      delay: index * 1320,
      travelX: width < 560 ? 300 : 560,
      travelY: width < 560 ? 260 : 430,
      alpha: width < 560 ? 0.52 : 0.68,
    }));
  };

  const drawMeteor = (meteor, progress) => {
    const fadeIn = Math.min(progress / 0.12, 1);
    const fadeOut = Math.min((1 - progress) / 0.24, 1);
    const opacity = Math.max(0, Math.min(fadeIn, fadeOut)) * meteor.alpha;
    if (opacity <= 0.02) return;

    const x = meteor.x - meteor.travelX * progress;
    const y = meteor.y + meteor.travelY * progress;
    const tailX = meteor.length * 0.9;
    const tailY = -meteor.length * 0.47;
    const gradient = ctx.createLinearGradient(x, y, x + tailX, y + tailY);
    gradient.addColorStop(0, "rgba(255,255,255,0)");
    gradient.addColorStop(0.42, `rgba(255,255,255,${opacity})`);
    gradient.addColorStop(0.64, `rgba(112,231,255,${opacity * 0.86})`);
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    ctx.strokeStyle = gradient;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + tailX, y + tailY);
    ctx.stroke();
  };

  const frame = (timestamp) => {
    ctx.clearRect(0, 0, width, height);
    for (const meteor of meteors) {
      const progress = ((timestamp + meteor.delay) % meteor.duration) / meteor.duration;
      drawMeteor(meteor, progress);
    }
    state.ui.meteorAnimationId = requestAnimationFrame(frame);
  };

  resize();
  state.ui.meteorResizeHandler = resize;
  window.addEventListener("resize", resize, { passive: true });
  state.ui.meteorAnimationId = requestAnimationFrame(frame);
}

function renderTopbar() {
  const user = currentUser();
  const loggedIn = Boolean(state.auth.user);
  const searchValue = state.route.params.get("q") || state.query;
  const unreadCount = state.notifications.unreadCount || 0;
  const searchLoading = isGlobalSearchLoading();
  return `
    <header class="topbar">
      <a class="brand" href="${loggedIn ? "/home" : "/login"}" data-link>
        <img src="/assets/paw-logo.jpg" alt="爪栈" />
        <span>爪栈</span>
      </a>
      <form class="global-search ${searchLoading ? "is-searching" : ""}" data-global-search role="search">
        ${icon("search")}
        <input name="q" value="${escapeHtml(searchValue)}" placeholder="搜索仓库、代码、Issue、PR" autocomplete="off" aria-keyshortcuts="/ Control+K Meta+K" />
        <button class="search-clear" type="button" data-clear-search aria-label="清空搜索" ${searchValue ? "" : "hidden"}>×</button>
        <span class="search-spinner" aria-label="搜索中"></span>
      </form>
      <nav class="top-actions" aria-label="全站操作">
        <a class="desktop-top-action" href="/explore" data-link>发现</a>
        <a class="desktop-top-action" href="/issues" data-link>议题</a>
        <details class="top-menu new-menu desktop-top-action">
          <summary class="soft-button menu-trigger">${icon("plus")}<span>新建</span></summary>
          <div class="menu-panel" role="menu" aria-label="新建">
            <a href="/new" data-link role="menuitem">${icon("repo")}<span>新建仓库</span></a>
            <a href="/skills/new" data-link role="menuitem">${icon("code")}<span>提交 Skill</span></a>
            <a href="/agents/new" data-link role="menuitem">${icon("repo")}<span>提交 Agent</span></a>
          </div>
        </details>
        ${
          loggedIn
            ? `
              <a class="icon-button notification-button ${state.route.name === "notifications" ? "active" : ""} ${unreadCount ? "has-unread" : ""}" href="/notifications" data-link aria-label="${unreadCount ? `${unreadCount} 条未读通知` : "通知"}">
                ${icon("bell")}
                ${unreadCount ? `<span class="notification-badge">${unreadCount > 99 ? "99+" : unreadCount}</span>` : ""}
              </a>
              <details class="top-menu account-menu">
                <summary class="avatar-menu-trigger" aria-label="账户菜单">
                  <img src="${escapeHtml(user.avatar)}" alt="${escapeHtml(user.displayName)}" />
                </summary>
                <div class="menu-panel account-menu-panel" role="menu" aria-label="账户">
                  <strong>${escapeHtml(user.displayName)}</strong>
                  <a href="${userUrl(user.username)}" data-link role="menuitem">${icon("user")}<span>个人主页</span></a>
                  <a href="/settings" data-link role="menuitem">${icon("settings")}<span>设置</span></a>
                  <a href="/settings/security" data-link role="menuitem">${icon("branch")}<span>安全</span></a>
                  ${String(user.role || "").includes("维护") || String(user.role || "").toLowerCase().includes("admin") ? `<a href="/review" data-link role="menuitem">${icon("shield")}<span>审核后台</span></a>` : ""}
                  <button type="button" data-logout role="menuitem">${icon("activity")}<span>退出</span></button>
                </div>
              </details>
            `
            : `<a class="soft-button" href="/login" data-link>登录</a>`
        }
      </nav>
    </header>
  `;
}

function renderSidebar() {
  const user = state.auth.user;
  const groups = navGroups
    .filter((group) => !group.adminOnly || canUseModerationDashboard(user))
    .map((group) => {
      const links = group.items
        .map((item) => {
          const active = isActiveNav(item.href);
          return `
            <a href="${item.href}" class="${active ? "active" : ""}" ${active ? `aria-current="page"` : ""} data-link>
              ${icon(item.icon)}
              <span>${item.label}</span>
            </a>
          `;
        })
        .join("");
      return `<div class="side-nav-group">${links}</div>`;
    })
    .join("");

  return `
    <aside class="sidebar">
      <nav class="side-nav" aria-label="主导航">${groups}</nav>
    </aside>
  `;
}

function renderMobileNav() {
  const user = currentUser();
  return `
    <nav class="mobile-tabbar" aria-label="移动端主导航">
      ${mobileNavItems
        .map((item) => {
          const href = item.href === "me" ? userUrl(user.username) : item.href;
          const active = isActiveNav(href);
          return `
            <a href="${href}" class="${active ? "active" : ""}" ${active ? `aria-current="page"` : ""} data-link>
              ${icon(item.icon)}
              <span>${escapeHtml(item.label)}</span>
            </a>
          `;
        })
        .join("")}
    </nav>
  `;
}

function renderRoute() {
  if (requiresLegalConsent() && !legalConsentAllowedPath(location.pathname)) {
    return renderLegalConsentPage();
  }
  switch (state.route.name) {
    case "home":
      return renderHomePage();
    case "explore":
      return renderExplorePage();
    case "repositories":
      return renderAllRepositoriesPage();
    case "pulls":
      return renderAllPullRequestsPage();
    case "projects":
      return renderProjectsPage();
    case "discussions":
      return renderDiscussionsPage();
    case "discussionDetail":
      return renderDiscussionDetailPage(state.route.discussionId);
    case "marketplaceHub":
      return renderMarketplaceHubPage();
    case "marketplace":
      return renderMarketplacePage(state.route.assetType);
    case "newAsset":
      return renderNewAssetPage(state.route.assetType);
    case "editAsset":
      return renderEditAssetPage(state.route.assetType, state.route.slug);
    case "assetDetail":
      return renderAssetDetailPage(state.route.assetType, state.route.slug);
    case "assetGroups":
      return renderAssetGroupsPage();
    case "moderation":
      return renderModerationDashboardPage();
    case "activity":
      return renderActivityPage();
    case "search":
      return renderSearchPage();
    case "issues":
      return renderAllIssuesPage();
    case "newRepo":
      return renderNewRepoPage();
    case "login":
      return renderLoginPage();
    case "register":
      return renderRegisterPage();
    case "legal":
      return renderLegalPage(state.route.legalKey);
    case "legalConsent":
      return renderLegalConsentPage();
    case "settings":
      return renderSettingsPage();
    case "security":
      return renderSecurityPage();
    case "notificationSettings":
      return renderNotificationSettingsPage();
    case "notifications":
      return renderNotificationsPage();
    case "gitPushGuide":
      return renderGitPushGuidePage();
    case "organizations":
      return renderOrganizationsPage();
    case "organizationDetail":
      return renderOrganizationDetailPage();
    case "repo":
      return renderRepoCodePage();
    case "repoIssues":
      return renderRepoIssuesPage();
    case "repoPulls":
      return renderRepoPullsPage();
    case "newPull":
      return renderNewPullPage();
    case "pullDetail":
      return renderPullDetailPage();
    case "pullFiles":
      return renderPullFilesPage();
    case "repoCommits":
      return renderRepoCommitsPage();
    case "commitDetail":
      return renderCommitDetailPage();
    case "repoPushes":
      return renderRepoPushesPage();
    case "repoReleases":
      return renderRepoReleasesPage();
    case "repoInsights":
      return renderRepoInsightsPage();
    case "repoFork":
      return renderRepoForkPage();
    case "issueDetail":
      return renderIssueDetailPage();
    case "repoSettings":
      return renderRepoSettingsPage();
    case "repoIssueSettings":
      return renderRepoIssueSettingsPage();
    case "user":
      return renderUserPage();
    default:
      return renderNotFound();
  }
}

function renderHomePage() {
  const user = currentUser();
  const repos = state.data.repositories.slice(0, 6);
  const openIssues = state.data.issues.filter((issue) => issue.status === "open");
  const rankings = state.data.rankings || { skills: [], agents: [] };
  const metrics = [
    {
      value: state.data.repositories.length,
      label: "仓库",
      hint: "代码托管空间",
      icon: "repo",
    },
    {
      value: openIssues.length,
      label: "开放议题",
      hint: "待推进的问题与讨论",
      icon: "issue",
    },
    {
      value: state.data.marketplace?.length || 0,
      label: "已审核 Skill / Agent",
      hint: "可复用能力资产",
      icon: "code",
    },
    {
      value: state.data.assetGroups?.length || 0,
      label: "小组",
      hint: "团队协作单元",
      icon: "users",
    },
  ];

  return `
    <section class="dashboard-head">
      <div class="home-intro">
        <p class="eyebrow">爪栈工作台</p>
        <h1>${escapeHtml(user.displayName)}</h1>
        <p class="dashboard-subtitle">你的代码协作工作台</p>
      </div>
      <div class="dashboard-actions">
        <a class="primary-button" href="/new" data-link>${icon("plus")}新建仓库</a>
        <a class="soft-button" href="/skills/new" data-link>${icon("code")}提交 Skill</a>
        <a class="soft-button" href="/issues" data-link>${icon("issue")}查看议题</a>
      </div>
    </section>

    ${renderOnboardingCard(user)}

    <section class="home-metrics">
      ${metrics
        .map(
          (metric) => `
            <div class="metric-card">
              <span class="metric-icon">${icon(metric.icon)}</span>
              <span class="metric-copy">
                <strong>${metric.value}</strong>
                <span>${escapeHtml(metric.label)}</span>
                <small>${escapeHtml(metric.hint)}</small>
              </span>
            </div>
          `
        )
        .join("")}
    </section>

    <section class="content-grid dashboard-grid">
      <div class="panel dashboard-main">
        <div class="panel-head">
          <div>
            <p class="eyebrow">代码托管</p>
            <h2>仓库</h2>
          </div>
          <a href="/repositories" data-link>查看全部</a>
        </div>
        <div class="repo-list compact-list">
          ${
            repos.length
              ? repos.map(renderRepoCard).join("")
              : renderEmptyState(
                  "开始你的第一个仓库",
                  "把代码、议题和协作记录放到一个地方。",
                  `<a class="primary-button" href="/new" data-link>${icon("plus")}创建第一个仓库</a>`
                )
          }
        </div>
      </div>

      <aside class="dashboard-side">
        ${renderRankingPanel("Skill 审核通过榜", rankings.skills || [])}
        ${renderRankingPanel("Agent 审核通过榜", rankings.agents || [])}
      </aside>
    </section>

    <section class="panel wide-panel">
        <div class="panel-head">
          <div>
            <p class="eyebrow">推送活动</p>
            <h2>最近提交</h2>
          </div>
        </div>
        ${renderCommitActivityList(state.data.commitActivities || [])}
    </section>
  `;
}

function localFlag(key) {
  try {
    return localStorage.getItem(key) === "1";
  } catch (error) {
    return false;
  }
}

function setLocalFlag(key, value = true) {
  try {
    if (value) localStorage.setItem(key, "1");
    else localStorage.removeItem(key);
  } catch (error) {
    // Local storage is optional; the task card still works without persistence.
  }
}

function onboardingKey(user = currentUser()) {
  return `zhua:onboarding-dismissed:${user.username}`;
}

function dismissOnboarding() {
  setLocalFlag(onboardingKey(), true);
}

function assetBelongsToUser(asset, user) {
  const username = String(user?.username || "").toLowerCase();
  return [asset.author, asset.owner, asset.createdBy, asset.username, asset.submitter]
    .filter(Boolean)
    .some((value) => String(value).toLowerCase() === username);
}

function hasCompletedProfile(user) {
  const bio = String(user?.bio || "").trim();
  return Boolean(bio && bio !== "刚加入爪栈。");
}

function onboardingTasks(user) {
  const username = String(user.username || "").toLowerCase();
  const ownRepos = state.data.repositories.filter((repo) => String(repo.owner || "").toLowerCase() === username);
  const marketplace = state.data.marketplace || [];
  const hasSkill = marketplace.some((asset) => asset.type === "skill" && assetBelongsToUser(asset, user));
  return [
    {
      key: "repo",
      title: "创建仓库",
      description: "建立第一个代码托管空间。",
      done: ownRepos.length > 0,
      href: "/new",
      cta: "创建仓库",
      icon: "repo",
    },
    {
      key: "skill",
      title: "提交第一个 Skill",
      description: "把可复用能力沉淀到市场。",
      done: hasSkill,
      href: "/skills/new",
      cta: "提交 Skill",
      icon: "code",
    },
    {
      key: "profile",
      title: "完善个人资料",
      description: "让协作者更快识别你。",
      done: hasCompletedProfile(user),
      href: userUrl(user.username),
      cta: "去主页",
      icon: "user",
    },
  ];
}

function renderOnboardingCard(user) {
  if (localFlag(onboardingKey(user))) return "";
  const tasks = onboardingTasks(user);
  if (tasks.every((task) => task.done)) return "";
  const doneCount = tasks.filter((task) => task.done).length;
  const completionPercent = Math.round((doneCount / tasks.length) * 100);
  return `
    <section class="onboarding-card" aria-label="开始使用">
      <div class="onboarding-head">
        <div>
          <p class="eyebrow">开始使用</p>
          <h2>${doneCount ? `已完成 ${doneCount} / ${tasks.length}` : "先做这几件事"}</h2>
        </div>
        <button class="plain-action" type="button" data-dismiss-onboarding>折叠</button>
      </div>
      <div class="onboarding-progress" role="progressbar" aria-label="开始使用完成度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${completionPercent}">
        <span style="width: ${completionPercent}%"></span>
      </div>
      <div class="onboarding-tasks">
        ${tasks
          .map(
            (task) => `
              <article class="onboarding-task ${task.done ? "done" : ""}">
                <span class="onboarding-task-icon">${icon(task.done ? "check" : task.icon)}</span>
                <div class="onboarding-task-copy">
                  <strong>${escapeHtml(task.title)}</strong>
                  <small>${escapeHtml(task.description)}</small>
                </div>
                <a class="${task.done ? "soft-button disabled" : "soft-button"}" href="${task.done ? "#" : task.href}" ${task.done ? 'aria-disabled="true" tabindex="-1"' : "data-link"}>${task.done ? "已完成" : escapeHtml(task.cta)}</a>
              </article>
            `
          )
          .join("")}
      </div>
    </section>
  `;
}

function renderRankingPanel(title, items = []) {
  const isSkill = title.includes("Skill");
  const submitHref = isSkill ? "/skills/new" : "/agents/new";
  const submitLabel = isSkill ? "提交 Skill" : "提交 Agent";
  const submitIcon = isSkill ? "code" : "repo";
  return `
    <section class="panel ranking-panel">
      <div class="panel-head">
        <div>
          <p class="eyebrow">排行榜</p>
          <h2>${escapeHtml(title)}</h2>
        </div>
      </div>
      <div class="ranking-list">
        ${
          items.length
            ? items
                .map(
                  (item, index) => `
                    <a href="${userUrl(item.username)}" data-link class="ranking-row">
                      <strong>${index + 1}</strong>
                      <span>${escapeHtml(item.username)}</span>
                      <em>${item.approvedCount} 个</em>
                    </a>
                  `
                )
                .join("")
            : renderEmptyState(
                isSkill ? "等待第一份 Skill" : "等待第一份 Agent",
                "通过审核后会出现在这里。",
                `<a class="soft-button" href="${submitHref}" data-link>${icon(submitIcon)}${submitLabel}</a>`
              )
        }
      </div>
    </section>
  `;
}

function activityFilters() {
  const params = state.route.params;
  return {
    q: (params.get("q") || "").trim(),
    type: (params.get("type") || "").trim(),
    actor: (params.get("actor") || "").trim(),
    repoId: (params.get("repoId") || "").trim(),
    page: Number(params.get("page") || "1") || 1,
    pageSize: Number(params.get("pageSize") || "20") || 20,
  };
}

function activityKey(filters) {
  return JSON.stringify(filters);
}

function activityPath(filters = {}) {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.type) params.set("type", filters.type);
  if (filters.actor) params.set("actor", filters.actor);
  if (filters.repoId) params.set("repoId", filters.repoId);
  if (filters.page && filters.page > 1) params.set("page", String(filters.page));
  if (filters.pageSize && filters.pageSize !== 20) params.set("pageSize", String(filters.pageSize));
  return `/activity${params.toString() ? `?${params}` : ""}`;
}

function activityApiPath(filters = {}) {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.type) params.set("type", filters.type);
  if (filters.actor) params.set("actor", filters.actor);
  if (filters.repoId) params.set("repoId", filters.repoId);
  if (filters.page && filters.page > 1) params.set("page", String(filters.page));
  if (filters.pageSize && filters.pageSize !== 20) params.set("pageSize", String(filters.pageSize));
  return `/api/activity-feed${params.toString() ? `?${params}` : ""}`;
}

function activityTypeLabel(type) {
  return (
    {
      "repository.created": "仓库创建",
      "repository.settings_updated": "仓库设置",
      "collaborator.invited": "协作邀请",
      "collaborator.upserted": "协作者",
      "collaborator.removed": "协作者",
      "git.create": "分支创建",
      "git.update": "Git 推送",
      "git.force": "强制推送",
      "git.delete": "分支删除",
      "issue.opened": "Issue 创建",
      "issue.comment": "Issue 评论",
      "issue.closed": "Issue 关闭",
      "issue.open": "Issue 重开",
      "pull.opened": "PR 创建",
      "pull.comment": "PR 评论",
      "pull.line_comment": "行评论",
      "pull.review": "PR 审阅",
      "pull.merged": "PR 合并",
    }[type] || type || "动态"
  );
}

function activityTypeOptions() {
  return [
    ["", "全部动态"],
    ["git.update", "Git 推送"],
    ["git.create", "分支创建"],
    ["git.force", "强制推送"],
    ["git.delete", "分支删除"],
    ["issue.opened", "Issue 创建"],
    ["issue.comment", "Issue 评论"],
    ["issue.closed", "Issue 关闭"],
    ["issue.open", "Issue 重开"],
    ["pull.opened", "PR 创建"],
    ["pull.comment", "PR 评论"],
    ["pull.review", "PR 审阅"],
    ["pull.merged", "PR 合并"],
    ["repository.created", "仓库创建"],
    ["repository.settings_updated", "仓库设置"],
    ["collaborator.upserted", "协作者"],
  ];
}

function renderActivityPage() {
  const filters = activityFilters();
  ensureActivityFeed(filters);
  const payload = state.activityFeed.data || {};
  const activities = payload.activities || [];
  const pagination = payload.pagination || { page: filters.page, pageSize: filters.pageSize, total: 0, totalPages: 1 };

  return `
    <section class="page-head plain-head">
      <div>
        <p class="eyebrow">社区动态</p>
        <h1>最近发生的协作记录</h1>
        <p>这里汇总你有权限查看的仓库动态，包括 Git 推送、Issue、合并请求、设置和协作者变化。</p>
      </div>
    </section>

    <section class="explore-layout">
      ${renderActivityFilterPanel(filters)}
      <div class="panel explore-results">
        <div class="panel-head">
          <div>
            <p class="eyebrow">${filters.type ? activityTypeLabel(filters.type) : "全部类型"}</p>
            <h2>${pagination.total || 0} 条动态</h2>
          </div>
          <a href="/activity" data-link>清空筛选</a>
        </div>
        ${state.activityFeed.loading && !state.activityFeed.data ? renderLoadingBlock("正在读取动态...") : ""}
        ${state.activityFeed.error ? renderEmptyState("动态读取失败", state.activityFeed.error) : ""}
        ${state.activityFeed.data ? renderActivityList(activities) : ""}
        ${state.activityFeed.data ? renderActivityPagination(filters, pagination) : ""}
      </div>
    </section>
  `;
}

function renderActivityFilterPanel(filters) {
  const repoOptions = (state.data.repositories || [])
    .filter((repo) => repo.canRead)
    .map((repo) => {
      const label = `${repo.owner}/${repo.name}`;
      return `<option value="${escapeHtml(repo.id)}" ${filters.repoId === repo.id ? "selected" : ""}>${escapeHtml(label)}</option>`;
    })
    .join("");
  return `
    <aside class="filter-panel activity-filter-panel">
      <form class="stacked-form" data-activity-filter>
        <label>
          <span>关键词</span>
          <input name="q" value="${escapeHtml(filters.q)}" placeholder="动作、仓库、说明" />
        </label>
        <label>
          <span>类型</span>
          <select name="type">
            ${activityTypeOptions()
              .map(([value, label]) => `<option value="${escapeHtml(value)}" ${filters.type === value ? "selected" : ""}>${escapeHtml(label)}</option>`)
              .join("")}
          </select>
        </label>
        <label>
          <span>仓库</span>
          <select name="repoId">
            <option value="">全部可见仓库</option>
            ${repoOptions}
          </select>
        </label>
        <label>
          <span>操作者</span>
          <input name="actor" value="${escapeHtml(filters.actor)}" placeholder="用户名" />
        </label>
        <button class="primary-button" type="submit">${icon("search")}筛选动态</button>
      </form>
    </aside>
  `;
}

function renderActivityList(activities, options = {}) {
  const items = activities || [];
  return `
    <div class="activity-list ${options.compact ? "compact" : ""}">
      ${
        items.length
          ? items.map(renderActivityItem).join("")
          : renderEmptyState("还没有动态", "创建仓库、推送代码、评论 Issue 或合并 PR 后，这里会有记录。")
      }
    </div>
  `;
}

function renderActivityItem(activity) {
  const repo = activity.repo || repoById(activity.repoId);
  const repoLabel = repo ? `${repo.owner}/${repo.name}` : activity.target || "仓库";
  const repoHref = repo ? repoUrl(repo) : "";
  const href = activity.url || repoHref;
  const type = activityTypeLabel(activity.eventType);
  const safeTypeClass = String(activity.eventType || "general").replace(/[^a-z0-9_-]/gi, "-");
  return `
    <article class="activity-item ${escapeHtml(safeTypeClass)}">
      <div class="activity-main">
        <span class="activity-type">${escapeHtml(type)}</span>
        <strong>${escapeHtml(activity.actor || "系统")}</strong>
        <span>${escapeHtml(activity.action || "更新了项目")}</span>
        ${href ? `<a href="${escapeHtml(href)}" data-link>${escapeHtml(repoLabel)}</a>` : `<span>${escapeHtml(repoLabel)}</span>`}
      </div>
      ${activity.detail ? `<p>${escapeHtml(activity.detail)}</p>` : ""}
      <time>${formatDate(activity.createdAt)}</time>
    </article>
  `;
}

function renderActivityPagination(filters, pagination) {
  if (!pagination || pagination.totalPages <= 1) return "";
  const current = pagination.page || 1;
  const totalPages = pagination.totalPages || 1;
  const linkFor = (page) => activityPath({ ...filters, page });
  return `
    <nav class="pagination-bar" aria-label="动态分页">
      <a class="${current <= 1 ? "disabled" : ""}" href="${current <= 1 ? "#" : linkFor(current - 1)}" data-link>上一页</a>
      <span>${current} / ${totalPages}</span>
      <a class="${current >= totalPages ? "disabled" : ""}" href="${current >= totalPages ? "#" : linkFor(current + 1)}" data-link>下一页</a>
    </nav>
  `;
}

function repositoryDirectoryFilters() {
  return {
    q: (state.route.params.get("q") || "").trim(),
    language: state.route.params.get("language") || "",
    visibility: state.route.params.get("visibility") || "all",
    sort: state.route.params.get("sort") || "updated",
    page: Number(state.route.params.get("page") || "1") || 1,
    pageSize: Number(state.route.params.get("pageSize") || "20") || 20,
  };
}

function repositoryDirectoryPath(filters = {}) {
  const params = listQueryParams(filters, ["q", "language", "visibility", "sort", "page", "pageSize"]);
  return `/repositories${params.toString() ? `?${params}` : ""}`;
}

function repositoryDirectoryApiPath(filters = {}) {
  const params = listQueryParams(filters, ["q", "language", "visibility", "sort", "page", "pageSize"]);
  return `/api/repositories${params.toString() ? `?${params}` : ""}`;
}

function discussionDirectoryFilters() {
  return {
    q: (state.route.params.get("q") || "").trim(),
    status: state.route.params.get("status") || "all",
    category: state.route.params.get("category") || "all",
    repoId: (state.route.params.get("repoId") || "").trim(),
    author: (state.route.params.get("author") || "").trim(),
    page: Number(state.route.params.get("page") || "1") || 1,
    pageSize: Number(state.route.params.get("pageSize") || "20") || 20,
  };
}

function discussionQueryParams(filters = {}) {
  const params = new URLSearchParams();
  for (const key of ["q", "status", "category", "repoId", "author", "page", "pageSize"]) {
    const value = String(filters[key] || "").trim();
    if (!value) continue;
    if (key === "status" && value === "all") continue;
    if (key === "category" && value === "all") continue;
    if (key === "page" && value === "1") continue;
    if (key === "pageSize" && value === "20") continue;
    params.set(key, value);
  }
  return params;
}

function discussionDirectoryPath(filters = {}) {
  const params = discussionQueryParams(filters);
  return `/discussions${params.toString() ? `?${params}` : ""}`;
}

function discussionDirectoryApiPath(filters = {}) {
  const params = discussionQueryParams(filters);
  return `/api/discussions${params.toString() ? `?${params}` : ""}`;
}

function invalidateRepositoryDirectory() {
  state.repositoryDirectory = { data: null, loading: false, error: "", key: "" };
}

function filterRepositoryDirectory(repositories, filters) {
  const query = filters.q.toLowerCase();
  const list = repositories
    .filter((repo) => {
      const haystack = [repo.owner, repo.name, repo.description, repo.language, ...(repo.topics || [])].join(" ").toLowerCase();
      const matchesQuery = !query || haystack.includes(query);
      const matchesLanguage = !filters.language || repo.language === filters.language;
      const matchesVisibility = filters.visibility === "all" || repo.visibility === filters.visibility;
      return matchesQuery && matchesLanguage && matchesVisibility;
    });

  return list.sort((a, b) => {
    if (filters.sort === "stars") return (b.stars || 0) - (a.stars || 0);
    if (filters.sort === "name") return `${a.owner}/${a.name}`.localeCompare(`${b.owner}/${b.name}`);
    return new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0);
  });
}

function renderAllRepositoriesPage() {
  const filters = repositoryDirectoryFilters();
  const listState = ensureRepositoryDirectory(filters);
  const payload = listState.data || {};
  const repositories = payload.repositories || filterRepositoryDirectory(state.data.repositories || [], filters);
  const languages = payload.languages || [...new Set((state.data.repositories || []).map((repo) => repo.language).filter(Boolean))].sort();
  const pagination = payload.pagination || { page: filters.page, pageSize: filters.pageSize, total: repositories.length, totalPages: 1 };

  return `
    <section class="page-head plain-head directory-head">
      <div>
        <p class="eyebrow">全部仓库</p>
        <h1>代码托管入口</h1>
        <p>集中查看你有权限访问的仓库，按语言、可见性和更新时间快速收拢项目。</p>
      </div>
      <a class="primary-button" href="/new" data-link>${icon("plus")}新建仓库</a>
    </section>

    <section class="directory-layout">
      ${renderRepositoryFilterPanel(filters, languages)}
      <div class="panel directory-panel">
        <div class="panel-head">
          <div>
            <p class="eyebrow">仓库</p>
            <h2>${pagination.total || 0} 个结果</h2>
          </div>
          <a href="/repositories" data-link>清空筛选</a>
        </div>
        ${listState.loading && !listState.data ? renderLoadingBlock("正在读取仓库目录...") : ""}
        ${listState.error ? `<p class="form-error">${escapeHtml(listState.error)}</p>` : ""}
        <div class="repo-list directory-repo-list">
          ${
            repositories.length
              ? repositories.map(renderRepoCard).join("")
              : renderEmptyState(
                  "没有匹配的仓库",
                  "换个关键词或筛选条件，或者创建一个新的开源仓库。",
                  `<a class="primary-button" href="/new" data-link>${icon("plus")}创建仓库</a>`
                )
            }
        </div>
        ${listState.data ? renderPagination("/repositories", filters, pagination) : ""}
      </div>
    </section>
  `;
}

function renderRepositoryFilterPanel(filters, languages) {
  return `
    <aside class="filter-panel directory-filter">
      <form class="stacked-form" data-repository-filter>
        <label>
          <span>关键词</span>
          <input name="q" value="${escapeHtml(filters.q)}" placeholder="仓库、主题、描述" />
        </label>
        <label>
          <span>主要语言</span>
          <select name="language">
            <option value="">全部语言</option>
            ${languages.map((language) => `<option value="${escapeHtml(language)}" ${filters.language === language ? "selected" : ""}>${escapeHtml(language)}</option>`).join("")}
          </select>
        </label>
        <label>
          <span>可见性</span>
          <select name="visibility">
            <option value="all" ${filters.visibility === "all" ? "selected" : ""}>全部</option>
            <option value="public" ${filters.visibility === "public" ? "selected" : ""}>公开</option>
            <option value="private" ${filters.visibility === "private" ? "selected" : ""}>私有</option>
          </select>
        </label>
        <label>
          <span>排序</span>
          <select name="sort">
            <option value="updated" ${filters.sort === "updated" ? "selected" : ""}>最近更新</option>
            <option value="stars" ${filters.sort === "stars" ? "selected" : ""}>收藏最多</option>
            <option value="name" ${filters.sort === "name" ? "selected" : ""}>名称</option>
          </select>
        </label>
        <button class="primary-button" type="submit">${icon("search")}筛选仓库</button>
      </form>
    </aside>
  `;
}

function pullDirectoryFilters() {
  return {
    q: (state.route.params.get("q") || "").trim(),
    status: state.route.params.get("status") || "open",
    repoId: state.route.params.get("repoId") || "",
    author: state.route.params.get("author") || "",
    branch: state.route.params.get("branch") || "",
    review: state.route.params.get("review") || "all",
    page: Number(state.route.params.get("page") || "1") || 1,
    pageSize: Number(state.route.params.get("pageSize") || "20") || 20,
  };
}

function pullDirectoryPath(filters = {}) {
  const params = listQueryParams(filters, ["q", "status", "repoId", "branch", "review", "author", "page", "pageSize"]);
  return `/pulls${params.toString() ? `?${params}` : ""}`;
}

function pullDirectoryApiPath(filters = {}) {
  const params = listQueryParams(filters, ["q", "status", "repoId", "branch", "review", "author", "page", "pageSize"]);
  return `/api/pulls${params.toString() ? `?${params}` : ""}`;
}

function invalidatePullDirectory() {
  state.pullDirectory = { data: null, loading: false, error: "", key: "" };
}

function pullReviewFilterState(pullRequest) {
  const summary = pullRequest.reviewSummary || {};
  if (summary.changesRequested) return "changes";
  if (summary.approved) return "approved";
  if (summary.commented) return "commented";
  return "none";
}

function filterPullDirectory(pullRequests, filters) {
  const query = filters.q.toLowerCase();
  return pullRequests
    .filter((pullRequest) => {
      const repo = repoById(pullRequest.repoId);
      const repoLabel = repo ? `${repo.owner}/${repo.name}` : "";
      const haystack = [pullRequest.title, pullRequest.body, pullRequest.author, pullRequest.baseBranch, pullRequest.headBranch, repoLabel]
        .join(" ")
        .toLowerCase();
      const matchesQuery = !query || haystack.includes(query);
      const matchesStatus = !filters.status || filters.status === "all" || pullRequest.status === filters.status;
      const matchesRepo = !filters.repoId || pullRequest.repoId === filters.repoId;
      const matchesAuthor = !filters.author || String(pullRequest.author || "").toLowerCase() === filters.author.toLowerCase();
      const matchesBranch = !filters.branch || String(pullRequest.baseBranch || "").toLowerCase() === filters.branch.toLowerCase();
      const matchesReview = filters.review === "all" || pullReviewFilterState(pullRequest) === filters.review;
      return matchesQuery && matchesStatus && matchesRepo && matchesAuthor && matchesBranch && matchesReview;
    })
    .sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));
}

function renderAllPullRequestsPage() {
  const filters = pullDirectoryFilters();
  const listState = ensurePullDirectory(filters);
  const payload = listState.data || {};
  const pullRequests = payload.pullRequests || filterPullDirectory(state.data.pullRequests || [], filters);
  const repos = state.data.repositories || [];
  const branches = payload.branches || [...new Set((state.data.pullRequests || []).map((pullRequest) => pullRequest.baseBranch).filter(Boolean))].sort();
  const counts = payload.counts || {
    open: (state.data.pullRequests || []).filter((pullRequest) => pullRequest.status === "open").length,
    merged: (state.data.pullRequests || []).filter((pullRequest) => pullRequest.status === "merged").length,
    closed: (state.data.pullRequests || []).filter((pullRequest) => pullRequest.status === "closed").length,
  };
  const pagination = payload.pagination || { page: filters.page, pageSize: filters.pageSize, total: pullRequests.length, totalPages: 1 };

  return `
    <section class="page-head plain-head directory-head">
      <div>
        <p class="eyebrow">全部合并请求</p>
        <h1>跨仓库跟进代码合并</h1>
        <p>按仓库、目标分支、作者和审阅状态查看 PR，让协作记录不散落在不同仓库里。</p>
      </div>
    </section>

    <section class="directory-layout">
      ${renderPullDirectoryFilterPanel(filters, repos, branches)}
      <div class="panel pulls-panel directory-panel">
        <div class="panel-head">
          <div>
            <p class="eyebrow">Pull Request</p>
            <h2>${pagination.total || 0} 个结果</h2>
          </div>
          <a href="/pulls" data-link>清空筛选</a>
        </div>
        ${renderPullCounts(counts, pagination.total || 0)}
        ${listState.loading && !listState.data ? renderLoadingBlock("正在读取合并请求...") : ""}
        ${listState.error ? `<p class="form-error">${escapeHtml(listState.error)}</p>` : ""}
        ${renderPullDirectoryList(pullRequests)}
        ${listState.data ? renderPagination("/pulls", filters, pagination) : ""}
      </div>
    </section>
  `;
}

function renderPullDirectoryFilterPanel(filters, repos, branches) {
  return `
    <aside class="filter-panel directory-filter">
      <form class="stacked-form" data-pull-filter data-base-url="/pulls">
        <label>
          <span>关键词</span>
          <input name="q" value="${escapeHtml(filters.q)}" placeholder="标题、说明、分支" />
        </label>
        <label>
          <span>状态</span>
          <select name="status">
            <option value="open" ${filters.status === "open" ? "selected" : ""}>开放</option>
            <option value="merged" ${filters.status === "merged" ? "selected" : ""}>已合并</option>
            <option value="closed" ${filters.status === "closed" ? "selected" : ""}>已关闭</option>
            <option value="all" ${filters.status === "all" ? "selected" : ""}>全部</option>
          </select>
        </label>
        <label>
          <span>仓库</span>
          <select name="repoId">
            <option value="">全部仓库</option>
            ${repos.map((repo) => `<option value="${escapeHtml(repo.id)}" ${filters.repoId === repo.id ? "selected" : ""}>${escapeHtml(repo.owner)}/${escapeHtml(repo.name)}</option>`).join("")}
          </select>
        </label>
        <label>
          <span>目标分支</span>
          <select name="branch">
            <option value="">全部分支</option>
            ${branches.map((branch) => `<option value="${escapeHtml(branch)}" ${filters.branch === branch ? "selected" : ""}>${escapeHtml(branch)}</option>`).join("")}
          </select>
        </label>
        <label>
          <span>审阅</span>
          <select name="review">
            <option value="all" ${filters.review === "all" ? "selected" : ""}>全部</option>
            <option value="approved" ${filters.review === "approved" ? "selected" : ""}>已批准</option>
            <option value="changes" ${filters.review === "changes" ? "selected" : ""}>请求修改</option>
            <option value="commented" ${filters.review === "commented" ? "selected" : ""}>有评论</option>
            <option value="none" ${filters.review === "none" ? "selected" : ""}>暂无审阅</option>
          </select>
        </label>
        <label>
          <span>作者</span>
          <input name="author" value="${escapeHtml(filters.author)}" placeholder="用户名" />
        </label>
        <button class="primary-button" type="submit">${icon("search")}筛选 PR</button>
      </form>
    </aside>
  `;
}

function renderPullDirectoryList(pullRequests) {
  if (!pullRequests.length) {
    return renderEmptyState(
      "没有匹配的合并请求",
      "换个筛选条件，或者到仓库里创建第一个 PR。",
      `<a class="soft-button" href="/repositories" data-link>${icon("repo")}选择仓库</a>`
    );
  }
  return `
    <div class="pull-list">
      ${pullRequests.map(renderPullDirectoryRow).join("")}
    </div>
  `;
}

function renderPullDirectoryRow(pullRequest) {
  const repo = repoById(pullRequest.repoId);
  const href = repo ? `${repoUrl(repo)}/pulls/${pullRequest.number}` : "/pulls";
  const repoLabel = repo ? `${repo.owner}/${repo.name}` : "已删除仓库";
  return `
    <article class="pull-row">
      <div>
        <div class="pull-title-line">
          ${renderPullStatusPill(pullRequest)}
          <a href="${escapeHtml(href)}" data-link>${escapeHtml(pullRequest.title)}</a>
        </div>
        <p>
          <a href="${repo ? repoUrl(repo) : "/pulls"}" data-link>${escapeHtml(repoLabel)}</a>
          · #${pullRequest.number} · ${escapeHtml(pullRequest.author)}
          · ${escapeHtml(pullRequest.headBranch)} → ${escapeHtml(pullRequest.baseBranch)}
          · ${formatDate(pullRequest.updatedAt)}
        </p>
        ${renderPullReviewBadges(pullRequest)}
      </div>
      <span>${pullRequest.commentCount || 0} 评论</span>
    </article>
  `;
}

function renderProjectsPage() {
  const listState = ensureProjects();
  const projects = listState.data?.projects || [];
  const openIssues = (state.data.issues || []).filter((issue) => issue.status === "open").slice(0, 6);
  const openPulls = (state.data.pullRequests || []).filter((pullRequest) => pullRequest.status === "open").slice(0, 6);
  const doneItems = [
    ...(state.data.issues || []).filter((issue) => issue.status === "closed").slice(0, 3),
    ...(state.data.pullRequests || []).filter((pullRequest) => pullRequest.status === "merged").slice(0, 3),
  ];

  return `
    <section class="page-head plain-head directory-head">
      <div>
        <p class="eyebrow">项目</p>
        <h1>把 Issue 和 PR 放进看板</h1>
        <p>现在支持真实项目和默认列；没有自定义项目时，仍会用现有协作数据生成轻量看板。</p>
      </div>
      <a class="primary-button" href="/issues" data-link>${icon("plus")}从议题开始</a>
    </section>
    <section class="settings-layout">
      <form class="panel settings-form" data-create-project>
        <div class="panel-head">
          <div>
            <p class="eyebrow">新建项目</p>
            <h2>项目看板</h2>
          </div>
        </div>
        <label>
          <span>名称</span>
          <input name="title" placeholder="例如：v0.2.0 发布计划" required />
        </label>
        <label>
          <span>说明</span>
          <textarea name="description" rows="3" placeholder="这个项目要推进什么。"></textarea>
        </label>
        <label>
          <span>绑定仓库</span>
          <select name="repoId">
            <option value="">不绑定仓库</option>
            ${(state.data.repositories || []).map((repo) => `<option value="${escapeHtml(repo.id)}">${escapeHtml(repo.owner)}/${escapeHtml(repo.name)}</option>`).join("")}
          </select>
        </label>
        <label>
          <span>列</span>
          <input name="columns" value="待处理,进行中,已完成" />
        </label>
        <button class="primary-button" type="submit">${icon("plus")}创建项目</button>
        <p class="form-message" data-form-message></p>
      </form>
      <aside class="settings-side">
        <section class="panel settings-panel">
          <h2>Projects</h2>
          <p>支持创建项目、列和笔记卡片。后续可以继续接拖拽排序、Issue/PR 入列和自定义字段。</p>
        </section>
      </aside>
    </section>
    ${listState.loading && !listState.data ? renderLoadingBlock("正在读取项目...") : ""}
    ${listState.error ? `<p class="form-error">${escapeHtml(listState.error)}</p>` : ""}
    ${
      projects.length
        ? `<section class="project-stack">${projects.map(renderProjectRecord).join("")}</section>`
        : `<section class="project-board">
            ${renderProjectColumn("待处理", openIssues, "issue")}
            ${renderProjectColumn("合并中", openPulls, "pull")}
            ${renderProjectColumn("已完成", doneItems, "mixed")}
          </section>`
    }
  `;
}

function renderProjectRecord(project) {
  return `
    <section class="panel project-record">
      <div class="panel-head">
        <div>
          <p class="eyebrow">${project.repo ? `${escapeHtml(project.repo.owner)}/${escapeHtml(project.repo.name)}` : "个人项目"}</p>
          <h2>${escapeHtml(project.title)}</h2>
          ${project.description ? `<p>${escapeHtml(project.description)}</p>` : ""}
        </div>
        <span class="quiet-meta">${formatDate(project.updatedAt)}</span>
      </div>
      <div class="project-board">
        ${(project.columns || []).map((column) => renderProjectRecordColumn(project, column)).join("")}
      </div>
    </section>
  `;
}

function renderProjectRecordColumn(project, column) {
  return `
    <section class="panel project-column">
      <div class="panel-head">
        <div>
          <p class="eyebrow">Project</p>
          <h2>${escapeHtml(column.title)}</h2>
        </div>
      </div>
      <div class="project-card-list">
        ${
          (column.cards || []).length
            ? column.cards.map(renderProjectRecordCard).join("")
            : renderEmptyState("还没有卡片", "添加一张笔记卡，先把任务背景放到这一列。")
        }
      </div>
      ${
        project.canManage
          ? `<form class="project-card-form" data-create-project-card data-project-id="${escapeHtml(project.id)}" data-column-id="${escapeHtml(column.id)}">
              <input name="title" maxlength="160" placeholder="卡片标题" required />
              <textarea name="note" rows="2" maxlength="800" placeholder="补充说明，可留空"></textarea>
              <button class="soft-button" type="submit">${icon("plus")}添加卡片</button>
              <p class="form-message" data-form-message></p>
            </form>`
          : ""
      }
    </section>
  `;
}

function renderProjectRecordCard(card) {
  return `
    <article class="project-card">
      <span>${escapeHtml(card.subjectType)}</span>
      ${card.url ? `<a href="${escapeHtml(card.url)}" data-link>${escapeHtml(card.title)}</a>` : `<strong>${escapeHtml(card.title)}</strong>`}
      ${card.note ? `<small>${escapeHtml(card.note)}</small>` : ""}
    </article>
  `;
}

function renderProjectColumn(title, items, kind) {
  return `
    <section class="panel project-column">
      <div class="panel-head">
        <div>
          <p class="eyebrow">${kind === "pull" ? "PR" : kind === "issue" ? "Issue" : "Done"}</p>
          <h2>${escapeHtml(title)}</h2>
        </div>
      </div>
      <div class="project-card-list">
        ${
          items.length
            ? items.map(renderProjectItem).join("")
            : renderEmptyState("这里还很安静", "创建 Issue 或 PR 后会自动进入这个看板。", `<a class="soft-button" href="/issues" data-link>查看议题</a>`)
        }
      </div>
    </section>
  `;
}

function renderProjectItem(item) {
  const repo = repoById(item.repoId);
  const isPull = Object.hasOwn(item, "baseBranch");
  const href = repo ? `${repoUrl(repo)}/${isPull ? "pulls" : "issues"}/${item.number}` : "/projects";
  return `
    <article class="project-card">
      <span>${isPull ? "PR" : "Issue"} #${item.number}</span>
      <a href="${escapeHtml(href)}" data-link>${escapeHtml(item.title)}</a>
      <small>${repo ? `${escapeHtml(repo.owner)}/${escapeHtml(repo.name)}` : "已删除仓库"} · ${formatDate(item.updatedAt)}</small>
    </article>
  `;
}

function renderDiscussionsPage() {
  const filters = discussionDirectoryFilters();
  const listState = ensureDiscussions(filters);
  const payload = listState.data || {};
  const discussions = payload.discussions || [];
  const categories = payload.categories || [];
  const pagination = payload.pagination || { page: filters.page, pageSize: filters.pageSize, total: discussions.length, totalPages: 1 };
  return `
    <div class="discussion-page">
      <section class="page-head plain-head discussion-hero panel">
        <div>
          <p class="eyebrow">讨论</p>
          <h1>沉淀路线、经验和长期话题</h1>
          <p>讨论区用来放不适合作为 Issue 的内容：方案推演、路线图、问答、经验复盘和社区共识。</p>
        </div>
        <div class="discussion-hero-actions">
          <a class="primary-button" href="#discussion-create">${icon("plus")}发起讨论</a>
          <a class="soft-button" href="/issues?type=${encodeURIComponent("讨论")}" data-link>${icon("issue")}查看讨论类议题</a>
        </div>
      </section>

      <section class="panel discussion-compose" id="discussion-create">
        <div class="discussion-section-head">
          <div>
            <p class="eyebrow">新建讨论</p>
            <h2>发起一个长期话题</h2>
            <p>选择关联仓库，写清楚背景和希望得到的反馈。</p>
          </div>
        </div>
        <form class="discussion-form" data-create-discussion>
          <div class="discussion-form-grid">
            <label>
              <span>仓库</span>
              <select name="repoId" required>
                <option value="">选择仓库</option>
                ${(state.data.repositories || []).map((repo) => `<option value="${escapeHtml(repo.id)}">${escapeHtml(repo.owner)}/${escapeHtml(repo.name)}</option>`).join("")}
              </select>
            </label>
            <label>
              <span>分类</span>
              <input name="category" placeholder="路线图、问答、经验" value="讨论" />
            </label>
            <label class="discussion-title-field">
              <span>标题</span>
              <input name="title" placeholder="例如：v0.2.0 的协作流程怎么设计" required />
            </label>
          </div>
          <label>
            <span>内容</span>
            <textarea name="body" rows="4" placeholder="写下背景、想讨论的问题和你希望得到的反馈。"></textarea>
          </label>
          <div class="discussion-form-actions">
            <button class="primary-button" type="submit">${icon("plus")}发布讨论</button>
            <p class="form-message" data-form-message></p>
          </div>
        </form>
      </section>

      <section class="panel discussion-directory-panel">
        <div class="discussion-section-head discussion-list-head">
          <div>
            <p class="eyebrow">Discussions</p>
            <h2>${pagination.total || 0} 个讨论</h2>
          </div>
          <a class="soft-button" href="/discussions" data-link>清空筛选</a>
        </div>
        ${renderDiscussionFilterPanel(filters, categories)}
        ${listState.loading && !listState.data ? renderLoadingBlock("正在读取讨论...") : ""}
        ${listState.error ? `<p class="form-error">${escapeHtml(listState.error)}</p>` : ""}
        ${discussions.length ? `<div class="discussion-list">${discussions.map(renderDiscussionRecord).join("")}</div>${renderDiscussionPagination(filters, pagination)}` : renderEmptyState("还没有讨论", "从一个仓库开始发起长期话题，路线图、问答和经验都可以沉淀在这里。", `<a class="soft-button" href="#discussion-create">${icon("plus")}发起讨论</a>`)}
      </section>
    </div>
  `;
}

function renderDiscussionDetailPage(id) {
  const detailState = ensureDiscussionDetail(id);
  const discussion = detailState.data?.discussion;
  if (detailState.loading && !discussion) return renderLoadingBlock("正在读取讨论...");
  if (detailState.error && !discussion) return renderEmptyState("讨论读取失败", detailState.error, `<a class="soft-button" href="/discussions" data-link>返回讨论区</a>`);
  if (!discussion) return renderEmptyState("没有找到这个讨论", "它可能已被删除，或你没有权限查看。", `<a class="soft-button" href="/discussions" data-link>返回讨论区</a>`);

  const repo = discussion.repo || repoById(discussion.repoId) || {};
  const repoLabel = repo.owner && repo.name ? `${repo.owner}/${repo.name}` : "未知仓库";
  const comments = (discussion.comments || []).filter((comment) => !comment.deletedAt);
  return `
    <section class="page-head plain-head discussion-detail-head">
      <div>
        <p class="eyebrow">讨论 · ${escapeHtml(discussion.category || "讨论")}</p>
        <h1>${escapeHtml(discussion.title)}</h1>
        <p>
          <a href="${repo.owner && repo.name ? repoUrl(repo) : "/discussions"}" data-link>${escapeHtml(repoLabel)}</a>
          · #${discussion.number} · ${escapeHtml(discussion.author || "未知作者")} · ${formatDate(discussion.createdAt)}
        </p>
      </div>
      <a class="soft-button" href="/discussions" data-link>返回讨论区</a>
    </section>
    <section class="discussion-detail-layout">
      <article class="panel discussion-detail-card">
        <div class="discussion-detail-meta">
          <span class="status-pill ${discussion.status === "closed" ? "closed" : "open"}">${discussion.status === "closed" ? "已关闭" : "开放"}</span>
          <span>${comments.length} 条评论</span>
          ${discussion.locked ? "<span>已锁定</span>" : ""}
        </div>
        <div class="markdown-body">${renderMarkdown(discussion.body || "没有正文。")}</div>
      </article>
      <section class="panel discussion-comments-panel">
        <div class="panel-head">
          <div>
            <p class="eyebrow">Comments</p>
            <h2>讨论评论</h2>
          </div>
        </div>
        ${
          comments.length
            ? `<div class="discussion-comment-list">${comments.map(renderDiscussionComment).join("")}</div>`
            : renderEmptyState("还没有评论", "补充背景、贴出结论，或者把长期共识沉淀在这里。")
        }
        ${
          discussion.canComment
            ? `<form class="discussion-comment-form" data-comment-discussion data-id="${escapeHtml(discussion.id)}">
                <label>
                  <span>添加评论</span>
                  <textarea name="body" rows="4" maxlength="4000" required placeholder="写下补充信息、方案或后续结论。"></textarea>
                </label>
                <button class="primary-button" type="submit">${icon("discussion")}发表评论</button>
                <p class="form-message" data-form-message></p>
              </form>`
            : `<p class="permission-note">当前不能评论这个讨论。</p>`
        }
      </section>
    </section>
  `;
}

function renderDiscussionComment(comment) {
  return `
    <article class="discussion-comment">
      <div class="comment-meta">
        <strong>${escapeHtml(comment.author || "未知作者")}</strong>
        <span>${formatDate(comment.createdAt)}</span>
      </div>
      <div class="markdown-body">${renderMarkdown(comment.body || "")}</div>
    </article>
  `;
}

function renderDiscussionFilterPanel(filters, categories = []) {
  return `
    <form class="discussion-filter-toolbar" data-discussion-filter>
      <label class="discussion-filter-search">
        <span>关键词</span>
        <input name="q" value="${escapeHtml(filters.q || "")}" placeholder="搜索标题、内容、作者" />
      </label>
      <label>
        <span>状态</span>
        <select name="status">
          <option value="all" ${filters.status === "all" ? "selected" : ""}>全部</option>
          <option value="open" ${filters.status === "open" ? "selected" : ""}>开放</option>
          <option value="closed" ${filters.status === "closed" ? "selected" : ""}>已关闭</option>
        </select>
      </label>
      <label>
        <span>分类</span>
        <select name="category">
          <option value="all">全部分类</option>
          ${categories.map((category) => `<option value="${escapeHtml(category)}" ${filters.category === category ? "selected" : ""}>${escapeHtml(category)}</option>`).join("")}
        </select>
      </label>
      <label>
        <span>仓库</span>
        <select name="repoId">
          <option value="">全部仓库</option>
          ${(state.data.repositories || []).map((repo) => `<option value="${escapeHtml(repo.id)}" ${filters.repoId === repo.id ? "selected" : ""}>${escapeHtml(repo.owner)}/${escapeHtml(repo.name)}</option>`).join("")}
        </select>
      </label>
      <label>
        <span>作者</span>
        <input name="author" value="${escapeHtml(filters.author || "")}" placeholder="用户名" />
      </label>
      <button class="soft-button" type="submit">${icon("search")}筛选讨论</button>
    </form>
  `;
}

function renderDiscussionRecord(discussion) {
  const repo = discussion.repo || repoById(discussion.repoId) || {};
  const repoLabel = repo.owner && repo.name ? `${repo.owner}/${repo.name}` : "未知仓库";
  const href = discussion.url || `/discussions/${encodeURIComponent(discussion.id)}`;
  return `
    <article class="discussion-row">
      <div class="discussion-row-main">
        <div class="pull-title-line">
          <span class="status-pill ${discussion.status === "closed" ? "closed" : "open"}">${discussion.status === "closed" ? "已关闭" : "开放"}</span>
          <a href="${escapeHtml(href)}" data-link>${escapeHtml(discussion.title)}</a>
        </div>
        <p>
          <a href="${repo.owner && repo.name ? repoUrl(repo) : "/discussions"}" data-link>${escapeHtml(repoLabel)}</a>
          · #${discussion.number} · ${escapeHtml(discussion.category || "讨论")}
          · ${escapeHtml(discussion.author || "未知作者")}
          · ${formatDate(discussion.updatedAt)}
        </p>
        ${discussion.body ? `<p class="discussion-body">${escapeHtml(discussion.body)}</p>` : ""}
      </div>
      <span class="discussion-comment-count">${discussion.commentCount || 0} 评论</span>
    </article>
  `;
}

function renderDiscussionPagination(filters, pagination) {
  if (!pagination || pagination.totalPages <= 1) return "";
  const current = pagination.page || 1;
  const totalPages = pagination.totalPages || 1;
  const linkFor = (page) => discussionDirectoryPath({ ...filters, page });
  return `
    <nav class="pagination-bar" aria-label="讨论分页">
      <a class="soft-button ${current <= 1 ? "disabled" : ""}" href="${current <= 1 ? "#" : linkFor(current - 1)}" ${current <= 1 ? "" : "data-link"}>上一页</a>
      <span>第 ${current} / ${totalPages} 页</span>
      <a class="soft-button ${current >= totalPages ? "disabled" : ""}" href="${current >= totalPages ? "#" : linkFor(current + 1)}" ${current >= totalPages ? "" : "data-link"}>下一页</a>
    </nav>
  `;
}

function renderMarketplaceHubPage() {
  const assets = state.data.marketplace || [];
  const skills = assets.filter((asset) => asset.type === "skill").slice(0, 3);
  const agents = assets.filter((asset) => asset.type === "agent").slice(0, 3);
  return `
    <section class="page-head plain-head directory-head">
      <div>
        <p class="eyebrow">Skill / Agent 市场</p>
        <h1>爪栈自己的可复用能力入口</h1>
        <p>这里收纳经过审核的 Skill、Agent 与 MCP/Agent registry 能力，和代码托管形成区别。</p>
      </div>
      <div class="dashboard-actions">
        <a class="primary-button" href="/skills/new" data-link>${icon("code")}提交 Skill</a>
        <a class="soft-button" href="/agents/new" data-link>${icon("repo")}提交 Agent</a>
      </div>
    </section>
    <section class="content-grid marketplace-hub-grid">
      ${renderMarketplaceHubPanel("Skill", "/skills", skills, "把可复用的工作流、提示与工具说明沉淀为 Skill。")}
      ${renderMarketplaceHubPanel("Agent", "/agents", agents, "把可运行的智能体、配置和接入说明收录到平台。")}
    </section>
  `;
}

function renderMarketplaceHubPanel(title, href, assets, emptyText) {
  return `
    <section class="panel marketplace-hub-panel">
      <div class="panel-head">
        <div>
          <p class="eyebrow">Marketplace</p>
          <h2>${escapeHtml(title)}</h2>
        </div>
        <a href="${href}" data-link>全部</a>
      </div>
      ${
        assets.length
          ? `<div class="asset-grid compact-asset-grid">${assets.map(renderAssetCard).join("")}</div>`
          : renderEmptyState(`还没有 ${title}`, emptyText, `<a class="soft-button" href="${href}/new" data-link>${icon("plus")}提交 ${title}</a>`)
      }
    </section>
  `;
}

function renderSettingsPage() {
  return `
    <section class="page-head plain-head directory-head">
      <div>
        <p class="eyebrow">设置</p>
        <h1>账号、通知和基础安全</h1>
        <p>先把个人安全、通知偏好和资料入口集中起来，避免设置分散在不同页面。</p>
      </div>
    </section>
    <section class="settings-hub-grid">
      ${renderSettingsHubCard("个人主页", "管理公开资料和已发布内容。", userUrl(currentUser().username), "user")}
      ${renderSettingsHubCard("安全", "修改密码、管理登录会话和 SSH 公钥。", "/settings/security", "shield")}
      ${renderSettingsHubCard("通知", "设置订阅、通知类型、仓库静默和参与线程偏好。", "/settings/notifications", "bell")}
      ${renderSettingsHubCard("小组 / 组织", "查看组织、团队和协作邀请。", "/groups", "users")}
    </section>
  `;
}

function renderSettingsHubCard(title, text, href, iconName) {
  return `
    <a class="panel settings-hub-card" href="${href}" data-link>
      ${icon(iconName)}
      <strong>${escapeHtml(title)}</strong>
      <span>${escapeHtml(text)}</span>
    </a>
  `;
}

function renderExplorePage() {
  const query = (state.route.params.get("q") || "").trim();
  const language = state.route.params.get("language") || "";
  const repositories = filterRepositories(query, language);
  const languages = [...new Set(state.data.repositories.map((repo) => repo.language).filter(Boolean))];
  const topics = [...new Set(state.data.repositories.flatMap((repo) => repo.topics || []))].slice(0, 12);

  return `
    <section class="page-head plain-head">
      <div>
        <p class="eyebrow">发现开源项目</p>
        <h1>${query ? `搜索：${escapeHtml(query)}` : "中文开发者正在维护的项目"}</h1>
        <p>这里先做本地搜索和分类筛选，后面再接全文索引、趋势榜和中文项目评分。</p>
      </div>
    </section>

    <section class="explore-layout">
      <aside class="filter-panel">
        <form class="stacked-form" data-explore-search>
          <label>
            <span>关键词</span>
            <input name="q" value="${escapeHtml(query)}" placeholder="仓库、说明、主题、开发者" />
          </label>
          <label>
            <span>语言</span>
            <select name="language">
              <option value="">全部语言</option>
              ${languages
                .map(
                  (item) => `
                    <option value="${escapeHtml(item)}" ${item === language ? "selected" : ""}>${escapeHtml(item)}</option>
                  `
                )
                .join("")}
            </select>
          </label>
          <button class="primary-button" type="submit">${icon("search")}搜索</button>
        </form>
        <div class="topic-cloud">
          <h3>主题</h3>
          ${topics.map((topic) => `<a href="/explore?q=${encodeURIComponent(topic)}" data-link>${escapeHtml(topic)}</a>`).join("")}
        </div>
      </aside>

      <div class="panel explore-results">
        <div class="panel-head">
          <div>
            <p class="eyebrow">结果</p>
            <h2>${repositories.length} 个仓库</h2>
          </div>
          <a href="/new" data-link>创建一个</a>
        </div>
        <div class="repo-list">
          ${repositories.length ? repositories.map(renderRepoCard).join("") : renderEmptyState("没有找到匹配的仓库", "换个关键词试试，或者先创建一个新仓库。")}
        </div>
      </div>
    </section>
  `;
}

function assetBasePath(type) {
  return type === "agent" ? "/agents" : "/skills";
}

function assetTypeLabel(type) {
  return type === "agent" ? "Agent" : "Skill";
}

function defaultAssetManifestText(type) {
  return JSON.stringify(
    {
      name: type === "agent" ? "my-agent" : "my-skill",
      version: "1.0.0",
      type,
      description: type === "agent" ? "用中文简要说明这个 Agent 做什么。" : "用中文简要说明这个 Skill 做什么。",
      entry: "index.js",
      permissions: [],
      compatibility: ["codex"],
      license: "MIT",
    },
    null,
    2
  );
}

function marketplaceListKey(type) {
  const q = state.route.params.get("q") || "";
  const status = state.route.params.get("status") || "approved";
  return `${type}:${q}:${status}`;
}

function renderMarketplacePage(type = "skill") {
  ensureMarketplaceList(type);
  const key = marketplaceListKey(type);
  const payload = state.marketplace.lists[key];
  const loading = state.marketplace.loading[key];
  const error = state.marketplace.errors[key];
  const assets = payload?.assets || [];
  const label = assetTypeLabel(type);
  const query = state.route.params.get("q") || "";

  return `
    <section class="page-head plain-head">
      <div>
        <p class="eyebrow">${label} 目录</p>
        <h1>${label} 收录与托管</h1>
      </div>
      <a class="primary-button" href="${assetBasePath(type)}/new" data-link>${icon("plus")}提交 ${label}</a>
    </section>

    <section class="marketplace-layout">
      <aside class="filter-panel">
        <form class="stacked-form" data-marketplace-search data-type="${type}">
          <label>
            <span>关键词</span>
            <input name="q" value="${escapeHtml(query)}" placeholder="名称、简介、正文" />
          </label>
          <button class="primary-button" type="submit">${icon("search")}搜索</button>
        </form>
        ${renderRankingPanel(`${label} 审核通过榜`, (state.data.rankings || {})[type === "agent" ? "agents" : "skills"] || [])}
      </aside>
      <div class="panel marketplace-results">
        <div class="panel-head">
          <div>
            <p class="eyebrow">已审核</p>
            <h2>${payload?.pagination?.total ?? assets.length} 个 ${label}</h2>
          </div>
        </div>
        ${loading && !payload ? renderLoadingBlock(`正在读取 ${label}...`) : ""}
        ${error ? renderEmptyState(`${label} 读取失败`, error) : ""}
        ${payload ? `<div class="asset-grid">${assets.length ? assets.map(renderAssetCard).join("") : renderEmptyState(`暂无 ${label}`, "提交后通过审核才会展示。")}</div>` : ""}
      </div>
    </section>
  `;
}

function renderAssetCard(asset) {
  return `
    <article class="asset-card">
      <div class="asset-card-head">
        <span class="asset-type">${assetTypeLabel(asset.type)}</span>
        <span class="asset-status ${asset.status}">${escapeHtml(moderationStatusLabel(asset.status))}</span>
      </div>
      <a class="asset-title" href="${assetBasePath(asset.type)}/${encodeURIComponent(asset.slug)}" data-link>${escapeHtml(asset.title)}</a>
      <p>${escapeHtml(asset.summary || "暂无简介")}</p>
      <div class="asset-meta">
        <span>${escapeHtml(asset.author || asset.ownerUsername || "")}</span>
        <span>${icon("star")}${asset.stars || 0}</span>
      </div>
    </article>
  `;
}

function renderNewAssetPage(type = "skill") {
  if (!state.auth.user) {
    return renderLoginRequired(`登录后才能提交 ${assetTypeLabel(type)}`, "提交内容会先进入审核队列，通过后才公开展示。");
  }
  const groups = state.data.assetGroups || [];
  return `
    <section class="page-head plain-head">
      <div>
        <p class="eyebrow">提交 ${assetTypeLabel(type)}</p>
        <h1>把可复用能力放进爪栈。</h1>
        <p>提交前请确认内容有权发布，且符合 <a href="/community-rules" data-link>社区规范</a>、<a href="/copyright" data-link>版权与开源侵权投诉规则</a> 和 <a href="/report" data-link>违法信息举报规则</a>。</p>
      </div>
    </section>
    <form class="panel repo-form asset-form" data-create-asset data-type="${type}">
      <label>
        <span>名称</span>
        <input name="title" required maxlength="120" placeholder="${type === "agent" ? "例如：本地代码审阅 Agent" : "例如：PR 复盘 Skill"}" />
      </label>
      <label>
        <span>短链接</span>
        <input name="slug" pattern="[a-zA-Z0-9._-]+" maxlength="64" placeholder="留空自动生成" />
      </label>
      <label>
        <span>简介</span>
        <textarea name="summary" rows="3" required maxlength="300" placeholder="用两三句话说明它解决什么问题。"></textarea>
      </label>
      <label>
        <span>正文</span>
        <textarea name="body" rows="10" maxlength="8000" placeholder="只提交纯文字说明；图片不会通过。"></textarea>
      </label>
      <label>
        <span>安装说明</span>
        <textarea name="installText" rows="3" maxlength="1200" placeholder="例如：npm install、uvx、复制配置文件等。"></textarea>
      </label>
      <label>
        <span>运行示例</span>
        <textarea name="runExample" rows="3" maxlength="1200" placeholder="写一段最小可运行命令、调用示例或配置片段。"></textarea>
      </label>
      <label>
        <span>兼容环境</span>
        <input name="compatibility" maxlength="400" placeholder="例如：Node.js 20+、Python 3.11+、Windows/macOS/Linux" />
      </label>
      <label>
        <span>skill.json</span>
        <textarea name="manifestText" rows="10" spellcheck="false">${escapeHtml(defaultAssetManifestText(type))}</textarea>
      </label>
      <label>
        <span>风险标记</span>
        <input name="riskFlags" maxlength="240" placeholder="逗号分隔，例如：需要外链, 运行脚本, 访问本地文件" />
      </label>
      <label>
        <span>归属小组</span>
        <select name="groupId">
          <option value="">个人</option>
          ${groups.map((group) => `<option value="${escapeHtml(group.id)}">${escapeHtml(group.name)}</option>`).join("")}
        </select>
      </label>
      <div class="form-message" data-form-message></div>
      <button class="primary-button" type="submit">提交审核</button>
    </form>
  `;
}

function renderEditAssetPage(type, slug) {
  if (!state.auth.user) {
    return renderLoginRequired(`登录后才能编辑 ${assetTypeLabel(type)}`, "只有作者、小组队长或维护者可以编辑。");
  }
  ensureAssetDetail(type, slug);
  const detail = state.marketplace.details[slug];
  const loading = state.marketplace.loading[`detail:${slug}`];
  const error = state.marketplace.errors[`detail:${slug}`];
  if (loading && !detail) return renderLoadingBlock(`正在读取 ${assetTypeLabel(type)}...`);
  if (error) return renderEmptyState(`${assetTypeLabel(type)} 读取失败`, error);
  if (!detail) return renderLoadingBlock("准备读取内容...");
  const asset = detail.asset;
  if (!asset.canEdit) {
    return renderPermissionDenied("没有编辑权限", "只有作者、小组队长或维护者可以编辑这个内容。");
  }
  return `
    <section class="page-head plain-head">
      <div>
        <p class="eyebrow">编辑 ${assetTypeLabel(asset.type)}</p>
        <h1>${escapeHtml(asset.title)}</h1>
        <p>保存后会重新进入审核，通过后再公开展示新版本。</p>
      </div>
      <a class="soft-button" href="${assetBasePath(asset.type)}/${encodeURIComponent(asset.slug)}" data-link>返回详情</a>
    </section>
    <form class="panel repo-form asset-form" data-edit-asset data-slug="${escapeHtml(asset.slug)}">
      <label>
        <span>名称</span>
        <input name="title" required maxlength="120" value="${escapeHtml(asset.title)}" />
      </label>
      <label>
        <span>简介</span>
        <textarea name="summary" rows="3" required maxlength="300">${escapeHtml(asset.summary || "")}</textarea>
      </label>
      <label>
        <span>正文</span>
        <textarea name="body" rows="10" maxlength="8000">${escapeHtml(asset.body || "")}</textarea>
      </label>
      <label>
        <span>安装说明</span>
        <textarea name="installText" rows="3" maxlength="1200">${escapeHtml(asset.installText || "")}</textarea>
      </label>
      <label>
        <span>运行示例</span>
        <textarea name="runExample" rows="3" maxlength="1200">${escapeHtml(asset.runExample || "")}</textarea>
      </label>
      <label>
        <span>兼容环境</span>
        <input name="compatibility" maxlength="400" value="${escapeHtml(asset.compatibility || "")}" />
      </label>
      <label>
        <span>skill.json</span>
        <textarea name="manifestText" rows="10" spellcheck="false">${escapeHtml(JSON.stringify(asset.manifest && Object.keys(asset.manifest).length ? asset.manifest : JSON.parse(defaultAssetManifestText(asset.type)), null, 2))}</textarea>
      </label>
      <label>
        <span>风险标记</span>
        <input name="riskFlags" maxlength="240" value="${escapeHtml((asset.riskFlags || []).join(", "))}" />
      </label>
      <div class="form-message" data-form-message></div>
      <button class="primary-button" type="submit">保存并提交审核</button>
    </form>
  `;
}

function renderAssetDetailPage(type, slug) {
  ensureAssetDetail(type, slug);
  const detail = state.marketplace.details[slug];
  const loading = state.marketplace.loading[`detail:${slug}`];
  const error = state.marketplace.errors[`detail:${slug}`];
  if (loading && !detail) return renderLoadingBlock(`正在读取 ${assetTypeLabel(type)}...`);
  if (error) return renderEmptyState(`${assetTypeLabel(type)} 读取失败`, error);
  if (!detail) return renderLoadingBlock("准备读取内容...");
  const asset = detail.asset;
  return `
    <section class="asset-detail">
      <div class="panel asset-main-panel">
        <div class="asset-detail-head">
          <span class="asset-type">${assetTypeLabel(asset.type)}</span>
          <h1>${escapeHtml(asset.title)}</h1>
          <p>${escapeHtml(asset.summary || "")}</p>
          <div class="asset-actions">
            ${
              asset.canEdit
                ? `<a class="soft-button" href="${assetBasePath(asset.type)}/${encodeURIComponent(asset.slug)}/edit" data-link>编辑</a>
                   <button class="soft-button danger-text" type="button" data-delete-asset data-slug="${escapeHtml(asset.slug)}" data-title="${escapeHtml(asset.title)}">删除</button>`
                : ""
            }
            ${renderReportButton("skill_agent", asset.id)}
            <button class="soft-button" type="button" data-toggle-asset-favorite data-slug="${escapeHtml(asset.slug)}" data-favorited="${asset.favorited ? "1" : "0"}">
              ${icon("star")}${asset.favorited ? "已收藏" : "收藏"} · ${asset.stars || 0}
            </button>
          </div>
          ${renderAssetRatingSummary(asset)}
        </div>
        <article class="readme-content">${renderMarkdown(asset.body || "暂无正文。")}</article>
        ${renderAssetRuntimeMetadata(asset)}
      </div>
      <aside class="panel asset-side-panel">
        <h2>归属</h2>
        <p>${asset.owner?.name ? escapeHtml(asset.owner.name) : escapeHtml(asset.ownerUsername || asset.author)}</p>
        <p>作者：${escapeHtml(asset.author)}</p>
        <p>状态：${escapeHtml(moderationStatusLabel(asset.status))}</p>
        ${asset.compatibility ? `<p>兼容：${escapeHtml(asset.compatibility)}</p>` : ""}
        ${renderAssetRiskFlags(asset.riskFlags || [])}
        ${renderAssetSecuritySummary(asset)}
        ${renderAssetRatingControl(asset)}
        ${renderAssetVersionHistory(asset.versions || [])}
      </aside>
      <section class="panel asset-comments-panel">
        <div class="panel-head">
          <div>
            <p class="eyebrow">评论</p>
            <h2>${(asset.comments || []).length} 条评论</h2>
          </div>
        </div>
        <div class="timeline">
          ${(asset.comments || []).map((comment) => renderAssetComment(comment)).join("") || renderEmptyState("暂无评论", "审核通过的文字评论会显示在这里。")}
        </div>
        ${renderAssetCommentForm(asset)}
      </section>
    </section>
  `;
}

function renderAssetRatingSummary(asset) {
  return `
    <div class="asset-rating-summary">
      <span>${icon("star")}${Number(asset.ratingAverage || 0).toFixed(1)}</span>
      <small>${asset.ratingCount || 0} 个评分</small>
    </div>
  `;
}

function renderAssetRatingControl(asset) {
  if (!state.auth.user) return "";
  return `
    <form class="asset-rating-form" data-rate-asset data-slug="${escapeHtml(asset.slug)}">
      <label>
        <span>我的评分</span>
        <select name="rating">
          <option value="">未评分</option>
          ${[5, 4, 3, 2, 1].map((value) => `<option value="${value}" ${asset.userRating === value ? "selected" : ""}>${value} 分</option>`).join("")}
        </select>
      </label>
      <div class="form-actions">
        <button class="soft-button" type="submit">保存评分</button>
        <button class="soft-button danger-text" type="button" data-clear-asset-rating data-slug="${escapeHtml(asset.slug)}" ${asset.userRating ? "" : "disabled"}>撤销</button>
      </div>
      <p class="form-message" data-form-message></p>
    </form>
  `;
}

function renderAssetRuntimeMetadata(asset) {
  if (!asset.installText && !asset.runExample && !asset.packageSha256) return "";
  const installCommand = asset.installText || (asset.manifest?.name ? `skill install ${asset.manifest.name}` : "");
  return `
    <section class="asset-runtime-block">
      ${
        installCommand
          ? `<div><h2>安装说明</h2><pre><code>${escapeHtml(installCommand)}</code></pre><button class="soft-button" type="button" data-copy="${escapeHtml(installCommand)}">${icon("copy")}复制安装命令</button></div>`
          : ""
      }
      ${asset.runExample ? `<div><h2>运行示例</h2><pre><code>${escapeHtml(asset.runExample)}</code></pre></div>` : ""}
      ${asset.packageSha256 ? `<div><h2>校验值</h2><pre><code>sha256:${escapeHtml(asset.packageSha256)}</code></pre></div>` : ""}
    </section>
  `;
}

function renderAssetSecuritySummary(asset) {
  const statusLabels = {
    pending: "待扫描",
    passed: "自动扫描通过",
    review: "需要人工复核",
    blocked: "高风险拦截",
  };
  const report = asset.securityReport || {};
  const findings = report.findings || [];
  return `
    <div class="asset-security-summary">
      <h3>安全状态</h3>
      <span class="asset-status ${escapeHtml(asset.securityStatus || "pending")}">${escapeHtml(statusLabels[asset.securityStatus] || asset.securityStatus || "待扫描")}</span>
      <p>风险分 ${Number(asset.securityScore || 0)}/100</p>
      ${findings.length ? `<ul>${findings.slice(0, 4).map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>` : `<p class="muted">未发现明显高风险模式。</p>`}
    </div>
  `;
}

function renderAssetRiskFlags(flags) {
  if (!flags.length) return "";
  return `
    <div class="asset-risk-flags">
      <h3>安全标记</h3>
      <div>
        ${flags.map((flag) => `<span>${escapeHtml(flag)}</span>`).join("")}
      </div>
    </div>
  `;
}

function renderAssetVersionHistory(versions) {
  return `
    <div class="asset-version-block">
      <h3>版本历史</h3>
      ${
        versions.length
          ? `<div class="asset-version-list">
              ${versions
                .map(
                  (version) => `
                    <article>
                      <strong>v${version.versionNumber}</strong>
                      <span>${escapeHtml(moderationStatusLabel(version.status))}</span>
                      <small>${escapeHtml(version.submittedBy || "未知")} · ${formatDate(version.submittedAt)}</small>
                    </article>
                  `
                )
                .join("")}
            </div>`
          : `<p class="muted">还没有版本记录。</p>`
      }
    </div>
  `;
}

function renderAssetComment(comment) {
  return `
    <article class="timeline-item">
      <header>
        <strong>${escapeHtml(comment.author)}</strong>
        <span>${formatDate(comment.createdAt)}</span>
      </header>
      <div class="comment-body">${comment.takedown ? escapeHtml(comment.takedown.notice || "内容因违反规则暂不可见") : renderMarkdown(comment.body || "")}</div>
      <div class="comment-actions">
        ${renderReportButton("skill_agent_comment", comment.id)}
        ${
          comment.canEdit
            ? `<button class="soft-button danger-text" type="button" data-delete-asset-comment data-asset="${escapeHtml(comment.assetSlug || state.route.slug || "")}" data-comment-id="${escapeHtml(comment.id)}">删除评论</button>`
            : ""
        }
      </div>
      ${comment.status !== "approved" ? `<p class="asset-status ${comment.status}">评论${escapeHtml(moderationStatusLabel(comment.status))}</p>` : ""}
    </article>
  `;
}

function renderAssetCommentForm(asset) {
  if (!state.auth.user) return renderLoginRequired("登录后才能评论", "评论只接受文字，并且通过审核后展示。");
  return `
    <form class="comment-form" data-comment-asset data-slug="${escapeHtml(asset.slug)}">
      <textarea name="body" rows="4" maxlength="2000" placeholder="写一段文字评论；不要贴图片。"></textarea>
      <div class="form-message" data-form-message></div>
      <button class="primary-button" type="submit">提交评论审核</button>
    </form>
  `;
}

function renderAssetGroupsPage() {
  if (!state.auth.user) {
    return renderLoginRequired("登录后才能创建小组", "小组最多 7 人，成员可以编辑小组归属的 Skill 和 Agent。");
  }
  const groups = state.data.assetGroups || [];
  return `
    <section class="page-head plain-head">
      <div>
        <p class="eyebrow">组队协作</p>
        <h1>Skill / Agent 小组</h1>
      </div>
    </section>
    <section class="organizations-layout">
      <form class="panel repo-form" data-create-asset-group>
        <div class="panel-head"><div><p class="eyebrow">新小组</p><h2>最多 7 人</h2></div></div>
        <label><span>名称</span><input name="name" required maxlength="80" /></label>
        <label><span>短链接</span><input name="slug" pattern="[a-zA-Z0-9._-]+" /></label>
        <label><span>说明</span><textarea name="description" rows="4"></textarea></label>
        <div class="form-message" data-form-message></div>
        <button class="primary-button" type="submit">创建小组</button>
      </form>
      <section class="panel organization-list-panel">
        <div class="panel-head"><div><p class="eyebrow">小组</p><h2>${groups.length} 个小组</h2></div></div>
        <div class="organization-card-list">
          ${groups.length ? groups.map(renderAssetGroupCard).join("") : renderEmptyState("还没有小组", "创建后可以把 Skill / Agent 归属到小组。")}
        </div>
      </section>
    </section>
  `;
}

function renderAssetGroupCard(group) {
  const currentUsername = state.auth.user?.username || "";
  const members = group.members || [];
  const isMember = members.some((member) => String(member.username || "").toLowerCase() === currentUsername.toLowerCase());
  const isLeader = String(group.leader || "").toLowerCase() === currentUsername.toLowerCase();
  return `
    <article class="organization-card">
      <div class="organization-card-icon">${icon("users")}</div>
      <div>
        <strong>${escapeHtml(group.name)}</strong>
        <p>${escapeHtml(group.description || "暂无说明")}</p>
        <div class="organization-card-meta">
          <span>队长 ${escapeHtml(group.leader)}</span>
          <span>${group.memberCount || 0} / 7 人</span>
        </div>
        <div class="asset-group-member-list">
          ${members
            .map(
              (member) => `
                <div class="asset-group-member-row">
                  <span>${escapeHtml(member.username)} · ${member.role === "leader" ? "队长" : "成员"}</span>
                  ${
                    group.canManage && member.role !== "leader"
                      ? `<button class="soft-button danger-text" type="button" data-remove-asset-group-member data-group="${escapeHtml(group.slug)}" data-username="${escapeHtml(member.username)}">移除</button>`
                      : ""
                  }
                </div>
              `
            )
            .join("")}
        </div>
        ${
          group.canManage
            ? `<form class="inline-form" data-add-asset-group-member data-group="${escapeHtml(group.slug)}">
                <input name="username" placeholder="添加成员用户名" />
                <button class="soft-button" type="submit">添加</button>
                <span data-form-message></span>
              </form>`
            : ""
        }
        <div class="form-actions">
          ${isMember && !isLeader ? `<button class="soft-button danger-text" type="button" data-leave-asset-group data-group="${escapeHtml(group.slug)}" data-username="${escapeHtml(currentUsername)}">退出小组</button>` : ""}
          ${group.canManage ? `<button class="soft-button danger-text" type="button" data-delete-asset-group data-group="${escapeHtml(group.slug)}" data-name="${escapeHtml(group.name)}">解散小组</button>` : ""}
        </div>
      </div>
    </article>
  `;
}

function renderModerationPage() {
  if (!state.auth.user) {
    return renderLoginRequired("登录后才能查看审核队列", "只有平台维护者可以处理用户内容。");
  }
  if (!canUseModerationDashboard(state.auth.user)) {
    return renderPermissionDenied("没有审核后台权限", "只有平台维护者可以处理内容审核、举报和下架记录。");
  }
  ensureModerationList();
  const records = state.moderation.data?.moderation || [];
  const reports = state.moderation.data?.reports || [];
  const takedowns = state.moderation.data?.takedowns || [];
  return `
    <section class="page-head plain-head">
      <div>
        <p class="eyebrow">内容审核</p>
        <h1>待审核内容</h1>
      </div>
    </section>
    <section class="panel moderation-panel">
      ${state.moderation.loading && !state.moderation.data ? renderLoadingBlock("正在读取审核队列...") : ""}
      ${state.moderation.error ? renderEmptyState("审核队列读取失败", state.moderation.error) : ""}
      <div class="moderation-list">
        ${records.length ? records.map(renderModerationRow).join("") : renderEmptyState("没有待审核内容", "用户提交资料、Skill、Agent 或评论后会出现在这里。")}
      </div>
    </section>
  `;
}

function moderationMeta() {
  return state.moderation.data?.meta || fallbackModerationMeta;
}

function canUseModerationDashboard(user) {
  const role = String(user?.role || "");
  return Boolean(user && (role.includes("维护") || role.toLowerCase().includes("admin")));
}

function moderationStatusLabel(status) {
  const item = (moderationMeta().statuses || []).find((entry) => entry.value === status);
  return item?.label || status || "未知";
}

function moderationSubjectLabel(subjectType) {
  const item = (moderationMeta().subjectTypes || []).find((entry) => entry.value === subjectType);
  return item?.label || subjectType || "内容";
}

function moderationSummaryCount(bucket, key) {
  return Number(moderationMeta().summary?.[bucket]?.[key] || 0);
}

function renderModerationOpsOverview(meta) {
  const lines = meta.operatingLines || [];
  return `
    <section class="moderation-overview">
      ${lines
        .map(
          (line) => `
            <article>
              <span>${escapeHtml(line.title)}</span>
              <p>${escapeHtml(line.text)}</p>
            </article>
          `
        )
        .join("")}
    </section>
  `;
}

function renderModerationStats() {
  const pending = moderationSummaryCount("moderationByStatus", "pending");
  const hidden = moderationSummaryCount("moderationByStatus", "hidden");
  const reports = moderationSummaryCount("reportsByStatus", "pending") + moderationSummaryCount("reportsByStatus", "processing");
  const takedowns = moderationSummaryCount("takedownsByStatus", "active");
  return `
    <section class="moderation-stats">
      <div><strong>${pending}</strong><span>待审核</span></div>
      <div><strong>${reports}</strong><span>举报处理中</span></div>
      <div><strong>${hidden}</strong><span>已隐藏</span></div>
      <div><strong>${takedowns}</strong><span>生效下架</span></div>
    </section>
  `;
}

function renderModerationStatusGuide(meta) {
  return `
    <div class="moderation-status-grid">
      ${(meta.statuses || [])
        .map(
          (status) => `
            <article>
              <span class="asset-status ${escapeHtml(status.value)}">${escapeHtml(status.label)}</span>
              <p>${escapeHtml(status.description || "")}</p>
            </article>
          `
        )
        .join("")}
    </div>
  `;
}

function renderModerationReasonTemplates(meta) {
  return `
    <div class="moderation-template-grid">
      ${(meta.rejectionReasons || [])
        .map(
          (reason) => `
            <article>
              <strong>${escapeHtml(reason.label)}</strong>
              <p>${escapeHtml(reason.text)}</p>
            </article>
          `
        )
        .join("")}
    </div>
  `;
}

function renderUserSuspensionPanel() {
  return `
    <section class="panel moderation-panel">
      <div class="panel-head">
        <div>
          <p class="eyebrow">用户治理</p>
          <h2>封禁与解封账号</h2>
        </div>
      </div>
      <form class="moderation-user-form" data-admin-user-suspension>
        <label>
          <span>用户名</span>
          <input name="username" autocomplete="off" required placeholder="例如 caesarwang54" />
        </label>
        <label>
          <span>封禁原因</span>
          <input name="reason" maxlength="500" placeholder="封禁时必填，解封可留空" />
        </label>
        <div class="button-row">
          <button class="danger-button" type="submit" name="action" value="suspend">封禁账号</button>
          <button class="soft-button" type="submit" name="action" value="unsuspend">解封账号</button>
        </div>
        <p class="form-message" data-form-message></p>
      </form>
    </section>
  `;
}

function renderModerationRow(record) {
  return `
    <article class="moderation-row">
      <div>
        <strong>${escapeHtml(moderationSubjectLabel(record.subjectType))} · ${escapeHtml(record.fieldName)}</strong>
        <p>${escapeHtml(record.contentText || "")}</p>
        <span>${escapeHtml(record.author)} · ${formatDate(record.createdAt)} · ${escapeHtml(moderationStatusLabel(record.status))}</span>
      </div>
      <div class="moderation-actions">
        <button class="soft-button" type="button" data-review-content data-id="${escapeHtml(record.id)}" data-action="approve">通过</button>
        <button class="danger-button" type="button" data-review-content data-id="${escapeHtml(record.id)}" data-action="reject">拒绝</button>
        <button class="soft-button danger-text" type="button" data-review-content data-id="${escapeHtml(record.id)}" data-action="hide">隐藏</button>
      </div>
    </article>
  `;
}

function renderModerationDashboardPage() {
  if (!state.auth.user) {
    return renderLoginRequired("登录后才能查看审核后台", "只有平台维护者可以处理内容审核、举报和下架记录。");
  }
  if (!canUseModerationDashboard(state.auth.user)) {
    return renderPermissionDenied("没有审核后台权限", "只有平台维护者可以处理内容审核、举报和下架记录。");
  }
  ensureModerationList();
  const records = state.moderation.data?.moderation || [];
  const reports = state.moderation.data?.reports || [];
  const takedowns = state.moderation.data?.takedowns || [];
  const auditLogs = state.moderation.data?.auditLogs || [];
  const meta = moderationMeta();
  return `
    <section class="page-head plain-head">
      <div>
        <p class="eyebrow">内容治理</p>
        <h1>内容安全与运营后台</h1>
        <p>当前版本 ${escapeHtml(meta.version || "v0.1.0")}，所有公开内容按统一状态、队列、拒绝原因和审计日志处理。</p>
      </div>
    </section>
    ${renderModerationOpsOverview(meta)}
    ${renderModerationStats()}
    ${renderUserSuspensionPanel()}
    <section class="panel moderation-panel">
      <div class="panel-head"><div><p class="eyebrow">状态机</p><h2>统一审核状态</h2></div></div>
      ${renderModerationStatusGuide(meta)}
    </section>
    <section class="panel moderation-panel">
      <div class="panel-head"><div><p class="eyebrow">复核模板</p><h2>常用拒绝原因</h2></div></div>
      ${renderModerationReasonTemplates(meta)}
    </section>
    <section class="panel moderation-panel">
      ${state.moderation.loading && !state.moderation.data ? renderLoadingBlock("正在读取审核后台...") : ""}
      ${state.moderation.error ? renderEmptyState("审核后台读取失败", state.moderation.error) : ""}
      <div class="panel-head"><div><p class="eyebrow">内容审核</p><h2>待审核内容</h2></div></div>
      <div class="moderation-list">
        ${records.length ? records.map(renderModerationRow).join("") : renderEmptyState("没有待审核内容", "用户资料、Skill、Agent 和评论提交后会出现在这里。")}
      </div>
    </section>
    <section class="panel moderation-panel">
      <div class="panel-head"><div><p class="eyebrow">举报处理</p><h2>举报记录</h2></div></div>
      <div class="moderation-list">
        ${reports.length ? reports.map(renderModerationReportRow).join("") : renderEmptyState("暂无举报", "公开对象旁边的举报入口提交后会出现在这里。")}
      </div>
    </section>
    <section class="panel moderation-panel">
      <div class="panel-head"><div><p class="eyebrow">下架记录</p><h2>当前与历史下架</h2></div></div>
      <div class="moderation-list">
        ${takedowns.length ? takedowns.map(renderTakedownRow).join("") : renderEmptyState("暂无下架记录", "确认违规后可以保留审计记录并展示占位提示。")}
      </div>
    </section>
    <section class="panel moderation-panel">
      <div class="panel-head"><div><p class="eyebrow">审计追踪</p><h2>最近平台操作</h2></div></div>
      ${renderAuditLogList(auditLogs, "暂无平台审计日志")}
    </section>
  `;
}

function renderModerationReportRow(report) {
  return `
    <article class="moderation-row">
      <div>
        <strong>${escapeHtml(report.targetType)} · ${escapeHtml(report.targetId)}</strong>
        <p>${escapeHtml(report.reason || "")}${report.detail ? `：${escapeHtml(report.detail)}` : ""}</p>
        <span>${escapeHtml(report.reporter || "匿名")} · ${escapeHtml(report.status)} · ${formatDate(report.createdAt)}</span>
      </div>
      <div class="moderation-actions">
        <button class="soft-button" type="button" data-handle-report data-id="${escapeHtml(report.id)}" data-status="processing">处理中</button>
        <button class="soft-button" type="button" data-handle-report data-id="${escapeHtml(report.id)}" data-status="rejected">驳回</button>
        <button class="danger-button" type="button" data-handle-report data-id="${escapeHtml(report.id)}" data-status="confirmed" data-takedown="1">确认并下架</button>
      </div>
    </article>
  `;
}

function renderTakedownRow(takedown) {
  return `
    <article class="moderation-row">
      <div>
        <strong>${escapeHtml(takedown.targetType)} · ${escapeHtml(takedown.targetId)}</strong>
        <p>${escapeHtml(takedown.reason || "")}</p>
        <span>${escapeHtml(takedown.status)} · ${escapeHtml(takedown.createdBy || "")} · ${formatDate(takedown.createdAt)}</span>
      </div>
      <div class="moderation-actions">
        ${
          takedown.status === "active"
            ? `<button class="soft-button" type="button" data-lift-takedown data-id="${escapeHtml(takedown.id)}">解除下架</button>`
            : `<span class="permission-note">已解除</span>`
        }
      </div>
    </article>
  `;
}

function renderSearchPage() {
  const filters = getSearchFilters();
  const listState = ensureSearchList(filters);
  const payload = listState.data || {};
  const results = payload.results || [];
  const counts = payload.counts || { all: 0, repository: 0, code: 0, issue: 0, pull: 0 };
  const pagination = payload.pagination || { page: filters.page, pageSize: 20, total: 0, totalPages: 1 };

  return `
    <section class="page-head plain-head">
      <div>
        <p class="eyebrow">全站搜索</p>
        <h1>${filters.q ? `搜索：${escapeHtml(filters.q)}` : "搜索仓库、代码、Issue 和 PR"}</h1>
        <p>按权限读取本地索引，私有仓库只会出现在有访问权限的账号里。</p>
      </div>
    </section>

    <section class="search-layout">
      <form class="panel search-form" data-search-page-form>
        <label>
          <span>关键词</span>
          <input name="q" value="${escapeHtml(filters.q)}" placeholder="仓库名、文件内容、Issue 标题、PR 说明" autofocus />
        </label>
        <label>
          <span>范围</span>
          <select name="type">
            ${["all", "repository", "code", "issue", "pull"]
              .map((type) => `<option value="${type}" ${filters.type === type ? "selected" : ""}>${searchTypeLabel(type)}</option>`)
              .join("")}
          </select>
        </label>
        <button class="primary-button" type="submit">${icon("search")}搜索</button>
      </form>

      <div class="panel search-results-panel">
        <div class="panel-head">
          <div>
            <p class="eyebrow">搜索结果</p>
            <h2>${pagination.total || 0} 条匹配</h2>
          </div>
          <span class="index-note">${payload.indexedRepos ? `刚刷新 ${payload.indexedRepos} 个仓库索引` : "索引已就绪"}</span>
        </div>
        ${renderSearchTabs(filters, counts)}
        ${listState.loading && !listState.data ? renderLoadingBlock("正在读取搜索索引...") : ""}
        ${listState.error ? renderEmptyState("搜索失败", listState.error) : ""}
        ${listState.data ? renderSearchResults(results, filters.q) : ""}
        ${listState.data ? renderSearchPagination(filters, pagination) : ""}
      </div>
    </section>
  `;
}

function renderSearchTabs(filters, counts) {
  return `
    <nav class="search-tabs" aria-label="搜索分区">
      ${["all", "repository", "code", "issue", "pull"]
        .map((type) => {
          const href = searchPagePath({ ...filters, type, page: 1 });
          return `
            <a class="${filters.type === type ? "active" : ""}" href="${href}" data-link>
              ${icon(searchTypeIcon(type))}
              <span>${searchTypeLabel(type)}</span>
              <strong>${counts[type] || 0}</strong>
            </a>
          `;
        })
        .join("")}
    </nav>
  `;
}

function renderSearchResults(results, query) {
  if (!results.length) {
    return renderEmptyState(
      "没有找到匹配内容",
      "换个关键词，或者确认当前账号有权限访问对应仓库。",
      `<a class="soft-button" href="/search" data-link>清空搜索</a><a class="soft-button" href="/explore" data-link>去发现页</a>`
    );
  }

  return `
    <div class="search-result-list">
      ${results.map((result) => renderSearchResult(result, query)).join("")}
    </div>
  `;
}

function renderSearchResult(result, query) {
  const repoLabel = `${result.owner}/${result.repoName}`;
  const excerpt = searchExcerpt(result.body, query);
  const meta = [
    searchTypeLabel(result.type),
    repoLabel,
    result.ref,
    result.path,
    result.updatedAt ? formatDate(result.updatedAt) : "",
  ].filter(Boolean);

  return `
    <article class="search-result-row">
      <div class="search-result-icon">${icon(searchTypeIcon(result.type))}</div>
      <div class="search-result-body">
        <a href="${escapeHtml(result.url || "/")}" data-link>${highlightHtml(result.title || repoLabel, query)}</a>
        <p>${excerpt ? highlightHtml(excerpt, query) : "这个结果暂时没有可展示的摘要。"}</p>
        <div class="search-result-meta">
          ${meta.map((item) => `<span>${escapeHtml(item)}</span>`).join("")}
        </div>
      </div>
    </article>
  `;
}

function renderSearchPagination(filters, pagination) {
  if (!pagination || pagination.totalPages <= 1) return "";
  const current = pagination.page || 1;
  const totalPages = pagination.totalPages || 1;
  const linkFor = (page) => searchPagePath({ ...filters, page });
  return `
    <nav class="pagination-bar" aria-label="搜索分页">
      <a class="soft-button ${current <= 1 ? "disabled" : ""}" href="${current <= 1 ? "#" : linkFor(current - 1)}" ${current <= 1 ? "" : "data-link"}>上一页</a>
      <span>第 ${current} / ${totalPages} 页</span>
      <a class="soft-button ${current >= totalPages ? "disabled" : ""}" href="${current >= totalPages ? "#" : linkFor(current + 1)}" ${current >= totalPages ? "" : "data-link"}>下一页</a>
    </nav>
  `;
}

function renderUserPage() {
  const user = findUser(state.route.username);
  if (!user) return renderNotFound();

  const isSelf = currentUserOwnsProfile(user);
  const repositories = state.data.repositories.filter(
    (repo) => repo.owner.toLowerCase() === user.username.toLowerCase()
  );
  const authoredIssues = state.data.issues.filter(
    (issue) => issue.author.toLowerCase() === user.username.toLowerCase()
  );
  const assignedIssues = state.data.issues.filter((issue) =>
    (issue.assignees || []).some((assignee) => assignee.toLowerCase() === user.username.toLowerCase())
  );
  const participatedIssues = uniqueIssuesById([...authoredIssues, ...assignedIssues])
    .sort((left, right) => new Date(right.updatedAt || 0) - new Date(left.updatedAt || 0))
    .slice(0, 5);
  const publishedAssets = (state.data.marketplace || [])
    .filter(
      (asset) =>
        asset.status === "approved" &&
        [asset.author, asset.ownerUsername].some((name) => String(name || "").toLowerCase() === user.username.toLowerCase())
    )
    .sort((left, right) => new Date(right.updatedAt || 0) - new Date(left.updatedAt || 0));
  const totalStars = repositories.reduce((sum, repo) => sum + (repo.stars || 0), 0);

  return `
    <section class="user-layout">
      <aside class="user-card">
        <img class="user-avatar" src="${escapeHtml(user.avatar || "/assets/paw-logo.jpg")}" alt="${escapeHtml(user.displayName)}" />
        <h1>${escapeHtml(user.displayName)}</h1>
        <p class="username">@${escapeHtml(user.username)}</p>
        <p>${escapeHtml(user.bio || "这个开发者还没有写简介。")}</p>
        ${renderReportButton("user", user.username)}
        <dl class="user-facts">
          <div><dt>身份</dt><dd>${escapeHtml(user.role || "开发者")}</dd></div>
          <div><dt>位置</dt><dd>${escapeHtml(user.location || "未填写")}</dd></div>
          <div><dt>加入</dt><dd>${escapeHtml(user.joinedAt || "未知")}</dd></div>
        </dl>
        <div class="follow-row">
          <span><strong>${user.followers || 0}</strong> 关注者</span>
          <span><strong>${user.following || 0}</strong> 正在关注</span>
        </div>
      </aside>

      <div class="user-main">
        <section class="user-summary">
          <div>
            <p class="eyebrow">开发者主页</p>
            <h1>${escapeHtml(user.displayName)} 的开源工作台</h1>
            <p>这里聚合仓库、Issue 和贡献记录。后续可以继续扩展成中文开源履历、组织成员页和项目贡献图。</p>
          </div>
          <div class="user-stat-grid">
            <div><strong>${repositories.length}</strong><span>仓库</span></div>
            <div><strong>${totalStars}</strong><span>星标</span></div>
            <div><strong>${authoredIssues.length}</strong><span>提出的 Issue</span></div>
            <div><strong>${publishedAssets.length}</strong><span>发布能力</span></div>
          </div>
        </section>

        ${isSelf ? renderProfileEditorPanel(user) : ""}

        <section class="user-content-grid">
          <div class="panel">
            <div class="panel-head">
              <div>
                <p class="eyebrow">仓库</p>
                <h2>公开项目</h2>
              </div>
              <a href="/new" data-link>新建</a>
            </div>
            <div class="repo-list">
              ${repositories.length ? repositories.map(renderRepoCard).join("") : renderEmptyState("还没有仓库", "可以先创建一个本地开源仓库。")}
            </div>
          </div>

          <div class="panel">
            <div class="panel-head">
              <div>
                <p class="eyebrow">协作</p>
                <h2>最近参与的 Issue</h2>
              </div>
              <a href="/issues" data-link>全部</a>
            </div>
            ${renderIssueList(participatedIssues, { showRepo: true })}
          </div>

          <div class="panel user-assets-panel">
            <div class="panel-head">
              <div>
                <p class="eyebrow">Skill / Agent</p>
                <h2>已发布能力</h2>
              </div>
              <a href="/marketplace" data-link>市场</a>
            </div>
            ${
              publishedAssets.length
                ? `<div class="asset-grid compact-asset-grid">${publishedAssets.slice(0, 4).map(renderAssetCard).join("")}</div>`
                : renderEmptyState("还没有公开能力", "通过审核后的 Skill / Agent 会展示在这里。", isSelf ? `<a class="soft-button" href="/skills/new" data-link>提交 Skill</a><a class="soft-button" href="/agents/new" data-link>提交 Agent</a>` : "")
            }
          </div>
        </section>
      </div>
    </section>
  `;
}

function renderProfileEditorPanel(user) {
  const draft = getProfileDraft(user.username) || {};
  const flash = state.flash?.route === location.pathname ? state.flash.text : "";
  const displayName = draft.displayName ?? user.displayName ?? "";
  const avatar = draft.avatar ?? user.avatar ?? "";
  const bio = draft.bio ?? user.bio ?? "";
  return `
    <section class="panel user-editor-panel">
      <div class="panel-head">
        <div>
          <p class="eyebrow">资料维护</p>
          <h2>提交头像与资料审核</h2>
        </div>
        <span class="permission-note">提交后会先进入审核，不会立刻覆盖当前公开资料。</span>
      </div>
      <form class="repo-form user-profile-form" data-update-profile>
        <div class="user-profile-editor">
          <div class="avatar-upload-card">
            <img class="user-avatar user-avatar-large" src="${escapeHtml(avatar || "/assets/paw-logo.jpg")}" alt="${escapeHtml(displayName || user.displayName)}" data-profile-avatar-preview />
            <p class="avatar-upload-caption" data-profile-avatar-caption>当前预览的是即将提交审核的头像地址。</p>
            <label class="avatar-upload-dropzone" data-avatar-dropzone>
              <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" data-avatar-upload-input hidden />
              <strong>点击或拖拽上传头像</strong>
              <span>支持 JPG、PNG、WebP、GIF，单张不超过 2 MB。上传成功后会自动填入站内地址。</span>
            </label>
            <div class="form-message avatar-upload-message" data-avatar-upload-message></div>
          </div>
          <div class="user-profile-fields">
            <label>
              <span>显示名称</span>
              <input name="displayName" value="${escapeHtml(displayName)}" maxlength="80" placeholder="例如：爪栈维护者" />
            </label>
            <label>
              <span>头像地址</span>
              <input name="avatar" value="${escapeHtml(avatar)}" maxlength="500" placeholder="https://example.com/avatar.png 或 /uploads/avatars/..." data-profile-avatar-input />
              <small>可以直接粘贴 http(s) 图片地址，也可以先用上面的按钮上传站内头像。</small>
            </label>
            <label>
              <span>个人简介</span>
              <textarea name="bio" rows="5" maxlength="500" placeholder="补充你在做什么、擅长什么，提交后会进入审核。">${escapeHtml(bio)}</textarea>
            </label>
          </div>
        </div>
        <div class="form-message ${flash ? "success" : ""}" data-form-message>${flash ? escapeHtml(flash) : ""}</div>
        <button class="primary-button" type="submit">提交资料审核</button>
      </form>
    </section>
  `;
}

function renderNewRepoPage() {
  if (!state.auth.user) {
    return renderLoginRequired("登录后才能新建仓库", "仓库拥有者会自动设为当前登录用户。");
  }
  const user = currentUser();
  return `
    <section class="page-head plain-head">
      <div>
        <p class="eyebrow">创建本地仓库</p>
        <h1>新建仓库</h1>
        <p>仓库内容会写入本地 SQLite 和裸 Git 仓库。创建前请确认项目符合 <a href="/terms" data-link>用户协议</a>、<a href="/community-rules" data-link>社区规范</a> 和 <a href="/copyright" data-link>版权规则</a>。</p>
      </div>
    </section>

    <section class="form-layout">
      <form class="panel repo-form" data-create-repo>
        <label>
          <span>拥有者</span>
          <input name="owner" value="${escapeHtml(user.username)}" required />
        </label>
        <label>
          <span>仓库名</span>
          <input name="name" placeholder="例如 open-docs-cn" required pattern="[a-zA-Z0-9._-]+" />
          <small>只能包含字母、数字、点、横线和下划线。</small>
        </label>
        <label>
          <span>说明</span>
          <textarea name="description" rows="3" placeholder="一句话说明这个项目解决什么问题。"></textarea>
        </label>
        <div class="form-row">
          <label>
            <span>主要语言</span>
            <input name="language" value="JavaScript" />
          </label>
          <label>
            <span>开源协议</span>
            <select name="license">
              <option>MIT</option>
              <option>Apache-2.0</option>
              <option>GPL-3.0</option>
              <option>CC-BY-4.0</option>
            </select>
          </label>
        </div>
        <label>
          <span>主题标签</span>
          <input name="topics" placeholder="中文文档, 工具, 开源" />
          <small>用英文逗号分隔，方便后面做搜索和分类。</small>
        </label>
        <fieldset class="visibility-field">
          <legend>可见性</legend>
          <label>
            <input type="radio" name="visibility" value="public" checked />
            <span>公开仓库</span>
          </label>
          <label>
            <input type="radio" name="visibility" value="private" />
            <span>私有仓库</span>
          </label>
        </fieldset>
        <div class="form-message" data-form-message></div>
        <button class="primary-button" type="submit">${icon("plus")}创建仓库</button>
      </form>

      <aside class="new-repo-notes">
        <h2>第一版会自动准备</h2>
        <ul>
          <li>一个本地裸 Git 仓库</li>
          <li>README 和贡献指南</li>
          <li>中文 Issue 模板草稿</li>
          <li>仓库卡片和后续代码浏览入口</li>
        </ul>
      </aside>
    </section>
  `;
}

function ensureLoginCaptcha(force = false) {
  if (state.loginCaptcha && !force) return;
  state.loginCaptcha = state.loginCaptcha || { loading: true };
  api("/api/captcha?kind=login")
    .then((payload) => {
      state.loginCaptcha = payload.captcha;
    })
    .catch(() => {
      state.loginCaptcha = null;
    })
    .finally(() => {
      if (state.route.name === "login") render();
    });
}

function ensureRegisterCaptcha(force = false) {
  if (state.registerCaptcha && !force) return;
  state.registerCaptcha = state.registerCaptcha || { loading: true };
  api("/api/captcha?kind=register")
    .then((payload) => {
      state.registerCaptcha = payload.captcha;
    })
    .catch(() => {
      state.registerCaptcha = null;
    })
    .finally(() => {
      if (state.route.name === "register") render();
    });
}

function ensureSmsCaptcha(force = false) {
  if (state.smsCaptcha && !force) return;
  state.smsCaptcha = state.smsCaptcha || { loading: true };
  api("/api/captcha?kind=sms")
    .then((payload) => {
      state.smsCaptcha = payload.captcha;
    })
    .catch(() => {
      state.smsCaptcha = null;
    })
    .finally(() => {
      if (state.route.name === "register") render();
    });
}

function defaultRegisterDraft() {
  return {
    username: "",
    displayName: "",
    password: "",
    phone: "",
    smsCode: "",
    captchaAnswer: "",
    agreeLegal: false,
  };
}

function registerDraft() {
  state.registerFlow.draft = { ...defaultRegisterDraft(), ...(state.registerFlow.draft || {}) };
  return state.registerFlow.draft;
}

function registerField(name) {
  return escapeHtml(registerDraft()[name] || "");
}

function registerCountdownSeconds() {
  const remaining = Math.ceil(((state.registerFlow.smsCountdownUntil || 0) - Date.now()) / 1000);
  return Math.max(0, remaining);
}

function clearRegisterSmsCountdown() {
  if (state.registerFlow.smsTimer) {
    clearInterval(state.registerFlow.smsTimer);
    state.registerFlow.smsTimer = null;
  }
  state.registerFlow.smsCountdownUntil = 0;
}

function startRegisterSmsCountdown(seconds = 60) {
  clearRegisterSmsCountdown();
  state.registerFlow.smsCountdownUntil = Date.now() + seconds * 1000;
  state.registerFlow.smsTimer = setInterval(() => {
    if (registerCountdownSeconds() <= 0) {
      clearRegisterSmsCountdown();
    }
    if (state.route.name === "register") render();
  }, 1000);
}

function syncRegisterDraftFromForm(form) {
  const data = new FormData(form);
  const draft = registerDraft();
  ["username", "displayName", "password", "phone", "smsCode", "captchaAnswer"].forEach((field) => {
    if (data.has(field)) draft[field] = String(data.get(field) || "").trim();
  });
  if (data.has("password")) draft.password = String(data.get("password") || "");
  const agreeInput = form.querySelector('input[name="agreeLegal"]');
  if (agreeInput) draft.agreeLegal = agreeInput.checked;
  return draft;
}

function handleRegisterDraftInput(target) {
  const form = target.closest("[data-register]");
  if (!form) return;
  syncRegisterDraftFromForm(form);
}

function validateRegisterStepOneDraft(draft) {
  if (!draft.username) return "请先填写用户名。";
  if (!/^[a-zA-Z0-9._-]+$/.test(draft.username)) return "用户名只能包含字母、数字、点、横线和下划线。";
  if (!draft.password || draft.password.length < 8) return "密码至少需要 8 个字符。";
  if (!draft.phone) return "请填写手机号。";
  if (!/^\+?[0-9][0-9\s-]{5,19}$/.test(draft.phone)) return "手机号格式不正确。";
  return "";
}

function resetRegisterFlow() {
  clearRegisterSmsCountdown();
  state.registerFlow.step = 1;
  state.registerFlow.draft = defaultRegisterDraft();
  state.registerFlow.notice = null;
  state.registerCaptcha = null;
}

function renderAuthLegalHint() {
  return `<p class="legal-hint"><a href="/terms" data-link>用户协议</a><a href="/privacy" data-link>隐私政策</a><a href="/community-rules" data-link>社区规范</a></p>`;
}

function renderRegisterNotice() {
  const notice = state.registerFlow.notice;
  if (!notice?.text) return `<div class="form-message" data-form-message></div>`;
  const kind = notice.kind === "success" ? "success" : notice.kind === "error" ? "error" : "";
  return `<div class="form-message ${kind}" data-form-message>${escapeHtml(notice.text)}</div>`;
}

function renderLoginPage() {
  const redirect = safeRedirectPath(state.route.params.get("redirect") || "/home");
  if (state.auth.user) {
    return `
      <section class="auth-panel">
        <img src="/assets/paw-logo.jpg" alt="爪栈" />
        <h1>已经登录</h1>
        <p>当前账号：${escapeHtml(state.auth.user.displayName)}</p>
        <a class="primary-button" href="${escapeHtml(redirect)}" data-link>继续访问</a>
      </section>
    `;
  }
  ensureLoginCaptcha();
  const captcha = state.loginCaptcha;
  const captchaReady = Boolean(captcha?.id);

  return `
    <section class="auth-panel auth-panel-login">
      <img src="/assets/paw-logo.jpg" alt="爪栈" />
      <h1>登录爪栈</h1>
      <p>使用本地账号进入代码托管工作台。</p>
      <form class="auth-form" data-login>
        <input type="hidden" name="redirect" value="${escapeHtml(redirect)}" />
        <label>
          <span>用户名</span>
          <input name="username" autocomplete="username" required />
        </label>
        <label>
          <span>密码</span>
          <input name="password" type="password" autocomplete="current-password" required />
        </label>
        <label>
          <span>人机验证</span>
          <input type="hidden" name="captchaId" value="${escapeHtml(captcha?.id || "")}" />
          <div class="captcha-field">
            ${
              captcha?.image
                ? `<img src="${escapeHtml(captcha.image)}" alt="${escapeHtml(captcha.question || "验证码")}" />`
                : `<div class="captcha-placeholder">${captchaReady ? escapeHtml(captcha.question) : "正在生成验证码..."}</div>`
            }
            <input name="captchaAnswer" inputmode="numeric" placeholder="输入图中结果" required ${captchaReady ? "" : "disabled"} />
          </div>
        </label>
        <div class="form-message" data-form-message></div>
        <button class="primary-button" type="submit" ${captchaReady ? "" : "disabled"}>登录</button>
        ${renderAuthLegalHint()}
      </form>
      <p class="auth-switch">还没有账号？<a href="/register?redirect=${encodeURIComponent(redirect)}" data-link>注册一个本地账号</a></p>
    </section>
  `;
}

function renderRegisterPage() {
  const redirect = safeRedirectPath(state.route.params.get("redirect") || "/home");
  if (state.auth.user) {
    return `
      <section class="auth-panel">
        <img src="/assets/paw-logo.jpg" alt="爪栈" />
        <h1>已经登录</h1>
        <p>当前账号：${escapeHtml(state.auth.user.displayName)}</p>
        <a class="primary-button" href="${escapeHtml(redirect)}" data-link>继续访问</a>
      </section>
    `;
  }
  const step = state.registerFlow.step === 2 ? 2 : 1;
  const draft = registerDraft();
  if (step === 2) ensureRegisterCaptcha();
  const captcha = step === 2 ? state.registerCaptcha : null;
  const captchaReady = Boolean(captcha?.id);
  const countdown = registerCountdownSeconds();

  return `
    <section class="auth-panel">
      <img src="/assets/paw-logo.jpg" alt="爪栈" />
      <h1>注册爪栈</h1>
      <p>创建一个本地账号，用来托管代码、提交 Issue 和参与协作。</p>
      <div class="register-steps" aria-label="注册步骤">
        <span class="${step === 1 ? "active" : ""}">1 基础资料</span>
        <span class="${step === 2 ? "active" : ""}">2 验证与协议</span>
      </div>
      <form class="auth-form" data-register data-register-step="${step}">
        <input type="hidden" name="redirect" value="${escapeHtml(redirect)}" />
        ${
          step === 1
            ? `
              <label>
                <span>用户名</span>
                <input name="username" autocomplete="username" placeholder="例如 zhangsan" required pattern="[a-zA-Z0-9._-]+" value="${registerField("username")}" />
              </label>
              <label>
                <span>显示名称</span>
                <input name="displayName" autocomplete="name" placeholder="例如 张三" value="${registerField("displayName")}" />
              </label>
              <label>
                <span>密码</span>
                <input name="password" type="password" autocomplete="new-password" minlength="8" required value="${registerField("password")}" />
              </label>
              <label>
                <span>手机号</span>
                <input name="phone" type="tel" autocomplete="tel" inputmode="tel" placeholder="例如 13800138000" required value="${registerField("phone")}" />
              </label>
              ${renderRegisterNotice()}
              <button class="primary-button" type="button" data-register-next>下一步</button>
            `
            : `
              <input type="hidden" name="username" value="${registerField("username")}" />
              <input type="hidden" name="displayName" value="${registerField("displayName")}" />
              <input type="hidden" name="password" value="${registerField("password")}" />
              <input type="hidden" name="phone" value="${registerField("phone")}" />
              <div class="register-summary">
                <span>${escapeHtml(draft.username)}</span>
                <span>${escapeHtml(draft.phone)}</span>
              </div>
              <label>
                <span>短信验证码</span>
                <div class="sms-code-row">
                  <input name="smsCode" inputmode="numeric" autocomplete="one-time-code" placeholder="6 位验证码" required value="${registerField("smsCode")}" />
                  <button class="soft-button" type="button" data-send-register-sms ${countdown ? "disabled" : ""}>${countdown ? `${countdown} 秒后重发` : "发送验证码"}</button>
                </div>
              </label>
              <label>
                <span>人机验证</span>
                <input type="hidden" name="captchaId" value="${escapeHtml(captcha?.id || "")}" />
                <div class="captcha-field">
                  ${
                    captcha?.image
                      ? `<img src="${escapeHtml(captcha.image)}" alt="${escapeHtml(captcha.question || "验证码")}" />`
                      : `<div class="captcha-placeholder">${captchaReady ? escapeHtml(captcha.question) : "正在生成验证码..."}</div>`
                  }
                  <input name="captchaAnswer" inputmode="numeric" placeholder="输入图中结果" required value="${registerField("captchaAnswer")}" ${captchaReady ? "" : "disabled"} />
                </div>
              </label>
              <input type="hidden" name="termsVersion" value="${escapeHtml(legalMetaValue("termsVersion"))}" />
              <input type="hidden" name="privacyVersion" value="${escapeHtml(legalMetaValue("privacyVersion"))}" />
              <label class="legal-consent-check">
                <input type="checkbox" name="agreeLegal" value="true" ${draft.agreeLegal ? "checked" : ""} required />
                <span>我已阅读并同意 <a href="/terms" data-link>用户协议</a>、<a href="/privacy" data-link>隐私政策</a> 和 <a href="/community-rules" data-link>社区规范</a></span>
              </label>
              ${renderRegisterNotice()}
              <div class="register-actions">
                <button class="soft-button" type="button" data-register-back>上一步</button>
                <button class="primary-button" type="submit" ${captchaReady ? "" : "disabled"}>注册并登录</button>
              </div>
            `
        }
      </form>
      ${renderAuthLegalHint()}
      <p class="auth-switch">已有账号？<a href="/login?redirect=${encodeURIComponent(redirect)}" data-link>去登录</a></p>
    </section>
  `;
}

function organizationUrl(org) {
  return `/orgs/${encodeURIComponent(org.slug)}`;
}

function organizationRoleLabel(role) {
  return role === "owner" ? "Owner" : "成员";
}

function teamPermissionLabel(permission) {
  return permission === "write" ? "读写" : "只读";
}

function renderOrganizationsPage() {
  if (!state.auth.user) {
    return renderLoginRequired("登录后才能管理组织", "组织用于维护成员、团队和跨仓库权限。");
  }

  ensureOrganizationList();
  const organizations = state.organizations.list || [];
  const flash = state.flash?.route === location.pathname ? state.flash.text : "";

  return `
    <section class="page-head plain-head">
      <div>
        <p class="eyebrow">权限组织</p>
        <h1>组织与团队</h1>
        <p>把本地账号组织成团队，再把仓库以只读或读写权限授权给团队。适合小团队先在一台机器上跑清楚协作边界。</p>
      </div>
    </section>

    <section class="organizations-layout">
      <form class="panel repo-form organization-create-form" data-create-organization>
        <div class="panel-head">
          <div>
            <p class="eyebrow">新组织</p>
            <h2>创建组织</h2>
          </div>
        </div>
        <label>
          <span>组织名称</span>
          <input name="name" placeholder="例如：爪栈维护组" required />
        </label>
        <label>
          <span>组织标识</span>
          <input name="slug" placeholder="例如：zhua-maintainers" pattern="[a-zA-Z0-9._-]+" />
          <small>用于 URL，只能包含字母、数字、点、下划线和短横线。留空时会从名称生成。</small>
        </label>
        <label>
          <span>说明</span>
          <textarea name="description" rows="4" placeholder="这个组织负责哪些项目、怎么协作。"></textarea>
        </label>
        <div class="form-message ${flash ? "success" : ""}" data-form-message>${flash ? escapeHtml(flash) : ""}</div>
        <button class="primary-button" type="submit">创建组织</button>
      </form>

      <section class="panel organization-list-panel">
        <div class="panel-head">
          <div>
            <p class="eyebrow">我的组织</p>
            <h2>${organizations.length} 个组织</h2>
          </div>
        </div>
        ${state.organizations.listLoading && !state.organizations.list ? renderLoadingBlock("正在读取组织...") : ""}
        ${state.organizations.listError ? renderEmptyState("组织读取失败", state.organizations.listError) : ""}
        ${
          state.organizations.list
            ? organizations.length
              ? `<div class="organization-card-list">${organizations.map(renderOrganizationCard).join("")}</div>`
              : renderEmptyState("还没有组织", "创建组织后，可以添加本地用户、创建团队，并把仓库授权给团队。")
            : ""
        }
      </section>
    </section>
  `;
}

function renderOrganizationCard(org) {
  return `
    <article class="organization-card">
      <div class="organization-card-icon">${icon("users")}</div>
      <div>
        <a href="${organizationUrl(org)}" data-link>${escapeHtml(org.name || org.slug)}</a>
        <p>${escapeHtml(org.description || "这个组织还没有说明。")}</p>
        <div class="organization-card-meta">
          <span>${escapeHtml(organizationRoleLabel(org.role))}</span>
          <span>${org.memberCount || 0} 名成员</span>
          <span>${org.teamCount || 0} 个团队</span>
        </div>
      </div>
      <a class="soft-button" href="${organizationUrl(org)}" data-link>管理</a>
    </article>
  `;
}

function renderOrganizationDetailPage() {
  if (!state.auth.user) {
    return renderLoginRequired("登录后才能管理组织", "组织详情会显示成员、团队和团队仓库授权。");
  }

  const slug = state.route.orgSlug || "";
  const key = organizationKey(slug);
  ensureOrganizationDetail(slug);
  const payload = state.organizations.details[key];
  const error = state.organizations.errors[key];
  const loading = state.organizations.loading[key];

  if (loading && !payload) return renderLoadingBlock("正在读取组织详情...");
  if (error) return renderEmptyState("组织详情读取失败", error);
  if (!payload) return renderLoadingBlock("准备读取组织详情...");

  const org = payload.organization;
  if (!org) return renderNotFound();
  const members = payload.members || [];
  const invitations = payload.invitations || [];
  const teams = payload.teams || [];
  const canManage = Boolean(org.canManage);
  const owners = members.filter((member) => member.role === "owner");
  const flash = state.flash?.route === location.pathname ? state.flash.text : "";

  return `
    <section class="page-head plain-head organization-head">
      <div>
        <p class="eyebrow">组织 / ${escapeHtml(org.slug)}</p>
        <h1>${escapeHtml(org.name || org.slug)}</h1>
        <p>${escapeHtml(org.description || "组织说明可以稍后补上。")}</p>
      </div>
      <a class="soft-button" href="/orgs" data-link>返回组织</a>
    </section>

    <section class="organization-detail-layout">
      <div class="organization-main-stack">
        ${flash ? `<div class="form-message success">${escapeHtml(flash)}</div>` : ""}
        <section class="panel organization-member-panel">
          <div class="panel-head">
            <div>
              <p class="eyebrow">成员</p>
              <h2>${members.length} 名组织成员</h2>
            </div>
          </div>
          ${
            canManage
              ? `<form class="mini-form organization-member-form" data-invite-organization-member data-org="${escapeHtml(org.slug)}">
                  <label>
                    <span>用户名</span>
                    <input name="username" placeholder="已注册本地账号" required />
                  </label>
                  <label>
                    <span>角色</span>
                    <select name="role">
                      <option value="member">成员</option>
                      <option value="owner">Owner</option>
                    </select>
                  </label>
                  <div class="form-message" data-form-message></div>
                  <button class="primary-button" type="submit">发送邀请</button>
                </form>`
              : `<p class="permission-note">当前账号可以查看组织，但只有组织 owner 可以管理成员。</p>`
          }
          ${
            canManage && invitations.length
              ? `<div class="organization-invitation-list">
                  ${invitations.map((item) => renderOrganizationInvitationAdminRow(org, item)).join("")}
                </div>`
              : ""
          }
          <div class="organization-member-list">
            ${members.map((member) => renderOrganizationMemberRow(org, member, canManage, owners.length)).join("")}
          </div>
        </section>

        <section class="panel organization-team-panel">
          <div class="panel-head">
            <div>
              <p class="eyebrow">团队</p>
              <h2>${teams.length} 个团队</h2>
            </div>
          </div>
          ${
            canManage
              ? `<form class="mini-form organization-team-form" data-create-team data-org="${escapeHtml(org.slug)}">
                  <label>
                    <span>团队名称</span>
                    <input name="name" placeholder="例如：核心维护组" required />
                  </label>
                  <label>
                    <span>团队标识</span>
                    <input name="slug" placeholder="例如：core" pattern="[a-zA-Z0-9._-]+" />
                  </label>
                  <label>
                    <span>说明</span>
                    <input name="description" placeholder="团队职责" />
                  </label>
                  <div class="form-message" data-form-message></div>
                  <button class="primary-button" type="submit">创建团队</button>
                </form>`
              : `<p class="permission-note">当前账号不是组织 owner，只能查看团队和仓库授权。</p>`
          }
          <div class="organization-team-list">
            ${teams.length ? teams.map((team) => renderOrganizationTeamCard(org, members, team, canManage)).join("") : renderEmptyState("还没有团队", "创建团队后，可以把仓库授权给一组成员。")}
          </div>
        </section>
      </div>

      <aside class="settings-side organization-side">
        <section class="panel settings-panel">
          <p class="eyebrow">权限概览</p>
          <h2>${canManage ? "Owner 管理" : "成员视图"}</h2>
          <p>团队授权只影响仓库读取和 Git HTTP push；仓库设置、删除和 Webhook 仍然只允许仓库 owner 操作。</p>
          <div class="organization-stat-grid">
            <div><strong>${members.length}</strong><span>成员</span></div>
            <div><strong>${teams.length}</strong><span>团队</span></div>
            <div><strong>${owners.length}</strong><span>Owner</span></div>
          </div>
        </section>
        <section class="panel settings-panel">
          <p class="eyebrow">Owner</p>
          <h2>组织负责人</h2>
          <div class="assignee-list">
            ${owners.map((member) => `<span>${escapeHtml(member.username)}</span>`).join("") || "<span>暂无</span>"}
          </div>
        </section>
      </aside>
    </section>
  `;
}

function renderOrganizationMemberRow(org, member, canManage, ownerCount) {
  const isLastOwner = member.role === "owner" && ownerCount <= 1;
  return `
    <article class="organization-member-row">
      <div>
        <strong>${escapeHtml(member.username)}</strong>
        <span>${escapeHtml(organizationRoleLabel(member.role))} · 加入于 ${formatDate(member.createdAt)}</span>
      </div>
      <span class="status-pill ${member.role === "owner" ? "success" : "neutral"}">${escapeHtml(organizationRoleLabel(member.role))}</span>
      ${
        canManage
          ? `<button class="soft-button danger-text" type="button" data-remove-organization-member data-org="${escapeHtml(org.slug)}" data-username="${escapeHtml(member.username)}" ${isLastOwner ? "disabled" : ""}>移除</button>`
          : ""
      }
    </article>
  `;
}

function organizationInvitationStatusLabel(status) {
  if (status === "accepted") return "已接受";
  if (status === "declined") return "已拒绝";
  if (status === "canceled") return "已取消";
  return "待处理";
}

function renderOrganizationInvitationAdminRow(org, invitation) {
  return `
    <article class="collaborator-row organization-invitation-admin-row">
      <div>
        <strong>${escapeHtml(invitation.username)}</strong>
        <span>${escapeHtml(organizationRoleLabel(invitation.role))} · ${organizationInvitationStatusLabel(invitation.status)} · 邀请于 ${formatDate(invitation.createdAt)}</span>
      </div>
      ${
        invitation.status === "pending"
          ? `<button class="soft-button danger-text" type="button" data-cancel-organization-invitation data-org="${escapeHtml(org.slug)}" data-id="${escapeHtml(invitation.id)}">取消邀请</button>`
          : `<span class="status-pill">${organizationInvitationStatusLabel(invitation.status)}</span>`
      }
    </article>
  `;
}

function renderOrganizationTeamCard(org, orgMembers, team, canManage) {
  const members = team.members || [];
  const repositories = team.repositories || [];
  const teamMemberNames = new Set(members.map((member) => member.username.toLowerCase()));
  const memberCandidates = orgMembers.filter((member) => !teamMemberNames.has(member.username.toLowerCase()));
  const adminRepos = (state.data.repositories || []).filter((repo) => repo.canAdmin);

  return `
    <article class="organization-team-card">
      <div class="organization-team-head">
        <div>
          <h3>${escapeHtml(team.name || team.slug)}</h3>
          <p>${escapeHtml(team.description || "这个团队还没有说明。")}</p>
          <div class="organization-card-meta">
            <span>${escapeHtml(team.slug)}</span>
            <span>${members.length} 名成员</span>
            <span>${repositories.length} 个仓库授权</span>
          </div>
        </div>
        ${canManage ? `<button class="soft-button danger-text" type="button" data-delete-team data-org="${escapeHtml(org.slug)}" data-team="${escapeHtml(team.slug)}">删除团队</button>` : ""}
      </div>

      ${
        canManage
          ? `<div class="organization-team-actions">
              <form class="mini-form team-member-form" data-add-team-member data-org="${escapeHtml(org.slug)}" data-team="${escapeHtml(team.slug)}">
                <label>
                  <span>团队成员</span>
                  <select name="username" ${memberCandidates.length ? "" : "disabled"}>
                    ${
                      memberCandidates.length
                        ? memberCandidates.map((member) => `<option value="${escapeHtml(member.username)}">${escapeHtml(member.username)}</option>`).join("")
                        : `<option value="">组织成员都已在团队中</option>`
                    }
                  </select>
                </label>
                <div class="form-message" data-form-message></div>
                <button class="soft-button" type="submit" ${memberCandidates.length ? "" : "disabled"}>加入团队</button>
              </form>
              <form class="mini-form team-repo-form" data-grant-team-repo data-org="${escapeHtml(org.slug)}" data-team="${escapeHtml(team.slug)}">
                <label>
                  <span>仓库授权</span>
                  <select name="repoId" ${adminRepos.length ? "" : "disabled"}>
                    ${
                      adminRepos.length
                        ? adminRepos.map((repo) => `<option value="${escapeHtml(repo.id)}">${escapeHtml(repo.owner)}/${escapeHtml(repo.name)}</option>`).join("")
                        : `<option value="">没有可授权的仓库</option>`
                    }
                  </select>
                </label>
                <label>
                  <span>权限</span>
                  <select name="permission">
                    <option value="read">只读</option>
                    <option value="write">读写</option>
                  </select>
                </label>
                <div class="form-message" data-form-message></div>
                <button class="soft-button" type="submit" ${adminRepos.length ? "" : "disabled"}>保存授权</button>
              </form>
            </div>`
          : ""
      }

      <div class="organization-team-columns">
        <div>
          <h4>团队成员</h4>
          <div class="organization-mini-list">
            ${members.length ? members.map((member) => renderTeamMemberRow(org, team, member, canManage)).join("") : renderEmptyState("暂无成员", "先从组织成员中加入团队。")}
          </div>
        </div>
        <div>
          <h4>仓库授权</h4>
          <div class="organization-mini-list">
            ${repositories.length ? repositories.map((grant) => renderTeamRepositoryRow(org, team, grant, canManage)).join("") : renderEmptyState("暂无仓库授权", "团队没有仓库权限时，只能看到组织信息。")}
          </div>
        </div>
      </div>
    </article>
  `;
}

function renderTeamMemberRow(org, team, member, canManage) {
  return `
    <article class="organization-mini-row">
      <div>
        <strong>${escapeHtml(member.username)}</strong>
        <span>${formatDate(member.createdAt)}</span>
      </div>
      ${
        canManage
          ? `<button class="soft-button danger-text" type="button" data-remove-team-member data-org="${escapeHtml(org.slug)}" data-team="${escapeHtml(team.slug)}" data-username="${escapeHtml(member.username)}">移除</button>`
          : ""
      }
    </article>
  `;
}

function renderTeamRepositoryRow(org, team, grant, canManage) {
  const repo = grant.repo || {};
  const repoLabel = repo.owner && repo.name ? `${repo.owner}/${repo.name}` : grant.repoId;
  return `
    <article class="organization-mini-row">
      <div>
        <strong>${escapeHtml(repoLabel)}</strong>
        <span>${escapeHtml(teamPermissionLabel(grant.permission))} · ${grant.addedBy ? `由 ${escapeHtml(grant.addedBy)} 授权` : "团队授权"}</span>
      </div>
      <span class="status-pill ${grant.permission === "write" ? "success" : "neutral"}">${escapeHtml(teamPermissionLabel(grant.permission))}</span>
      ${
        canManage
          ? `<button class="soft-button danger-text" type="button" data-remove-team-repo data-org="${escapeHtml(org.slug)}" data-team="${escapeHtml(team.slug)}" data-repo-id="${escapeHtml(grant.repoId)}">移除</button>`
          : ""
      }
    </article>
  `;
}

function renderSecurityPage() {
  if (!state.auth.user) {
    return renderLoginRequired("登录后才能管理安全设置", "修改密码、管理 SSH 公钥和撤销会话都需要当前账号。");
  }

  ensureSecurityData();
  const data = state.security.data;
  if (state.security.loading && !data) return renderLoadingBlock("正在读取安全设置...");
  if (state.security.error) return renderEmptyState("安全设置读取失败", state.security.error);
  if (!data) return renderLoadingBlock("准备读取安全设置...");

  return `
    <section class="page-head plain-head">
      <div>
        <p class="eyebrow">账号安全</p>
        <h1>密码、SSH 公钥和登录会话</h1>
        <p>这里管理当前本地账号的基础安全设置。先保留密码、SSH 公钥和登录会话这几项最常用能力。</p>
      </div>
    </section>

    <section class="security-layout">
      <form class="panel repo-form security-panel" data-change-password>
        <div class="panel-head">
          <div>
            <p class="eyebrow">密码</p>
            <h2>修改密码</h2>
          </div>
        </div>
        <label>
          <span>当前密码</span>
          <input name="currentPassword" type="password" autocomplete="current-password" required />
        </label>
        <label>
          <span>新密码</span>
          <input name="newPassword" type="password" autocomplete="new-password" minlength="8" required />
          <small>至少 8 个字符。改完后，新登录和 Git Basic 密码会使用新密码。</small>
        </label>
        <div class="form-message" data-form-message></div>
        <button class="primary-button" type="submit">更新密码</button>
      </form>

      <section class="panel security-panel">
        <div class="panel-head">
          <div>
            <p class="eyebrow">SSH</p>
            <h2>公钥</h2>
          </div>
        </div>
        <form class="security-form" data-create-ssh-key>
          <label>
            <span>名称</span>
            <input name="name" placeholder="例如：MacBook Pro" />
          </label>
          <label>
            <span>公钥</span>
            <textarea name="publicKey" rows="4" placeholder="ssh-ed25519 AAAA... you@example.com"></textarea>
          </label>
          <div class="form-message" data-form-message></div>
          <button class="primary-button" type="submit">添加公钥</button>
        </form>
        <div class="security-list">
          ${(data.sshKeys || []).map(renderSshKeyRow).join("") || renderEmptyState("还没有 SSH 公钥", "先保存公钥；SSH Git 托管服务后续接入。")}
        </div>
      </section>

      <section class="panel security-panel security-wide">
        <div class="panel-head">
          <div>
            <p class="eyebrow">会话</p>
            <h2>登录会话</h2>
          </div>
        </div>
        <div class="security-list">
          ${(data.sessions || []).map(renderSessionRow).join("") || renderEmptyState("没有活跃会话", "重新登录后会在这里出现。")}
        </div>
      </section>

      <section class="panel security-panel security-wide">
        <div class="panel-head">
          <div>
            <p class="eyebrow">审计</p>
            <h2>账号操作日志</h2>
          </div>
        </div>
        ${renderAuditLogList(data.auditLogs || [], "还没有账号审计日志")}
      </section>
    </section>
  `;
}

function subscriptionPreferenceFilters() {
  const type = state.route.params.get("type") || "all";
  return {
    type: ["all", "issue", "pull"].includes(type) ? type : "all",
    page: Number(state.route.params.get("page") || "1") || 1,
    pageSize: Number(state.route.params.get("pageSize") || "20") || 20,
  };
}

function subscriptionPreferenceKey(filters) {
  return JSON.stringify(filters);
}

function subscriptionPreferencePath(filters = {}) {
  const params = new URLSearchParams();
  if (filters.type && filters.type !== "all") params.set("type", filters.type);
  if (filters.page && filters.page > 1) params.set("page", String(filters.page));
  if (filters.pageSize && filters.pageSize !== 20) params.set("pageSize", String(filters.pageSize));
  return `/settings/notifications${params.toString() ? `?${params}` : ""}`;
}

function subscriptionPreferenceApiPath(filters = {}) {
  const params = new URLSearchParams();
  if (filters.type && filters.type !== "all") params.set("type", filters.type);
  if (filters.page && filters.page > 1) params.set("page", String(filters.page));
  if (filters.pageSize && filters.pageSize !== 20) params.set("pageSize", String(filters.pageSize));
  return `/api/user/subscriptions${params.toString() ? `?${params}` : ""}`;
}

function renderNotificationSettingsPage() {
  if (!state.auth.user) {
    return renderLoginRequired("登录后才能管理通知偏好", "订阅列表会显示你关注的 Issue 和 PR。");
  }

  const filters = subscriptionPreferenceFilters();
  ensureSubscriptionPreferences(filters);
  ensureNotificationTypePreferences();
  ensureCollaboratorInvitations();
  ensureOrganizationInvitations();
  const payload = state.subscriptionPrefs.data || {};
  const subscriptions = payload.subscriptions || [];
  const counts = payload.counts || { all: 0, issue: 0, pull: 0 };
  const pagination = payload.pagination || { page: filters.page, pageSize: filters.pageSize, total: 0, totalPages: 1 };
  const notificationPreferencePayload = state.notificationTypePrefs.data || {};
  const notificationPreferences = notificationPreferencePayload.preferences || [];
  const participatingOnly = notificationPreferencePayload.participatingOnly || {
    key: "participating_only",
    label: "只接收我参与过的线程",
    description: "开启后会减少仓库 owner 自动订阅带来的提醒。",
    enabled: false,
  };
  const mutedRepositories = notificationPreferencePayload.mutedRepositories || [];
  const collaboratorInvitations = state.collaboratorInvitations.data?.invitations || [];
  const organizationInvitations = state.organizationInvitations.data?.invitations || [];

  return `
    <section class="page-head plain-head">
      <div>
        <p class="eyebrow">通知偏好</p>
        <h1>我的订阅列表</h1>
        <p>集中管理你订阅的 Issue 和合并请求。取消后，后续自动订阅不会悄悄恢复。</p>
      </div>
    </section>

    <section class="notification-layout subscription-preferences-layout">
      <aside class="filter-panel notification-filter">
        <div class="notification-count-box">
          ${icon("bell")}
          <div>
            <strong>${counts.all || 0}</strong>
            <span>当前订阅</span>
          </div>
        </div>
        <nav class="notification-tabs" aria-label="订阅类型筛选">
          ${[
            ["all", `全部 ${counts.all || 0}`],
            ["issue", `Issue ${counts.issue || 0}`],
            ["pull", `PR ${counts.pull || 0}`],
          ]
            .map(([type, label]) => {
              const href = subscriptionPreferencePath({ ...filters, type, page: 1 });
              return `<a class="${filters.type === type ? "active" : ""}" href="${href}" data-link>${label}</a>`;
            })
            .join("")}
        </nav>
        <a class="soft-button" href="/notifications" data-link>${icon("bell")}<span>返回通知中心</span></a>
        <a class="soft-button" href="/settings/security" data-link>账号安全</a>
      </aside>

      <div class="notification-settings-stack">
        <section class="panel notification-type-panel">
          <div class="panel-head">
            <div>
              <p class="eyebrow">类型</p>
              <h2>通知类型</h2>
            </div>
          </div>
          ${state.notificationTypePrefs.loading && !state.notificationTypePrefs.data ? renderLoadingBlock("正在读取通知类型...") : ""}
          ${state.notificationTypePrefs.error ? renderEmptyState("通知类型读取失败", state.notificationTypePrefs.error) : ""}
          ${state.notificationTypePrefs.data ? renderNotificationTypePreferenceForm(notificationPreferences, participatingOnly) : ""}
        </section>

        <section class="panel repository-mute-panel">
          <div class="panel-head">
            <div>
              <p class="eyebrow">静默</p>
              <h2>静默仓库</h2>
            </div>
          </div>
          ${state.notificationTypePrefs.loading && !state.notificationTypePrefs.data ? renderLoadingBlock("正在读取静默仓库...") : ""}
          ${state.notificationTypePrefs.data ? renderRepositoryMutePanel(mutedRepositories) : ""}
        </section>

        <section class="panel collaborator-invitations-panel">
          <div class="panel-head">
            <div>
              <p class="eyebrow">协作</p>
              <h2>仓库协作邀请</h2>
            </div>
          </div>
          ${state.collaboratorInvitations.loading && !state.collaboratorInvitations.data ? renderLoadingBlock("正在读取协作邀请...") : ""}
          ${state.collaboratorInvitations.error ? renderEmptyState("协作邀请读取失败", state.collaboratorInvitations.error) : ""}
          ${state.collaboratorInvitations.data ? renderCollaboratorInvitationPanel(collaboratorInvitations) : ""}
        </section>

        <section class="panel collaborator-invitations-panel">
          <div class="panel-head">
            <div>
              <p class="eyebrow">组织</p>
              <h2>组织邀请</h2>
            </div>
          </div>
          ${state.organizationInvitations.loading && !state.organizationInvitations.data ? renderLoadingBlock("正在读取组织邀请...") : ""}
          ${state.organizationInvitations.error ? renderEmptyState("组织邀请读取失败", state.organizationInvitations.error) : ""}
          ${state.organizationInvitations.data ? renderOrganizationInvitationPanel(organizationInvitations) : ""}
        </section>

        <section class="panel subscription-preferences-panel">
          <div class="panel-head">
            <div>
              <p class="eyebrow">订阅</p>
              <h2>${pagination.total || 0} 个关注对象</h2>
            </div>
          </div>
          ${state.subscriptionPrefs.loading && !state.subscriptionPrefs.data ? renderLoadingBlock("正在读取订阅列表...") : ""}
          ${state.subscriptionPrefs.error ? renderEmptyState("订阅列表读取失败", state.subscriptionPrefs.error) : ""}
          ${state.subscriptionPrefs.data ? renderSubscriptionPreferenceList(subscriptions, filters, pagination) : ""}
        </section>
      </div>
    </section>
  `;
}

function renderNotificationTypePreferenceForm(preferences, participatingOnly) {
  if (!preferences.length) {
    return renderEmptyState("还没有通知类型", "刷新后再试一次。");
  }

  return `
    <form class="notification-type-form" data-update-notification-preferences>
      <label class="notification-scope-row">
        <input type="checkbox" name="participatingOnly" value="1" ${participatingOnly.enabled ? "checked" : ""} />
        <span>
          <strong>${escapeHtml(participatingOnly.label)}</strong>
          <small>${escapeHtml(participatingOnly.description)}</small>
        </span>
      </label>
      <div class="notification-type-grid">
        ${preferences
          .map(
            (preference) => `
              <label class="notification-type-row">
                <input type="checkbox" name="preference" value="${escapeHtml(preference.key)}" ${preference.enabled ? "checked" : ""} />
                <span>
                  <strong>${escapeHtml(preference.label)}</strong>
                  <small>${escapeHtml(preference.description)}</small>
                </span>
              </label>
            `
          )
          .join("")}
      </div>
      <div class="form-actions">
        <button class="primary-button" type="submit">保存通知类型</button>
      </div>
      <div class="form-message" data-form-message></div>
    </form>
  `;
}

function renderRepositoryMutePanel(mutedRepositories) {
  const mutedIds = new Set(mutedRepositories.map((item) => item.repoId));
  const candidates = (state.data.repositories || []).filter((repo) => !mutedIds.has(repo.id));
  return `
    <form class="repository-mute-form" data-mute-repository-notifications>
      <label>
        <span>选择仓库</span>
        <select name="repoId" ${candidates.length ? "" : "disabled"}>
          ${
            candidates.length
              ? candidates
                  .map((repo) => `<option value="${escapeHtml(repo.id)}">${escapeHtml(repo.owner)}/${escapeHtml(repo.name)}</option>`)
                  .join("")
              : `<option value="">没有可静默的仓库</option>`
          }
        </select>
      </label>
      <button class="soft-button" type="submit" ${candidates.length ? "" : "disabled"}>静默仓库</button>
      <div class="form-message" data-form-message></div>
    </form>
    ${
      mutedRepositories.length
        ? `<div class="muted-repo-list">
            ${mutedRepositories
              .map(
                (item) => `
                  <article class="muted-repo-row">
                    <div>
                      <strong>${escapeHtml(item.repo.owner)}/${escapeHtml(item.repo.name)}</strong>
                      <span>${escapeHtml(item.repo.visibility === "private" ? "私有仓库" : "公开仓库")} · 静默于 ${formatDate(item.mutedAt)}</span>
                    </div>
                    <button class="soft-button" type="button" data-unmute-repository-notifications data-repo-id="${escapeHtml(item.repoId)}">取消静默</button>
                  </article>
                `
              )
              .join("")}
          </div>`
        : renderEmptyState("还没有静默仓库", "静默后，该仓库里的 Issue / PR 事件不会再进入你的通知中心。")
    }
  `;
}

function renderCollaboratorInvitationPanel(invitations) {
  if (!invitations.length) {
    return renderEmptyState("没有待处理的协作邀请", "仓库 owner 邀请你协作后，会在这里接受或拒绝。");
  }
  return `
    <div class="collaborator-invitation-list">
      ${invitations.map(renderCollaboratorInvitationRow).join("")}
    </div>
  `;
}

function renderCollaboratorInvitationRow(invitation) {
  const repo = invitation.repo || {};
  const permission = invitation.permission === "write" ? "读写" : "只读";
  return `
    <article class="collaborator-invitation-row">
      <div>
        <strong>${escapeHtml(repo.owner || "")}/${escapeHtml(repo.name || "")}</strong>
        <span>${escapeHtml(invitation.invitedBy)} 邀请你以 ${permission} 权限协作 · ${formatDate(invitation.createdAt)}</span>
      </div>
      <div class="row-actions">
        <button class="primary-button" type="button" data-respond-collaborator-invitation data-id="${escapeHtml(invitation.id)}" data-action="accept">接受</button>
        <button class="soft-button danger-text" type="button" data-respond-collaborator-invitation data-id="${escapeHtml(invitation.id)}" data-action="decline">拒绝</button>
      </div>
    </article>
  `;
}

function renderOrganizationInvitationPanel(invitations) {
  if (!invitations.length) {
    return renderEmptyState("没有待处理的组织邀请", "组织 owner 邀请你加入后，会在这里接受或拒绝。");
  }
  return `
    <div class="collaborator-invitation-list">
      ${invitations.map(renderOrganizationInvitationRow).join("")}
    </div>
  `;
}

function renderOrganizationInvitationRow(invitation) {
  const org = invitation.organization || {};
  return `
    <article class="collaborator-invitation-row">
      <div>
        <strong>${escapeHtml(org.name || org.slug || "未知组织")}</strong>
        <span>${escapeHtml(invitation.invitedBy)} 邀请你以 ${escapeHtml(organizationRoleLabel(invitation.role))} 身份加入 · ${formatDate(invitation.createdAt)}</span>
      </div>
      <div class="row-actions">
        <button class="primary-button" type="button" data-respond-organization-invitation data-id="${escapeHtml(invitation.id)}" data-action="accept">接受</button>
        <button class="soft-button danger-text" type="button" data-respond-organization-invitation data-id="${escapeHtml(invitation.id)}" data-action="decline">拒绝</button>
      </div>
    </article>
  `;
}

function renderSubscriptionPreferenceList(subscriptions, filters, pagination) {
  if (!subscriptions.length) {
    return renderEmptyState("还没有订阅", "你手动订阅或参与 Issue / PR 后，会在这里集中管理。");
  }

  return `
    <form class="subscription-preference-form" data-unsubscribe-selected-subscriptions>
      <div class="subscription-pref-toolbar">
        <span>勾选后可以批量取消订阅</span>
        <button class="soft-button danger-text" type="submit">取消选中订阅</button>
      </div>
      <div class="subscription-pref-list">
        ${subscriptions.map(renderSubscriptionPreferenceRow).join("")}
      </div>
      <div class="form-message" data-form-message></div>
    </form>
    ${renderSubscriptionPreferencePagination(filters, pagination)}
  `;
}

function renderSubscriptionPreferenceRow(item) {
  const typeLabel = item.type === "pull" ? "PR" : "Issue";
  const statusLabel = item.status === "open" ? "开放" : item.status === "merged" ? "已合并" : "已关闭";
  const branchText = item.type === "pull" && item.baseBranch ? `${item.headBranch} → ${item.baseBranch}` : "";
  const value = `${item.type}:${item.subjectId}`;
  return `
    <article class="subscription-pref-row">
      <label class="subscription-check">
        <input type="checkbox" name="subscription" value="${escapeHtml(value)}" />
      </label>
      <div class="subscription-pref-main">
        <div class="subscription-pref-title">
          <span>${escapeHtml(typeLabel)} #${item.number}</span>
          <a href="${escapeHtml(item.url)}" data-link>${escapeHtml(item.title)}</a>
        </div>
        <p>
          <a href="/${encodeURIComponent(item.repo.owner)}/${encodeURIComponent(item.repo.name)}" data-link>${escapeHtml(item.repo.owner)}/${escapeHtml(item.repo.name)}</a>
          · ${escapeHtml(statusLabel)}
          · ${escapeHtml(subscriptionReasonLabel(item.reason))}
          · 更新于 ${formatDate(item.updatedAt)}
          ${branchText ? ` · ${escapeHtml(branchText)}` : ""}
        </p>
      </div>
      <button class="soft-button danger-text" type="button" data-unsubscribe-user-subscription data-kind="${escapeHtml(item.type)}" data-subject-id="${escapeHtml(item.subjectId)}">取消订阅</button>
    </article>
  `;
}

function renderSubscriptionPreferencePagination(filters, pagination) {
  if (!pagination || pagination.totalPages <= 1) return "";
  const current = pagination.page || 1;
  const totalPages = pagination.totalPages || 1;
  const linkFor = (page) => subscriptionPreferencePath({ ...filters, page });
  return `
    <nav class="pagination-bar" aria-label="订阅分页">
      <a class="soft-button ${current <= 1 ? "disabled" : ""}" href="${current <= 1 ? "#" : linkFor(current - 1)}" ${current <= 1 ? "" : "data-link"}>上一页</a>
      <span>第 ${current} / ${totalPages} 页</span>
      <a class="soft-button ${current >= totalPages ? "disabled" : ""}" href="${current >= totalPages ? "#" : linkFor(current + 1)}" ${current >= totalPages ? "" : "data-link"}>下一页</a>
    </nav>
  `;
}

function notificationFilters() {
  const params = state.route.params;
  const status = params.get("status") || "all";
  const box = params.get("box") || "inbox";
  return {
    box: ["inbox", "archived", "all"].includes(box) ? box : "inbox",
    status: ["all", "unread", "read"].includes(status) ? status : "all",
    q: (params.get("q") || "").trim(),
    type: (params.get("type") || "").trim(),
    repoId: (params.get("repoId") || "").trim(),
    page: Number(params.get("page") || "1") || 1,
    pageSize: Number(params.get("pageSize") || "20") || 20,
  };
}

function notificationListKey(filters) {
  return JSON.stringify(filters);
}

function notificationPath(filters = {}) {
  const params = new URLSearchParams();
  if (filters.box && filters.box !== "inbox") params.set("box", filters.box);
  if (filters.status && filters.status !== "all") params.set("status", filters.status);
  if (filters.q) params.set("q", filters.q);
  if (filters.type) params.set("type", filters.type);
  if (filters.repoId) params.set("repoId", filters.repoId);
  if (filters.page && filters.page > 1) params.set("page", String(filters.page));
  if (filters.pageSize && filters.pageSize !== 20) params.set("pageSize", String(filters.pageSize));
  return `/notifications${params.toString() ? `?${params}` : ""}`;
}

function notificationApiPath(filters = {}) {
  const params = new URLSearchParams();
  if (filters.box && filters.box !== "inbox") params.set("box", filters.box);
  if (filters.status && filters.status !== "all") params.set("status", filters.status);
  if (filters.q) params.set("q", filters.q);
  if (filters.type) params.set("type", filters.type);
  if (filters.repoId) params.set("repoId", filters.repoId);
  if (filters.page && filters.page > 1) params.set("page", String(filters.page));
  if (filters.pageSize && filters.pageSize !== 20) params.set("pageSize", String(filters.pageSize));
  return `/api/notifications${params.toString() ? `?${params}` : ""}`;
}

function notificationBulkApiPath(filters = {}) {
  return notificationApiPath(filters).replace("/api/notifications", "/api/notifications/bulk");
}

function notificationBoxLabel(box) {
  const labels = {
    inbox: "收件箱",
    archived: "归档",
    all: "全部通知",
  };
  return labels[box] || labels.inbox;
}

function renderNotificationsPage() {
  if (!state.auth.user) {
    return renderLoginRequired("登录后才能查看通知", "通知中心会显示 Issue、PR、评论和 @ 提及提醒。");
  }

  const filters = notificationFilters();
  ensureNotificationList(filters);
  const payload = state.notifications.data || {};
  const notifications = payload.notifications || [];
  const pagination = payload.pagination || { page: filters.page, pageSize: filters.pageSize, total: 0, totalPages: 1 };
  const unreadCount = state.notifications.unreadCount || payload.unreadCount || 0;
  const counts = payload.counts || {};
  const repoOptions = (state.data.repositories || [])
    .map((repo) => {
      const label = `${repo.owner}/${repo.name}`;
      return `<option value="${escapeHtml(repo.id)}" ${filters.repoId === repo.id ? "selected" : ""}>${escapeHtml(label)}</option>`;
    })
    .join("");

  return `
    <section class="page-head plain-head">
      <div>
        <p class="eyebrow">通知中心</p>
        <h1>与你有关的协作提醒</h1>
        <p>这里会收拢 Issue、PR、评论和 @ 提及。当前先接入通知收件箱，真实事件触发会在下一小节继续补。</p>
      </div>
    </section>

    <section class="notification-layout">
      <aside class="filter-panel notification-filter">
        <div class="notification-count-box">
          ${icon("bell")}
          <div>
            <strong>${unreadCount}</strong>
            <span>未读通知</span>
          </div>
        </div>
        <nav class="notification-tabs" aria-label="通知盒子筛选">
          ${[
            ["inbox", `收件箱 ${counts.inbox ?? ""}`],
            ["archived", `归档 ${counts.archived ?? ""}`],
            ["all", `全部 ${counts.all ?? ""}`],
          ]
            .map(([box, label]) => {
              const href = notificationPath({ ...filters, box, page: 1 });
              return `<a class="${filters.box === box ? "active" : ""}" href="${href}" data-link>${label}</a>`;
            })
            .join("")}
        </nav>
        <nav class="notification-tabs" aria-label="通知状态筛选">
          ${[
            ["all", "全部"],
            ["unread", "未读"],
            ["read", "已读"],
          ]
            .map(([status, label]) => {
              const href = notificationPath({ ...filters, status, page: 1 });
              return `<a class="${filters.status === status ? "active" : ""}" href="${href}" data-link>${label}</a>`;
            })
            .join("")}
        </nav>
        <form class="stacked-form" data-notification-filter>
          <label>
            <span>搜索通知</span>
            <input name="q" value="${escapeHtml(filters.q)}" placeholder="标题、正文或类型" />
          </label>
          <label>
            <span>类型</span>
            <input name="type" value="${escapeHtml(filters.type)}" placeholder="例如 issue.comment" />
          </label>
          <label>
            <span>仓库</span>
            <select name="repoId">
              <option value="">全部仓库</option>
              ${repoOptions}
            </select>
          </label>
          <input type="hidden" name="box" value="${escapeHtml(filters.box)}" />
          <input type="hidden" name="status" value="${escapeHtml(filters.status)}" />
          <button class="primary-button" type="submit">${icon("search")}筛选</button>
        </form>
        <a class="soft-button" href="/settings/notifications" data-link>${icon("bell")}<span>通知偏好</span></a>
      </aside>

      <section class="panel notification-panel">
        <div class="panel-head">
          <div>
            <p class="eyebrow">${notificationBoxLabel(filters.box)}</p>
            <h2>${pagination.total || 0} 条通知</h2>
          </div>
          <button class="soft-button" type="button" data-mark-all-notifications-read ${unreadCount ? "" : "disabled"}>全部已读</button>
        </div>
        ${state.notifications.loading && !state.notifications.data ? renderLoadingBlock("正在读取通知...") : ""}
        ${state.notifications.error ? renderEmptyState("通知读取失败", state.notifications.error) : ""}
        ${state.notifications.data ? renderNotificationList(notifications, filters) : ""}
        ${state.notifications.data ? renderNotificationPagination(filters, pagination) : ""}
      </section>
    </section>
  `;
}

function renderNotificationList(notifications, filters = {}) {
  if (!notifications.length) {
    return renderEmptyState(
      "暂无通知",
      "Issue、PR、评论和 @ 提及会在这里收拢。",
      `<a class="soft-button" href="/settings/notifications" data-link>${icon("bell")}通知偏好</a>`
    );
  }
  const canArchive = filters.box !== "archived";
  return `
    <form class="notification-bulk-form" data-bulk-notifications>
      <div class="notification-bulk-bar">
        <span>选择通知后批量处理</span>
        <div>
          <button class="soft-button" type="submit" name="action" value="read">标为已读</button>
          ${canArchive ? `<button class="soft-button" type="submit" name="action" value="archive">归档</button>` : ""}
          <button class="soft-button danger-text" type="submit" name="action" value="delete">删除</button>
        </div>
      </div>
      <div class="notification-list">${notifications.map(renderNotificationRow).join("")}</div>
    </form>
  `;
}

function renderNotificationRow(notification) {
  const unread = !notification.isRead;
  const href = notification.url || "/notifications";
  const meta = [
    notificationTypeLabel(notification.type),
    notification.subjectType ? notification.subjectType : "",
    notification.subjectNumber ? `#${notification.subjectNumber}` : "",
    notification.actor ? `来自 ${notification.actor}` : "",
    formatDate(notification.createdAt),
  ].filter(Boolean);

  return `
    <article class="notification-row ${unread ? "unread" : ""} ${notification.archivedAt ? "archived" : ""}">
      <label class="notification-select" aria-label="选择通知">
        <input type="checkbox" name="notificationId" value="${escapeHtml(notification.id)}" />
      </label>
      <div class="notification-dot" aria-hidden="true"></div>
      <div class="notification-main">
        <a href="${escapeHtml(href)}" data-link>${escapeHtml(notification.title)}</a>
        ${notification.body ? `<p>${escapeHtml(notification.body)}</p>` : ""}
        <div class="notification-meta">
          ${meta.map((item) => `<span>${escapeHtml(item)}</span>`).join("")}
        </div>
      </div>
      <div class="notification-actions">
        ${unread ? `<button class="soft-button" type="button" data-notification-action="read" data-notification-id="${escapeHtml(notification.id)}">标为已读</button>` : `<span>已读</span>`}
        ${notification.archivedAt ? `<span>已归档</span>` : `<button class="soft-button" type="button" data-notification-action="archive" data-notification-id="${escapeHtml(notification.id)}">归档</button>`}
        <button class="soft-button danger-text" type="button" data-notification-action="delete" data-notification-id="${escapeHtml(notification.id)}">删除</button>
      </div>
    </article>
  `;
}

function notificationTypeLabel(type) {
  const labels = {
    "issue.opened": "新建 Issue",
    "issue.comment": "Issue 评论",
    "issue.closed": "Issue 关闭",
    "issue.open": "Issue 重开",
    "issue.mention": "@ 提及",
    "pull.opened": "新建 PR",
    "pull.comment": "PR 评论",
    "pull.line_comment": "PR 行评论",
    "pull.review": "PR 审阅",
    "pull.merged": "PR 合并",
    "pull.mention": "@ 提及",
    "collaborator.invited": "协作邀请",
    "collaborator.accepted": "接受邀请",
    "collaborator.declined": "拒绝邀请",
    "organization.invited": "组织邀请",
    "organization.accepted": "接受组织邀请",
    "organization.declined": "拒绝组织邀请",
    "system.smoke": "系统通知",
  };
  return labels[type] || type || "通知";
}

function renderNotificationPagination(filters, pagination) {
  if (!pagination || pagination.totalPages <= 1) return "";
  const current = pagination.page || 1;
  const totalPages = pagination.totalPages || 1;
  const linkFor = (page) => notificationPath({ ...filters, page });
  return `
    <nav class="pagination-bar" aria-label="通知分页">
      <a class="soft-button ${current <= 1 ? "disabled" : ""}" href="${current <= 1 ? "#" : linkFor(current - 1)}" ${current <= 1 ? "" : "data-link"}>上一页</a>
      <span>第 ${current} / ${totalPages} 页</span>
      <a class="soft-button ${current >= totalPages ? "disabled" : ""}" href="${current >= totalPages ? "#" : linkFor(current + 1)}" ${current >= totalPages ? "" : "data-link"}>下一页</a>
    </nav>
  `;
}

function renderSshKeyRow(key) {
  return `
    <article class="security-row">
      <div>
        <strong>${escapeHtml(key.name)}</strong>
        <span>${escapeHtml(key.fingerprint)} · 创建于 ${formatDate(key.createdAt)}</span>
      </div>
      <button class="soft-button danger-text" type="button" data-revoke-ssh-key="${escapeHtml(key.id)}">撤销</button>
    </article>
  `;
}

function renderSessionRow(session) {
  return `
    <article class="security-row">
      <div>
        <strong>${session.current ? "当前会话" : "登录会话"}</strong>
        <span>${escapeHtml(session.userAgent)} · 最近使用 ${formatDate(session.lastSeenAt || session.createdAt)} · 到期 ${formatDate(session.expiresAt)}</span>
      </div>
      <button class="soft-button danger-text" type="button" data-revoke-session="${escapeHtml(session.id)}">${session.current ? "退出此会话" : "撤销"}</button>
    </article>
  `;
}

function auditActionLabel(action) {
  return {
    "account.register": "注册账号",
    "account.login": "登录成功",
    "account.login_failed": "登录失败",
    "account.logout": "退出登录",
    "account.password_changed": "修改密码",
    "token.created": "创建访问凭据",
    "token.revoked": "撤销访问凭据",
    "session.revoked": "撤销会话",
    "repository.created": "创建仓库",
    "repository.deleted": "删除仓库",
    "repository.settings_updated": "修改仓库设置",
    "repository.starred": "星标仓库",
    "collaborator.upserted": "更新协作者",
    "collaborator.removed": "移除协作者",
    "collaborator.invited": "邀请协作者",
    "collaborator.invitation_accepted": "接受协作邀请",
    "collaborator.invitation_declined": "拒绝协作邀请",
    "collaborator.invitation_canceled": "取消协作邀请",
    "organization.created": "创建组织",
    "organization.invited": "邀请组织成员",
    "organization.invitation_accepted": "接受组织邀请",
    "organization.invitation_declined": "拒绝组织邀请",
    "organization.invitation_canceled": "取消组织邀请",
    "organization.member_upserted": "添加组织成员",
    "organization.member_removed": "移除组织成员",
    "team.created": "创建团队",
    "team.deleted": "删除团队",
    "team.member_added": "添加团队成员",
    "team.member_removed": "移除团队成员",
    "team.repository_granted": "授权团队仓库",
    "team.repository_removed": "移除团队仓库授权",
    "webhook.created": "创建 Webhook",
    "webhook.updated": "修改 Webhook",
    "webhook.deleted": "删除 Webhook",
    "git.read": "Git 读取",
    "git.read_denied": "Git 读取失败",
    "git.push": "Git push",
    "git.push_denied": "Git push 失败",
    "git.ref_updated": "Git 引用变更",
  }[action] || action;
}

function renderAuditLogList(logs = [], emptyTitle = "暂无审计日志") {
  if (!logs.length) {
    return renderEmptyState(emptyTitle, "关键账号、权限和 Git 操作发生后会记录在这里。");
  }
  return `
    <div class="audit-log-list">
      ${logs.map(renderAuditLogRow).join("")}
    </div>
  `;
}

function renderAuditLogRow(log) {
  const target = log.targetName || log.targetType || log.scope;
  return `
    <article class="audit-log-row">
      <div>
        <strong>${escapeHtml(auditActionLabel(log.action))}</strong>
        <span>${escapeHtml(log.actor || "anonymous")} 路 ${escapeHtml(target || "平台")} 路 ${formatDate(log.createdAt)}</span>
        ${log.detail ? `<p>${escapeHtml(log.detail)}</p>` : ""}
      </div>
      <em>${escapeHtml(log.scope || "system")}</em>
    </article>
  `;
}

function renderLoginRequired(title, text) {
  const redirect = encodeURIComponent(`${location.pathname}${location.search}`);
  return `
    <section class="auth-panel">
      <img src="/assets/paw-logo.jpg" alt="爪栈" />
      <h1>${escapeHtml(title)}</h1>
      <p>${escapeHtml(text)}</p>
      <a class="primary-button" href="/login?redirect=${redirect}" data-link>去登录</a>
    </section>
  `;
}

function renderPermissionDenied(title, text) {
  return `
    <section class="auth-panel">
      <img src="/assets/paw-logo.jpg" alt="爪栈" />
      <h1>${escapeHtml(title)}</h1>
      <p>${escapeHtml(text)}</p>
      <a class="primary-button" href="/home" data-link>回到工作台</a>
    </section>
  `;
}

function renderFeature(title, text) {
  return `
    <article class="feature-tile">
      <h3>${escapeHtml(title)}</h3>
      <p>${escapeHtml(text)}</p>
    </article>
  `;
}

function shortCommitHash(hash) {
  return String(hash || "").slice(0, 7);
}

function formatBytes(value) {
  const bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function languageFromPath(fileName = "") {
  const ext = String(fileName).split(".").pop().toLowerCase();
  return {
    js: "javascript",
    jsx: "javascript",
    ts: "javascript",
    tsx: "javascript",
    cjs: "javascript",
    mjs: "javascript",
    py: "python",
    md: "markdown",
    json: "json",
    css: "css",
    html: "html",
  }[ext] || "plain";
}

function highlightCode(content, fileName = "") {
  const language = languageFromPath(fileName);
  let html = escapeHtml(content || "");
  const holds = [];
  const hold = (pattern, className) => {
    html = html.replace(pattern, (match) => {
      const token = `@@ZHUA${holds.length}@@`;
      holds.push(`<span class="${className}">${match}</span>`);
      return token;
    });
  };

  if (language === "javascript") {
    hold(/(\/\/.*)$/gm, "syntax-comment");
    hold(/(&quot;[^&\n]*?&quot;|'[^'\n]*'|`[^`\n]*`)/g, "syntax-string");
    html = html.replace(/\b(const|let|var|function|return|if|else|for|while|class|new|async|await|try|catch|throw|import|export|from|require|module|true|false|null|undefined)\b/g, '<span class="syntax-keyword">$1</span>');
  } else if (language === "python") {
    hold(/(#.*)$/gm, "syntax-comment");
    hold(/(&quot;[^&\n]*?&quot;|'[^'\n]*')/g, "syntax-string");
    html = html.replace(/\b(def|return|if|elif|else|for|while|class|import|from|as|try|except|raise|with|lambda|True|False|None)\b/g, '<span class="syntax-keyword">$1</span>');
  } else if (language === "json") {
    hold(/(&quot;[^&\n]*?&quot;)/g, "syntax-string");
    html = html.replace(/\b(true|false|null)\b/g, '<span class="syntax-keyword">$1</span>');
  } else if (language === "css") {
    hold(/(\/\*[\s\S]*?\*\/)/g, "syntax-comment");
    html = html.replace(/([.#]?[a-zA-Z][\w-]*)(?=\s*\{)/g, '<span class="syntax-keyword">$1</span>');
  }

  return html.replace(/@@ZHUA(\d+)@@/g, (_, index) => holds[Number(index)] || "");
}

function renderInlineMarkdown(text) {
  let html = escapeHtml(text || "");
  html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
  html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+|\/[^)\s#]+[^)\s]*|#[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>');
  return html;
}

function renderMarkdown(content) {
  const lines = String(content || "").split(/\r?\n/);
  const html = [];
  let paragraph = [];
  let list = [];
  let code = null;

  const flushParagraph = () => {
    if (!paragraph.length) return;
    html.push(`<p>${renderInlineMarkdown(paragraph.join(" "))}</p>`);
    paragraph = [];
  };
  const flushList = () => {
    if (!list.length) return;
    html.push(`<ul>${list.map((item) => `<li>${renderInlineMarkdown(item)}</li>`).join("")}</ul>`);
    list = [];
  };

  for (const line of lines) {
    const fence = line.match(/^```(\w+)?\s*$/);
    if (fence) {
      if (code) {
        html.push(`<pre><code>${highlightCode(code.lines.join("\n"), `file.${code.language || "txt"}`)}</code></pre>`);
        code = null;
      } else {
        flushParagraph();
        flushList();
        code = { language: fence[1] || "", lines: [] };
      }
      continue;
    }
    if (code) {
      code.lines.push(line);
      continue;
    }
    if (!line.trim()) {
      flushParagraph();
      flushList();
      continue;
    }
    const heading = line.match(/^(#{1,4})\s+(.+)$/);
    if (heading) {
      flushParagraph();
      flushList();
      html.push(`<h${heading[1].length}>${renderInlineMarkdown(heading[2])}</h${heading[1].length}>`);
      continue;
    }
    const bullet = line.match(/^\s*[-*]\s+(.+)$/);
    if (bullet) {
      flushParagraph();
      list.push(bullet[1]);
      continue;
    }
    paragraph.push(line.trim());
  }
  flushParagraph();
  flushList();
  if (code) html.push(`<pre><code>${highlightCode(code.lines.join("\n"), `file.${code.language || "txt"}`)}</code></pre>`);
  return html.join("");
}

function normalizeDiffPath(value) {
  return String(value || "")
    .replace(/^"?[ab]\//, "")
    .replace(/^"|"$/g, "")
    .trim();
}

function diffLineCommentKey(filePath, side, line) {
  return `${normalizeDiffPath(filePath)}::${side}::${Number(line) || 0}`;
}

function groupDiffLineComments(comments = []) {
  const groups = new Map();
  for (const comment of comments || []) {
    const side = comment.side === "left" ? "left" : "right";
    const line = side === "left" ? comment.oldLine : comment.newLine;
    const key = diffLineCommentKey(comment.filePath, side, line);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(comment);
  }
  return groups;
}

function renderInlineDiffComments(comments) {
  return comments
    .map(
      (comment) => {
        const deleted = Boolean(comment.deletedAt);
        const edited = !deleted && comment.updatedAt && comment.updatedAt !== comment.createdAt;
        return `
        <article class="diff-inline-comment ${deleted ? "is-deleted" : ""}" id="line-comment-${escapeHtml(comment.id)}">
          <strong>${escapeHtml(comment.author)}</strong>
          <span>${escapeHtml(comment.side === "left" ? "旧版本" : "新版本")} · ${formatDate(comment.createdAt)}${edited ? ` · 编辑于 ${formatDate(comment.updatedAt)}` : ""}${deleted ? ` · 删除于 ${formatDate(comment.deletedAt)}` : ""}</span>
          <p>${deleted ? "这条行评论已删除。" : escapeHtml(comment.body).replace(/\n/g, "<br />")}</p>
        </article>
      `;
      }
    )
    .join("");
}

function renderDiff(diff, options = {}) {
  const lines = String(diff || "").split(/\r?\n/);
  const commentGroups = groupDiffLineComments(options.lineComments || []);
  let currentFile = "";
  let oldLine = 0;
  let newLine = 0;
  const html = [];

  for (const line of lines) {
    const diffGit = line.match(/^diff --git a\/(.+) b\/(.+)$/);
    if (diffGit) currentFile = normalizeDiffPath(diffGit[2] || diffGit[1]);

    if (line.startsWith("+++ ") && !line.includes("/dev/null")) {
      currentFile = normalizeDiffPath(line.slice(4));
    }

    const hunk = line.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    if (hunk) {
      oldLine = Number(hunk[1]);
      newLine = Number(hunk[2]);
    }

    const className = line.startsWith("+++") || line.startsWith("---")
        ? "diff-file"
        : line.startsWith("diff --git")
          ? "diff-boundary"
        : line.startsWith("@@")
          ? "diff-hunk"
          : line.startsWith("+")
            ? "diff-add"
            : line.startsWith("-")
              ? "diff-del"
              : "diff-line";

    let oldForLine = 0;
    let newForLine = 0;
    const inHunk = oldLine > 0 || newLine > 0;
    if (inHunk && !line.startsWith("+++") && !line.startsWith("---") && !line.startsWith("@@") && !line.startsWith("\\")) {
      if (line.startsWith("+")) {
        newForLine = newLine;
        newLine += 1;
      } else if (line.startsWith("-")) {
        oldForLine = oldLine;
        oldLine += 1;
      } else {
        oldForLine = oldLine;
        newForLine = newLine;
        oldLine += 1;
        newLine += 1;
      }
    }

    const dataAttrs = [
      currentFile ? `data-file="${escapeHtml(currentFile)}"` : "",
      oldForLine ? `data-old-line="${oldForLine}"` : "",
      newForLine ? `data-new-line="${newForLine}"` : "",
    ]
      .filter(Boolean)
      .join(" ");
    html.push(`<div class="${className}" ${dataAttrs}><code>${escapeHtml(line || " ")}</code></div>`);

    if (currentFile) {
      const inlineComments = [
        ...(oldForLine ? commentGroups.get(diffLineCommentKey(currentFile, "left", oldForLine)) || [] : []),
        ...(newForLine ? commentGroups.get(diffLineCommentKey(currentFile, "right", newForLine)) || [] : []),
      ];
      if (inlineComments.length) html.push(renderInlineDiffComments(inlineComments));
    }
  }

  return html.join("");
}

function renderCommitActivityList(items) {
  const commits = items.slice(0, 5);
  return `
    <div class="commit-activity-section">
      <div class="section-title">
        <span>最近提交</span>
        <a href="/explore" data-link>仓库</a>
      </div>
      <div class="commit-activity-list">
        ${
          commits.length
            ? commits
                .map((commit) => {
                  const repo = repoById(commit.repoId);
                  const repoLabel = repo ? `${repo.owner}/${repo.name}` : "已删除仓库";
                  const repoHref = repo ? `${repoUrl(repo)}/commits` : "";
                  return `
                    <article class="commit-activity-item">
                      <div>
                        <strong>${escapeHtml(commit.message || "未命名提交")}</strong>
                        <span>
                          ${repoHref ? `<a href="${repoHref}" data-link>${escapeHtml(repoLabel)}</a>` : escapeHtml(repoLabel)}
                          · ${escapeHtml(commit.branch || "main")}
                          · ${escapeHtml(commit.author || commit.actor)}
                        </span>
                      </div>
                      <code>${escapeHtml(shortCommitHash(commit.commitHash))}</code>
                      <time>${formatDate(commit.pushedAt || commit.committedAt)}</time>
                    </article>
                  `;
                })
                .join("")
            : renderEmptyState(
                "推送第一段代码",
                "创建仓库后，后续的推送记录会在这里集中展示。",
                `<a class="primary-button" href="/new" data-link>${icon("plus")}创建仓库</a><a class="soft-button" href="/help/git-push" data-link>查看推送指南</a>`
              )
        }
      </div>
    </div>
  `;
}

function renderRepoCard(repo) {
  const topics = (repo.topics || []).slice(0, 4);
  const language = repo.language || "未知语言";
  return `
    <article class="repo-card">
      <div class="repo-card-title">
        ${icon("repo")}
        <a href="${repoUrl(repo)}" data-link>${escapeHtml(repo.owner)}/${escapeHtml(repo.name)}</a>
        <span>${repo.visibility === "private" ? "私有" : "公开"}</span>
      </div>
      <p>${escapeHtml(repo.description)}</p>
      ${topics.length ? `<div class="topic-row">${topics.map((topic) => `<a href="/explore?q=${encodeURIComponent(topic)}" data-link>${escapeHtml(topic)}</a>`).join("")}</div>` : ""}
      <div class="repo-card-tools">${renderReportButton("repository", repo.id)}</div>
      <div class="repo-meta">
        <span class="repo-language"><i aria-hidden="true"></i>${escapeHtml(language)}</span>
        <span>${icon("star")}${repo.stars}</span>
        <span>${icon("fork")}${repo.forks}</span>
        <span>${icon("issue")}${repo.openIssues || 0} 议题</span>
      </div>
    </article>
  `;
}

function renderEmptyState(title, text, actions = "") {
  return `
    <div class="empty-state">
      <strong>${escapeHtml(title)}</strong>
      <p>${escapeHtml(text)}</p>
      ${actions ? `<div class="empty-actions">${actions}</div>` : ""}
    </div>
  `;
}

function renderReportButton(targetType, targetId, label = "举报") {
  if (!targetType || !targetId) return "";
  return `<button class="plain-action report-action" type="button" data-report-target data-target-type="${escapeHtml(targetType)}" data-target-id="${escapeHtml(targetId)}">${escapeHtml(label)}</button>`;
}

function filterRepositories(query, language) {
  const normalizedQuery = query.trim().toLowerCase();
  return state.data.repositories
    .filter((repo) => {
      const haystack = [
        repo.owner,
        repo.name,
        repo.description,
        repo.language,
        ...(repo.topics || []),
      ]
        .join(" ")
        .toLowerCase();
      const queryMatch = !normalizedQuery || haystack.includes(normalizedQuery);
      const languageMatch = !language || repo.language === language;
      return queryMatch && languageMatch;
    })
    .sort((a, b) => b.stars - a.stars);
}

function searchTypeLabel(type) {
  return {
    all: "全部",
    repository: "仓库",
    code: "代码",
    issue: "Issue",
    pull: "PR",
  }[type] || "全部";
}

function searchTypeIcon(type) {
  return {
    repository: "repo",
    code: "code",
    issue: "issue",
    pull: "branch",
  }[type] || "search";
}

function regexEscape(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function searchTerms(query) {
  return String(query || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 8);
}

function highlightHtml(value, query) {
  const text = String(value ?? "");
  const terms = searchTerms(query);
  if (!terms.length) return escapeHtml(text);
  const pattern = new RegExp(`(${terms.map(regexEscape).join("|")})`, "gi");
  const lowerTerms = terms.map((term) => term.toLowerCase());
  return text
    .split(pattern)
    .map((part) =>
      lowerTerms.includes(part.toLowerCase())
        ? `<mark>${escapeHtml(part)}</mark>`
        : escapeHtml(part)
    )
    .join("");
}

function searchExcerpt(value, query, size = 220) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  if (!text) return "";
  const lower = text.toLowerCase();
  const indexes = searchTerms(query)
    .map((term) => lower.indexOf(term.toLowerCase()))
    .filter((index) => index >= 0);
  const firstIndex = indexes.length ? Math.min(...indexes) : 0;
  const start = Math.max(0, firstIndex - Math.floor(size / 3));
  const end = Math.min(text.length, start + size);
  return `${start > 0 ? "..." : ""}${text.slice(start, end)}${end < text.length ? "..." : ""}`;
}

function renderPlaceholderPage(title, description, note) {
  return `
    <section class="page-head">
      <div>
        <p class="eyebrow">爪栈本地版</p>
        <h1>${escapeHtml(title)}</h1>
        <p>${escapeHtml(description)}</p>
      </div>
    </section>
    <section class="placeholder-panel">
      <h2>${escapeHtml(note)}</h2>
      <p>当前阶段先保留入口，后面会逐步补上真实内容和操作。</p>
    </section>
  `;
}

function repoCacheKey(repo) {
  return `${repo.owner}/${repo.name}`.toLowerCase();
}

function getRepoCache(repo) {
  const key = repoCacheKey(repo);
  if (!state.repoCache[key]) {
    state.repoCache[key] = {
      trees: {},
      files: {},
      readme: null,
      readmes: {},
      commits: null,
      commitsByBranch: {},
      commitDetails: {},
      commitActivities: null,
      pushLists: {},
      releases: null,
      auditLogs: null,
      issueLists: {},
      issueMeta: null,
      pulls: null,
      pullLists: {},
      pullDetails: {},
      loading: {},
      errors: {},
    };
  }
  return state.repoCache[key];
}

function ensureRepoIssueMeta(repo, cache = getRepoCache(repo)) {
  if (cache.issueMeta || cache.loading.issueMeta) return cache.issueMeta;
  cache.loading.issueMeta = true;
  api(`${repoApiBase(repo)}/issue-meta`)
    .then((payload) => {
      cache.issueMeta = payload;
      delete cache.errors.issueMeta;
    })
    .catch((error) => {
      cache.errors.issueMeta = error.message;
    })
    .finally(() => {
      delete cache.loading.issueMeta;
      if (isCurrentRepo(repo)) render();
    });
  return cache.issueMeta;
}

function ensureRepoAuditLogs(repo, cache = getRepoCache(repo)) {
  if (cache.auditLogs || cache.loading.auditLogs) return cache.auditLogs;
  cache.loading.auditLogs = true;
  api(`${repoApiBase(repo)}/audit?pageSize=8`)
    .then((payload) => {
      cache.auditLogs = payload.auditLogs || [];
      delete cache.errors.auditLogs;
    })
    .catch((error) => {
      cache.errors.auditLogs = error.message;
    })
    .finally(() => {
      delete cache.loading.auditLogs;
      if (isCurrentRepo(repo) && state.route.name === "repoSettings") render();
    });
  return cache.auditLogs;
}

function ensureRepoReleases(repo, cache = getRepoCache(repo)) {
  if (cache.releases || cache.loading.releases) return cache.releases;
  cache.loading.releases = true;
  api(`${repoApiBase(repo)}/releases`)
    .then((payload) => {
      cache.releases = payload.releases || [];
      cache.errors.releases = "";
    })
    .catch((error) => {
      cache.errors.releases = error.message;
    })
    .finally(() => {
      cache.loading.releases = false;
      if (isCurrentRepo(repo) && state.route.name === "repoReleases") render();
    });
  return cache.releases;
}

function invalidateIssueMeta(owner, repoName) {
  const cache = state.repoCache[`${owner}/${repoName}`.toLowerCase()];
  if (cache) cache.issueMeta = null;
}

function isCurrentRepo(repo) {
  const current = findRepoFromRoute();
  return current && current.id === repo.id;
}

function repoApiBase(repo) {
  return `/api/repos/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.name)}`;
}

function marketplaceApiListPath(type) {
  const params = new URLSearchParams();
  params.set("type", type);
  const q = state.route.params.get("q") || "";
  const status = state.route.params.get("status") || "approved";
  if (q) params.set("q", q);
  if (status) params.set("status", status);
  return `/api/marketplace?${params}`;
}

function ensureMarketplaceList(type) {
  const key = marketplaceListKey(type);
  if (state.marketplace.lists[key] || state.marketplace.loading[key]) return;
  state.marketplace.loading[key] = true;
  api(marketplaceApiListPath(type))
    .then((payload) => {
      state.marketplace.lists[key] = payload;
      delete state.marketplace.errors[key];
    })
    .catch((error) => {
      state.marketplace.errors[key] = error.message;
    })
    .finally(() => {
      delete state.marketplace.loading[key];
      if (state.route.name === "marketplace" && state.route.assetType === type) render();
    });
}

function ensureAssetDetail(type, slug) {
  if (state.marketplace.details[slug] || state.marketplace.loading[`detail:${slug}`]) return;
  state.marketplace.loading[`detail:${slug}`] = true;
  api(`/api/marketplace/${encodeURIComponent(slug)}`)
    .then((payload) => {
      state.marketplace.details[slug] = payload;
      delete state.marketplace.errors[`detail:${slug}`];
    })
    .catch((error) => {
      state.marketplace.errors[`detail:${slug}`] = error.message;
    })
    .finally(() => {
      delete state.marketplace.loading[`detail:${slug}`];
      if (state.route.name === "assetDetail" && state.route.slug === slug) render();
    });
}

function ensureModerationList() {
  if (state.moderation.data || state.moderation.loading) return;
  state.moderation.loading = true;
  state.moderation.error = "";
  Promise.all([
    api("/api/admin/moderation?status=pending&pageSize=50"),
    api("/api/admin/reports?status=all&pageSize=50"),
    api("/api/admin/takedowns?status=all&pageSize=50"),
    api("/api/admin/audit?pageSize=50"),
  ])
    .then(([moderation, reports, takedowns, audit]) => {
      state.moderation.data = {
        ...moderation,
        reports: reports.reports || [],
        takedowns: takedowns.takedowns || [],
        auditLogs: audit.auditLogs || [],
        auditMeta: audit.meta || {},
      };
    })
    .catch((error) => {
      state.moderation.error = error.message;
    })
    .finally(() => {
      state.moderation.loading = false;
      if (state.route.name === "moderation") render();
    });
}

function selectedBranch(repo) {
  return state.route.params.get("branch") || repo.defaultBranch || "main";
}

function branchParams(branch, extra = {}) {
  const params = new URLSearchParams();
  if (branch) params.set("branch", branch);
  for (const [key, value] of Object.entries(extra)) {
    if (value !== undefined && value !== null && value !== "") params.set(key, value);
  }
  return params;
}

function branchHref(baseUrl, branch, extra = {}) {
  const params = branchParams(branch, extra);
  return `${baseUrl}${params.toString() ? `?${params}` : ""}`;
}

function listQueryParams(filters, keys) {
  const params = new URLSearchParams();
  for (const key of keys) {
    const value = String(filters[key] || "").trim();
    if (!value) continue;
    if (key === "status" && value === "open") continue;
    if (key === "type" && value === "all") continue;
    if (key === "visibility" && value === "all") continue;
    if (key === "sort" && value === "updated") continue;
    if (key === "review" && value === "all") continue;
    if (key === "page" && value === "1") continue;
    if (key === "pageSize" && value === "20") continue;
    params.set(key, value);
  }
  return params;
}

function issueListPath(basePath, filters) {
  const params = listQueryParams(filters, ["q", "status", "type", "repoId", "author", "label", "assignee", "page"]);
  return `${basePath}${params.toString() ? `?${params}` : ""}`;
}

function pullListPath(basePath, filters) {
  const params = listQueryParams(filters, ["q", "status", "repoId", "branch", "review", "author", "page"]);
  return `${basePath}${params.toString() ? `?${params}` : ""}`;
}

function pushListPath(basePath, filters) {
  const params = listQueryParams(filters, ["q", "branch", "author", "page"]);
  return `${basePath}${params.toString() ? `?${params}` : ""}`;
}

function searchListPath(filters) {
  const params = listQueryParams(filters, ["q", "type", "page"]);
  return `/api/search${params.toString() ? `?${params}` : ""}`;
}

function searchPagePath(filters) {
  const params = listQueryParams(filters, ["q", "type", "page"]);
  return `/search${params.toString() ? `?${params}` : ""}`;
}

function ensureSearchList(filters) {
  const key = searchListPath(filters);
  if (state.searchLists[key]?.data || state.searchLists[key]?.loading) return state.searchLists[key] || {};
  state.searchLists[key] = { data: null, loading: true, error: "" };
  api(key)
    .then((payload) => {
      state.searchLists[key].data = payload;
      state.searchLists[key].error = "";
    })
    .catch((error) => {
      state.searchLists[key].error = error.message;
    })
    .finally(() => {
      state.searchLists[key].loading = false;
      if (state.route.name === "search") render();
    });
  return state.searchLists[key];
}

function ensureRepositoryDirectory(filters) {
  const key = repositoryDirectoryApiPath(filters);
  if (state.repositoryDirectory.data && state.repositoryDirectory.key === key) return state.repositoryDirectory;
  if (state.repositoryDirectory.loading && state.repositoryDirectory.key === key) return state.repositoryDirectory;
  state.repositoryDirectory = { data: null, loading: true, error: "", key };
  api(key)
    .then((payload) => {
      state.repositoryDirectory.data = payload;
      state.repositoryDirectory.error = "";
      if (Array.isArray(payload.repositories)) {
        const seen = new Set(payload.repositories.map((repo) => repo.id));
        state.data.repositories = [
          ...payload.repositories,
          ...(state.data.repositories || []).filter((repo) => !seen.has(repo.id)),
        ];
      }
    })
    .catch((error) => {
      state.repositoryDirectory.error = error.message;
    })
    .finally(() => {
      state.repositoryDirectory.loading = false;
      if (state.route.name === "repositories") render();
    });
  return state.repositoryDirectory;
}

function ensurePullDirectory(filters) {
  const key = pullDirectoryApiPath(filters);
  if (state.pullDirectory.data && state.pullDirectory.key === key) return state.pullDirectory;
  if (state.pullDirectory.loading && state.pullDirectory.key === key) return state.pullDirectory;
  state.pullDirectory = { data: null, loading: true, error: "", key };
  api(key)
    .then((payload) => {
      state.pullDirectory.data = payload;
      state.pullDirectory.error = "";
      if (Array.isArray(payload.pullRequests)) {
        const seen = new Set(payload.pullRequests.map((pullRequest) => pullRequest.id));
        state.data.pullRequests = [
          ...payload.pullRequests,
          ...(state.data.pullRequests || []).filter((pullRequest) => !seen.has(pullRequest.id)),
        ];
      }
    })
    .catch((error) => {
      state.pullDirectory.error = error.message;
    })
    .finally(() => {
      state.pullDirectory.loading = false;
      if (state.route.name === "pulls") render();
    });
  return state.pullDirectory;
}

function ensureProjects() {
  const key = "/api/projects";
  if (state.projects.data && state.projects.key === key) return state.projects;
  if (state.projects.loading && state.projects.key === key) return state.projects;
  state.projects = { data: null, loading: true, error: "", key };
  api(key)
    .then((payload) => {
      state.projects.data = payload;
      state.projects.error = "";
    })
    .catch((error) => {
      state.projects.error = error.message;
    })
    .finally(() => {
      state.projects.loading = false;
      if (state.route.name === "projects") render();
    });
  return state.projects;
}

function invalidateProjects() {
  state.projects = { data: null, loading: false, error: "", key: "" };
}

function ensureDiscussions(filters = discussionDirectoryFilters()) {
  const key = discussionDirectoryApiPath(filters);
  if (state.discussions.data && state.discussions.key === key) return state.discussions;
  if (state.discussions.loading && state.discussions.key === key) return state.discussions;
  state.discussions = { data: null, loading: true, error: "", key };
  api(key)
    .then((payload) => {
      state.discussions.data = payload;
      state.discussions.error = "";
    })
    .catch((error) => {
      state.discussions.error = error.message;
    })
    .finally(() => {
      state.discussions.loading = false;
      if (state.route.name === "discussions") render();
    });
  return state.discussions;
}

function ensureDiscussionDetail(id) {
  const key = String(id || "");
  if (!key) return { data: null, loading: false, error: "讨论不存在。" };
  if (state.discussionDetails[key]?.data || state.discussionDetails[key]?.loading) return state.discussionDetails[key];
  state.discussionDetails[key] = { data: null, loading: true, error: "" };
  api(`/api/discussions/${encodeURIComponent(key)}`)
    .then((payload) => {
      state.discussionDetails[key].data = payload;
      state.discussionDetails[key].error = "";
    })
    .catch((error) => {
      state.discussionDetails[key].error = error.message;
    })
    .finally(() => {
      state.discussionDetails[key].loading = false;
      if (state.route.name === "discussionDetail" && state.route.discussionId === key) render();
    });
  return state.discussionDetails[key];
}

function invalidateDiscussions() {
  state.discussions = { data: null, loading: false, error: "", key: "" };
}

function ensureIssueList(cache, key, path, routeNames) {
  if (cache[key]?.data || cache[key]?.loading) return cache[key] || {};
  cache[key] = { data: null, loading: true, error: "" };
  api(path)
    .then((payload) => {
      cache[key].data = payload;
      cache[key].error = "";
    })
    .catch((error) => {
      cache[key].error = error.message;
    })
    .finally(() => {
      cache[key].loading = false;
      if (routeNames.includes(state.route.name)) render();
    });
  return cache[key];
}

function ensureRepoPullList(repo, cache, filters) {
  const key = pullListPath("pulls", filters);
  if (cache.pullLists[key]?.data || cache.loading[`pulls:${key}`]) return cache.pullLists[key] || {};

  cache.pullLists[key] = { data: null, loading: true, error: "" };
  cache.loading[`pulls:${key}`] = true;
  api(pullListPath(`${repoApiBase(repo)}/pulls`, filters))
    .then((payload) => {
      cache.pullLists[key].data = payload;
      cache.pullLists[key].error = "";
      cache.pulls = payload.pullRequests || [];
      cache.branches = payload.branches || repo.branches || [];
    })
    .catch((error) => {
      cache.pullLists[key].error = error.message;
    })
    .finally(() => {
      cache.pullLists[key].loading = false;
      delete cache.loading[`pulls:${key}`];
      if (isCurrentRepo(repo) && state.route.name === "repoPulls") render();
    });
  return cache.pullLists[key];
}

function ensureRepoPushList(repo, cache, filters) {
  const key = pushListPath("pushes", filters);
  if (cache.pushLists[key]?.data || cache.loading[`pushes:${key}`]) return cache.pushLists[key] || {};

  cache.pushLists[key] = { data: null, loading: true, error: "" };
  cache.loading[`pushes:${key}`] = true;
  api(pushListPath(`${repoApiBase(repo)}/pushes`, filters))
    .then((payload) => {
      cache.pushLists[key].data = payload;
      cache.pushLists[key].error = "";
      cache.commitActivities = payload.commitActivities || [];
    })
    .catch((error) => {
      cache.pushLists[key].error = error.message;
    })
    .finally(() => {
      cache.pushLists[key].loading = false;
      delete cache.loading[`pushes:${key}`];
      if (isCurrentRepo(repo) && state.route.name === "repoPushes") render();
    });
  return cache.pushLists[key];
}

function invalidateIssueLists(owner = "", repoName = "") {
  state.issueLists = {};
  if (owner && repoName) {
    const cache = state.repoCache[`${owner}/${repoName}`.toLowerCase()];
    if (cache) cache.issueLists = {};
    return;
  }
  for (const cache of Object.values(state.repoCache)) {
    cache.issueLists = {};
  }
}

function invalidatePullLists(owner, repoName) {
  invalidatePullDirectory();
  const cache = state.repoCache[`${owner}/${repoName}`.toLowerCase()];
  if (!cache) return;
  cache.pulls = null;
  cache.pullLists = {};
}

function resetNotifications() {
  state.notifications = {
    unreadCount: 0,
    data: null,
    loading: false,
    error: "",
    key: "",
  };
}

function resetSubscriptionPreferences() {
  state.subscriptionPrefs = {
    data: null,
    loading: false,
    error: "",
    key: "",
  };
}

function resetNotificationTypePreferences() {
  state.notificationTypePrefs = {
    data: null,
    loading: false,
    error: "",
  };
}

function resetCollaboratorInvitations() {
  state.collaboratorInvitations = {
    data: null,
    loading: false,
    error: "",
  };
}

function resetOrganizationInvitations() {
  state.organizationInvitations = {
    data: null,
    loading: false,
    error: "",
  };
}

function resetOrganizations() {
  state.organizations = {
    list: null,
    listLoading: false,
    listError: "",
    details: {},
    loading: {},
    errors: {},
  };
}

async function refreshNotificationCount({ renderAfter = true } = {}) {
  if (!state.auth.user) {
    resetNotifications();
    resetSubscriptionPreferences();
    resetNotificationTypePreferences();
    resetCollaboratorInvitations();
    resetOrganizationInvitations();
    resetOrganizations();
    if (renderAfter) render();
    return;
  }

  try {
    const payload = await api("/api/notifications/unread-count");
    state.notifications.unreadCount = payload.unreadCount || 0;
  } catch (error) {
    state.notifications.unreadCount = 0;
  } finally {
    if (renderAfter) render();
  }
}

function ensureNotificationList(filters) {
  if (!state.auth.user) return;
  const key = notificationListKey(filters);
  if (state.notifications.data && state.notifications.key === key) return;
  if (state.notifications.loading && state.notifications.key === key) return;

  state.notifications.loading = true;
  state.notifications.error = "";
  state.notifications.key = key;

  api(notificationApiPath(filters))
    .then((payload) => {
      if (state.notifications.key !== key) return;
      state.notifications.data = payload;
      state.notifications.unreadCount = payload.unreadCount || 0;
      state.notifications.error = "";
    })
    .catch((error) => {
      if (state.notifications.key !== key) return;
      state.notifications.error = error.message;
    })
    .finally(() => {
      if (state.notifications.key !== key) return;
      state.notifications.loading = false;
      if (state.route.name === "notifications") render();
    });
}

function ensureActivityFeed(filters) {
  const key = activityKey(filters);
  if (state.activityFeed.data && state.activityFeed.key === key) return;
  if (state.activityFeed.loading && state.activityFeed.key === key) return;

  state.activityFeed.loading = true;
  state.activityFeed.error = "";
  state.activityFeed.key = key;

  api(activityApiPath(filters))
    .then((payload) => {
      if (state.activityFeed.key !== key) return;
      state.activityFeed.data = payload;
      state.activityFeed.error = "";
    })
    .catch((error) => {
      if (state.activityFeed.key !== key) return;
      state.activityFeed.error = error.message;
    })
    .finally(() => {
      if (state.activityFeed.key !== key) return;
      state.activityFeed.loading = false;
      if (state.route.name === "activity") render();
    });
}

function invalidateActivityFeed() {
  state.activityFeed = { data: null, loading: false, error: "", key: "" };
}

function ensureSubscriptionPreferences(filters) {
  if (!state.auth.user) return;
  const key = subscriptionPreferenceKey(filters);
  if (state.subscriptionPrefs.data && state.subscriptionPrefs.key === key) return;
  if (state.subscriptionPrefs.loading && state.subscriptionPrefs.key === key) return;

  state.subscriptionPrefs.loading = true;
  state.subscriptionPrefs.error = "";
  state.subscriptionPrefs.key = key;

  api(subscriptionPreferenceApiPath(filters))
    .then((payload) => {
      if (state.subscriptionPrefs.key !== key) return;
      state.subscriptionPrefs.data = payload;
      state.subscriptionPrefs.error = "";
    })
    .catch((error) => {
      if (state.subscriptionPrefs.key !== key) return;
      state.subscriptionPrefs.error = error.message;
    })
    .finally(() => {
      if (state.subscriptionPrefs.key !== key) return;
      state.subscriptionPrefs.loading = false;
      if (state.route.name === "notificationSettings") render();
    });
}

function ensureNotificationTypePreferences() {
  if (!state.auth.user) return;
  if (state.notificationTypePrefs.data || state.notificationTypePrefs.loading) return;

  state.notificationTypePrefs.loading = true;
  state.notificationTypePrefs.error = "";

  api("/api/user/notification-preferences")
    .then((payload) => {
      state.notificationTypePrefs.data = payload;
      state.notificationTypePrefs.error = "";
    })
    .catch((error) => {
      state.notificationTypePrefs.error = error.message;
    })
    .finally(() => {
      state.notificationTypePrefs.loading = false;
      if (state.route.name === "notificationSettings") render();
    });
}

function ensureCollaboratorInvitations() {
  if (!state.auth.user) return;
  if (state.collaboratorInvitations.data || state.collaboratorInvitations.loading) return;

  state.collaboratorInvitations.loading = true;
  state.collaboratorInvitations.error = "";

  api("/api/user/collaborator-invitations?status=pending")
    .then((payload) => {
      state.collaboratorInvitations.data = payload;
      state.collaboratorInvitations.error = "";
    })
    .catch((error) => {
      state.collaboratorInvitations.error = error.message;
    })
    .finally(() => {
      state.collaboratorInvitations.loading = false;
      if (state.route.name === "notificationSettings") render();
    });
}

function ensureOrganizationInvitations() {
  if (!state.auth.user) return;
  if (state.organizationInvitations.data || state.organizationInvitations.loading) return;

  state.organizationInvitations.loading = true;
  state.organizationInvitations.error = "";

  api("/api/user/organization-invitations?status=pending")
    .then((payload) => {
      state.organizationInvitations.data = payload;
      state.organizationInvitations.error = "";
    })
    .catch((error) => {
      state.organizationInvitations.error = error.message;
    })
    .finally(() => {
      state.organizationInvitations.loading = false;
      if (state.route.name === "notificationSettings") render();
    });
}

function organizationKey(slug) {
  return String(slug || "").toLowerCase();
}

function ensureOrganizationList() {
  if (!state.auth.user) return;
  if (state.organizations.list || state.organizations.listLoading) return;

  state.organizations.listLoading = true;
  state.organizations.listError = "";

  api("/api/orgs")
    .then((payload) => {
      state.organizations.list = payload.organizations || [];
      state.organizations.listError = "";
    })
    .catch((error) => {
      state.organizations.listError = error.message;
    })
    .finally(() => {
      state.organizations.listLoading = false;
      if (state.route.name === "organizations") render();
    });
}

function ensureOrganizationDetail(slug) {
  if (!state.auth.user) return;
  const key = organizationKey(slug);
  if (!key || state.organizations.details[key] || state.organizations.loading[key]) return;

  state.organizations.loading[key] = true;
  state.organizations.errors[key] = "";

  api(`/api/orgs/${encodeURIComponent(slug)}`)
    .then((payload) => {
      state.organizations.details[key] = payload;
      state.organizations.errors[key] = "";
    })
    .catch((error) => {
      state.organizations.errors[key] = error.message;
    })
    .finally(() => {
      state.organizations.loading[key] = false;
      if (state.route.name === "organizationDetail" && organizationKey(state.route.orgSlug) === key) render();
    });
}

function updateOrganizationDetail(slug, partial = {}) {
  const key = organizationKey(slug);
  const current = state.organizations.details[key] || {};
  state.organizations.details[key] = {
    ...current,
    ...partial,
  };
}

function replaceOrganizationTeam(slug, team) {
  if (!team) return;
  const key = organizationKey(slug);
  const current = state.organizations.details[key];
  if (!current) return;
  const teams = current.teams || [];
  updateOrganizationDetail(slug, {
    teams: teams.some((item) => item.id === team.id) ? teams.map((item) => (item.id === team.id ? team : item)) : [...teams, team],
  });
}

function ensureSecurityData() {
  if (!state.auth.user || state.security.data || state.security.loading) return;

  state.security.loading = true;
  state.security.error = "";
  api("/api/user/security")
    .then((payload) => {
      state.security.data = payload;
    })
    .catch((error) => {
      state.security.error = error.message;
    })
    .finally(() => {
      state.security.loading = false;
      if (state.route.name === "security") render();
    });
}

function ensureRepoCodeData(repo, targetPath, targetType, branch) {
  const cache = getRepoCache(repo);
  ensureRepoReadme(repo, cache, branch);
  ensureRepoCommits(repo, cache, branch);
  if (targetType === "blob") {
    ensureRepoFile(repo, cache, targetPath, branch);
  } else {
    ensureRepoTree(repo, cache, targetPath, branch);
  }
}

function ensureRepoTree(repo, cache, targetPath = "", branch = repo.defaultBranch || "main") {
  const key = `${branch}:${targetPath || "__root__"}`;
  if (cache.trees[key] || cache.loading[`tree:${key}`]) return;

  cache.loading[`tree:${key}`] = true;
  api(`${repoApiBase(repo)}/tree?${branchParams(branch, { path: targetPath })}`)
    .then((payload) => {
      cache.trees[key] = payload.items || [];
      delete cache.errors[`tree:${key}`];
    })
    .catch((error) => {
      cache.errors[`tree:${key}`] = error.message;
    })
    .finally(() => {
      delete cache.loading[`tree:${key}`];
      if (isCurrentRepo(repo)) render();
    });
}

function ensureRepoFile(repo, cache, targetPath, branch = repo.defaultBranch || "main") {
  const key = `${branch}:${targetPath}`;
  if (!targetPath || cache.files[key] || cache.loading[`file:${key}`]) return;

  cache.loading[`file:${key}`] = true;
  api(`${repoApiBase(repo)}/file?${branchParams(branch, { path: targetPath })}`)
    .then((payload) => {
      cache.files[key] = payload;
      delete cache.errors[`file:${key}`];
    })
    .catch((error) => {
      cache.errors[`file:${key}`] = error.message;
    })
    .finally(() => {
      delete cache.loading[`file:${key}`];
      if (isCurrentRepo(repo)) render();
    });
}

function ensureRepoReadme(repo, cache, branch = repo.defaultBranch || "main") {
  if (cache.readmes[branch] || cache.loading[`readme:${branch}`]) return;

  cache.loading[`readme:${branch}`] = true;
  api(`${repoApiBase(repo)}/readme?${branchParams(branch)}`)
    .then((payload) => {
      cache.readmes[branch] = payload;
      cache.readme = payload;
      delete cache.errors.readme;
    })
    .catch((error) => {
      cache.errors.readme = error.message;
    })
    .finally(() => {
      delete cache.loading[`readme:${branch}`];
      if (isCurrentRepo(repo)) render();
    });
}

function ensureRepoCommits(repo, cache, branch = repo.defaultBranch || "main") {
  if (cache.commitsByBranch[branch] || cache.loading[`commits:${branch}`]) return;

  cache.loading[`commits:${branch}`] = true;
  api(`${repoApiBase(repo)}/commits?${branchParams(branch)}`)
    .then((payload) => {
      cache.commitsByBranch[branch] = payload.commits || [];
      cache.commits = payload.commits || [];
      cache.commitActivities = payload.commitActivities || [];
      delete cache.errors.commits;
    })
    .catch((error) => {
      cache.errors.commits = error.message;
    })
    .finally(() => {
      delete cache.loading[`commits:${branch}`];
      if (isCurrentRepo(repo)) render();
    });
}

function ensureCommitDetail(repo, cache, hash) {
  if (cache.commitDetails[hash] || cache.loading[`commit:${hash}`]) return;

  cache.loading[`commit:${hash}`] = true;
  api(`${repoApiBase(repo)}/commits/${encodeURIComponent(hash)}`)
    .then((payload) => {
      cache.commitDetails[hash] = payload;
      if (payload.shortHash) cache.commitDetails[payload.shortHash] = payload;
      delete cache.errors[`commit:${hash}`];
    })
    .catch((error) => {
      cache.errors[`commit:${hash}`] = error.message;
    })
    .finally(() => {
      delete cache.loading[`commit:${hash}`];
      if (isCurrentRepo(repo) && state.route.name === "commitDetail") render();
    });
}

function ensurePullDetail(repo, cache, number) {
  if (cache.pullDetails[number] || cache.loading[`pull:${number}`]) return;

  cache.loading[`pull:${number}`] = true;
  api(`${repoApiBase(repo)}/pulls/${number}`)
    .then((payload) => {
      cache.pullDetails[number] = payload;
      delete cache.errors[`pull:${number}`];
    })
    .catch((error) => {
      cache.errors[`pull:${number}`] = error.message;
    })
    .finally(() => {
      delete cache.loading[`pull:${number}`];
      if (isCurrentRepo(repo) && (state.route.name === "pullDetail" || state.route.name === "pullFiles")) render();
    });
}

function renderRepoCodePage() {
  const repo = findRepoFromRoute();
  if (!repo) return renderNotFound();

  const targetPath = state.route.params.get("path") || "";
  const targetType = state.route.params.get("type") === "blob" ? "blob" : "tree";
  const branch = selectedBranch(repo);
  const cache = getRepoCache(repo);
  ensureRepoCodeData(repo, targetPath, targetType, branch);

  return renderRepoFrame(
    repo,
    `
      ${renderClonePanel(repo)}
      <section class="repo-workspace">
        <div class="code-column">
          ${renderBranchToolbar(repo, branch, repoUrl(repo), { path: targetPath, type: targetType })}
          ${renderPathBar(repo, targetPath, targetType, branch)}
          ${targetType === "blob" ? renderFileViewer(repo, cache, targetPath, branch) : renderTreeViewer(repo, cache, targetPath, branch)}
          ${!targetPath && targetType !== "blob" ? renderReadmePanel(repo, cache, branch) : ""}
        </div>
        <aside class="repo-aside">
          ${renderRepoAbout(repo)}
          ${renderCommitMiniList(repo, cache, branch)}
        </aside>
      </section>
    `
  );
}

function renderRepoCommitsPage() {
  const repo = findRepoFromRoute();
  if (!repo) return renderNotFound();

  const branch = selectedBranch(repo);
  const cache = getRepoCache(repo);
  ensureRepoCommits(repo, cache, branch);

  return renderRepoFrame(
    repo,
    `
      ${renderClonePanel(repo)}
      <section class="panel commit-panel">
        <div class="panel-head">
          <div>
            <p class="eyebrow">提交记录</p>
            <h2>${escapeHtml(branch)} 分支</h2>
          </div>
        </div>
        ${renderBranchToolbar(repo, branch, `${repoUrl(repo)}/commits`)}
        ${renderCommitTimeline(repo, cache, branch)}
      </section>
    `
  );
}

function renderCommitDetailPage() {
  const repo = findRepoFromRoute();
  if (!repo) return renderNotFound();

  const hash = state.route.hash;
  const cache = getRepoCache(repo);
  ensureCommitDetail(repo, cache, hash);
  const detail = cache.commitDetails[hash];
  const loading = cache.loading[`commit:${hash}`];
  const error = cache.errors[`commit:${hash}`];

  return renderRepoFrame(
    repo,
    `
      <section class="commit-detail-layout">
        <div class="panel commit-detail-panel">
          ${loading && !detail ? renderLoadingBlock("正在读取提交详情...") : ""}
          ${error ? renderEmptyState("提交详情读取失败", error) : ""}
          ${detail ? renderCommitDetail(detail) : ""}
        </div>
      </section>
    `
  );
}

function commitStatusLabel(status) {
  const normalized = String(status || "");
  if (normalized.startsWith("R")) return "重命名";
  if (normalized.startsWith("C")) return "复制";
  return {
    A: "新增",
    M: "修改",
    D: "删除",
  }[normalized] || normalized || "变更";
}

function commitStatusClass(status) {
  const normalized = String(status || "");
  if (normalized.startsWith("R")) return "renamed";
  if (normalized.startsWith("C")) return "copied";
  return {
    A: "added",
    M: "modified",
    D: "deleted",
  }[normalized] || "changed";
}

function diffStats(diff) {
  return String(diff || "")
    .split(/\r?\n/)
    .reduce(
      (stats, line) => {
        if (line.startsWith("+") && !line.startsWith("+++")) stats.added += 1;
        if (line.startsWith("-") && !line.startsWith("---")) stats.deleted += 1;
        return stats;
      },
      { added: 0, deleted: 0 }
    );
}

function renderCommitDetail(detail) {
  const stats = diffStats(detail.diff);
  return `
    <header class="commit-detail-head">
      <p class="eyebrow">提交详情</p>
      <h1>${escapeHtml(detail.message || "未命名提交")}</h1>
      <div class="commit-detail-meta">
        <span>${icon("user")}${escapeHtml(detail.author)}</span>
        <span>${icon("clock")}${formatDate(detail.date)}</span>
        <span>${icon("file")}${detail.files.length} 文件</span>
        <span class="diff-stat-add">+${stats.added}</span>
        <span class="diff-stat-del">-${stats.deleted}</span>
        <code>${escapeHtml(detail.shortHash || shortCommitHash(detail.hash))}</code>
      </div>
    </header>
    <section class="commit-file-summary">
      <div class="panel-head small-head">
        <h2>变更文件</h2>
        <span>${detail.files.length} 个文件</span>
      </div>
      <div class="commit-file-list">
        ${detail.files
          .map(
            (file) => `
              <article>
                <strong class="commit-file-status ${commitStatusClass(file.status)}">${escapeHtml(commitStatusLabel(file.status))}</strong>
                <span>${escapeHtml(file.previousPath ? `${file.previousPath} → ${file.path}` : file.path)}</span>
              </article>
            `
          )
          .join("") || renderEmptyState("没有文件变更", "这个提交没有可展示的文件变更。")}
      </div>
    </section>
    <section class="diff-panel">
      <div class="code-toolbar">
        <strong>Diff</strong>
        <span>${detail.files.length} 个文件</span>
      </div>
      <div class="diff-view">${renderDiff(detail.diff)}</div>
    </section>
  `;
}

function renderRepoPushesPage() {
  const repo = findRepoFromRoute();
  if (!repo) return renderNotFound();

  const filters = getPushFilters();
  const cache = getRepoCache(repo);
  const listState = ensureRepoPushList(repo, cache, filters);
  const payload = listState.data || {};
  const pushes = payload.commitActivities || [];
  const refActivities = payload.refActivities || [];
  const pagination = payload.pagination || { page: filters.page, pageSize: 20, total: 0, totalPages: 1 };
  const branches = payload.branches || repo.branches || [];
  const authors = payload.authors || [];

  return renderRepoFrame(
    repo,
    `
      <section class="pushes-layout">
        ${renderPushFilterPanel(filters, `${repoUrl(repo)}/pushes`, branches, authors)}
        <div class="panel pushes-panel">
          <div class="panel-head">
            <div>
              <p class="eyebrow">推送记录</p>
              <h2>HTTP push 后同步的引用与提交</h2>
            </div>
            <strong>${pagination.total || 0} 条记录</strong>
          </div>
          ${listState.loading && !listState.data ? renderLoadingBlock("正在读取推送记录...") : ""}
          ${listState.error ? renderEmptyState("推送记录读取失败", listState.error) : ""}
          ${listState.data ? renderRefActivityList(refActivities) : ""}
          ${listState.data ? renderPushList(repo, pushes) : ""}
          ${listState.data ? renderPagination(`${repoUrl(repo)}/pushes`, filters, pagination) : ""}
        </div>
      </section>
    `
  );
}

function renderRepoReleasesPage() {
  const repo = findRepoFromRoute();
  if (!repo) return renderNotFound();
  const cache = getRepoCache(repo);
  ensureRepoReleases(repo, cache);
  const releases = cache.releases || [];
  const loading = cache.loading.releases;
  const error = cache.errors.releases;

  return renderRepoFrame(
    repo,
    `
      <section class="release-layout">
        <div class="panel release-panel">
          <div class="panel-head">
            <div>
              <p class="eyebrow">Releases</p>
              <h2>版本发布</h2>
            </div>
            <strong>${releases.length} 个发布</strong>
          </div>
          ${loading && !cache.releases ? renderLoadingBlock("正在读取发布记录...") : ""}
          ${error ? renderEmptyState("发布记录读取失败", error) : ""}
          ${cache.releases ? renderReleaseList(repo, releases) : ""}
        </div>
        ${repo.canWrite ? renderCreateReleasePanel(repo) : renderReleasePermissionPanel(repo)}
      </section>
    `
  );
}

function renderReleaseList(repo, releases) {
  if (!releases.length) {
    return renderEmptyState(
      "还没有发布版本",
      "用 tag 记录一个可交付版本，给使用者一个清晰的升级入口。",
      repo.canWrite ? `<a class="soft-button" href="#new-release">${icon("plus")}创建发布</a>` : ""
    );
  }
  return `
    <div class="release-list">
      ${releases
        .map(
          (release) => `
            <article class="release-row">
              <div>
                <span class="status-pill open">${escapeHtml(release.tagName)}</span>
                <strong>${escapeHtml(release.title || release.tagName)}</strong>
                <p>${escapeHtml(release.body || "暂无说明")}</p>
              </div>
              <span>${escapeHtml(release.author || "")} · ${formatDate(release.createdAt)}</span>
            </article>
          `
        )
        .join("")}
    </div>
  `;
}

function renderCreateReleasePanel(repo) {
  return `
    <aside class="panel release-create-panel" id="new-release">
      <div class="panel-head">
        <div>
          <p class="eyebrow">新发布</p>
          <h2>创建 Release</h2>
        </div>
      </div>
      <form class="issue-form" data-create-release data-owner="${escapeHtml(repo.owner)}" data-repo="${escapeHtml(repo.name)}">
        <label>
          <span>Tag</span>
          <input name="tagName" placeholder="v0.1.0" required />
        </label>
        <label>
          <span>标题</span>
          <input name="title" placeholder="第一个公开版本" />
        </label>
        <label>
          <span>目标分支或提交</span>
          <input name="target" value="${escapeHtml(repo.defaultBranch || "main")}" />
        </label>
        <label>
          <span>发布说明</span>
          <textarea name="body" rows="5" placeholder="记录新增、修复、迁移和已知问题。"></textarea>
        </label>
        <div class="form-message" data-form-message></div>
        <button class="primary-button" type="submit">${icon("plus")}创建发布</button>
      </form>
    </aside>
  `;
}

function renderReleasePermissionPanel(repo) {
  return `
    <aside class="panel release-create-panel">
      ${renderEmptyState("需要写权限", "只有仓库 owner 或写权限协作者可以创建发布。", `<a class="soft-button" href="${repoUrl(repo)}" data-link>返回代码</a>`)}
    </aside>
  `;
}

function renderRepoInsightsPage() {
  const repo = findRepoFromRoute();
  if (!repo) return renderNotFound();
  const issues = (state.data.issues || []).filter((issue) => issue.repoId === repo.id);
  const pulls = (state.data.pullRequests || []).filter((pullRequest) => pullRequest.repoId === repo.id);
  const commits = (state.data.commitActivities || []).filter((commit) => commit.repoId === repo.id);
  const contributors = [...new Set(commits.map((commit) => commit.author || commit.actor).filter(Boolean))];
  const openIssues = issues.filter((issue) => issue.status === "open").length;
  const openPulls = pulls.filter((pullRequest) => pullRequest.status === "open").length;
  const mergedPulls = pulls.filter((pullRequest) => pullRequest.status === "merged").length;

  return renderRepoFrame(
    repo,
    `
      <section class="insights-grid">
        ${renderInsightCard("开放议题", openIssues, "需要处理的问题、需求和讨论。")}
        ${renderInsightCard("开放 PR", openPulls, "正在等待审阅或合并的改动。")}
        ${renderInsightCard("已合并 PR", mergedPulls, "已经进入默认分支的协作成果。")}
        ${renderInsightCard("贡献者", contributors.length || 1, "按最近提交记录估算。")}
      </section>
      <section class="content-grid insights-detail-grid">
        <div class="panel">
          <div class="panel-head">
            <div>
              <p class="eyebrow">提交趋势</p>
              <h2>最近提交活动</h2>
            </div>
            <a href="${repoUrl(repo)}/pushes" data-link>推送记录</a>
          </div>
          ${commits.length ? renderCommitActivityList(commits) : renderEmptyState("还没有最近提交", "push 后提交活动会同步到这里。", `<a class="soft-button" href="/help/git-push" data-link>查看推送指南</a>`)}
        </div>
        <aside class="panel">
          <div class="panel-head">
            <div>
              <p class="eyebrow">仓库健康</p>
              <h2>协作信号</h2>
            </div>
          </div>
          <dl class="repo-facts insight-facts">
            <div><dt>Stars</dt><dd>${repo.stars || 0}</dd></div>
            <div><dt>Watch</dt><dd>${repo.watchers || 0}</dd></div>
            <div><dt>Fork</dt><dd>${repo.forks || 0}</dd></div>
            <div><dt>License</dt><dd>${escapeHtml(repo.license || "未声明")}</dd></div>
            <div><dt>默认分支</dt><dd>${escapeHtml(repo.defaultBranch || "main")}</dd></div>
            <div><dt>最近更新</dt><dd>${formatDate(repo.updatedAt)}</dd></div>
          </dl>
        </aside>
      </section>
    `
  );
}

function renderInsightCard(title, value, text) {
  return `
    <article class="panel insight-card">
      <strong>${escapeHtml(value)}</strong>
      <span>${escapeHtml(title)}</span>
      <p>${escapeHtml(text)}</p>
    </article>
  `;
}

function renderRepoForkPage() {
  const repo = findRepoFromRoute();
  if (!repo) return renderNotFound();
  if (!state.auth.user) {
    return renderRepoFrame(repo, renderLoginRequired("登录后才能派生仓库", "Fork 会在你的账号下创建一个可独立推送的新仓库。"));
  }
  const defaultName = `${repo.name}-fork`;
  return renderRepoFrame(
    repo,
    `
      <section class="fork-layout">
        <div class="panel fork-panel">
          <div class="panel-head">
            <div>
              <p class="eyebrow">Fork</p>
              <h2>派生 ${escapeHtml(repo.owner)}/${escapeHtml(repo.name)}</h2>
            </div>
          </div>
          <p>Fork 会复制当前裸 Git 仓库，在你的账号下创建一个新的仓库。后续可以独立 push、提 Issue 或再发起 PR。</p>
          <form class="issue-form" data-fork-repo data-owner="${escapeHtml(repo.owner)}" data-repo="${escapeHtml(repo.name)}">
            <label>
              <span>派生仓库名</span>
              <input name="name" value="${escapeHtml(defaultName)}" required />
            </label>
            <label>
              <span>描述</span>
              <input name="description" value="Forked from ${escapeHtml(repo.owner)}/${escapeHtml(repo.name)}" />
            </label>
            <label>
              <span>可见性</span>
              <select name="visibility" ${repo.visibility === "private" ? "disabled" : ""}>
                <option value="private" selected>私有</option>
                <option value="public">公开</option>
              </select>
            </label>
            <div class="form-message" data-form-message></div>
            <button class="primary-button" type="submit">${icon("fork")}创建 Fork</button>
          </form>
        </div>
        <aside class="panel aside-panel">
          <h2>另一种方式</h2>
          <p>只想本地试用时，可以先 clone，再创建自己的仓库并推送。</p>
          <a class="soft-button" href="/help/git-push" data-link>查看 Git 推送指南</a>
        </aside>
      </section>
    `
  );
}

function renderRepoSettingsPage() {
  const repo = findRepoFromRoute();
  if (!repo) return renderNotFound();

  if (!repo.canAdmin) {
    const content = state.auth.user
      ? `
          <section class="panel settings-panel settings-readonly">
            <p class="eyebrow">仓库设置</p>
            <h2>只有仓库拥有者可以访问设置页</h2>
            <p>当前账号没有这个仓库的管理权限。你仍然可以浏览公开代码、提交 Issue，或者联系仓库 owner 处理设置变更。</p>
          </section>
        `
      : renderLoginRequired("登录后才能管理仓库设置", "只有仓库拥有者可以访问设置页。");

    return renderRepoFrame(repo, `<section class="settings-layout settings-single">${content}</section>`);
  }

  const topics = (repo.topics || []).join(", ");
  const httpCloneUrl = repo.httpCloneUrl || (repo.httpClonePath ? `${location.origin}${repo.httpClonePath}` : "");
  const cloneCommand = httpCloneUrl ? `git clone "${httpCloneUrl}"` : "";
  const currentLicense = repo.license || "未选择";
  const licenses = licenseOptions.includes(currentLicense) ? licenseOptions : [currentLicense, ...licenseOptions];
  const currentBranch = repo.defaultBranch || "main";
  const branches = Array.isArray(repo.branches) && repo.branches.length ? repo.branches : [currentBranch];
  const branchOptions = branches.includes(currentBranch) ? branches : [currentBranch, ...branches];
  const protectedBranches = new Set((repo.branchProtections || []).filter((item) => item.blockDirectPush).map((item) => item.branch));
  const protectDefaultBranch = protectedBranches.has(currentBranch);
  const flash = state.flash?.route === location.pathname ? state.flash.text : "";
  const collaborators = repo.collaborators || [];
  const collaboratorInvitations = repo.collaboratorInvitations || [];
  const webhooks = repo.webhooks || [];
  const webhookDeliveries = repo.webhookDeliveries || [];
  const pendingInvitations = collaboratorInvitations.filter((item) => item.status === "pending");
  const handledInvitations = collaboratorInvitations.filter((item) => item.status !== "pending").slice(0, 6);
  const cache = getRepoCache(repo);
  ensureRepoAuditLogs(repo, cache);
  const auditLogs = cache.auditLogs || [];

  return renderRepoFrame(
    repo,
    `
      <section class="settings-layout">
        <form class="panel repo-form settings-form" data-update-repo-settings data-owner="${escapeHtml(repo.owner)}" data-repo="${escapeHtml(repo.name)}">
          <div class="panel-head">
            <div>
              <p class="eyebrow">仓库设置</p>
              <h2>基础信息</h2>
            </div>
          </div>
          <label>
            <span>仓库描述</span>
            <textarea name="description" rows="4" placeholder="一句话说明这个项目在解决什么问题。">${escapeHtml(repo.description || "")}</textarea>
          </label>
          <label>
            <span>主题标签</span>
            <input name="topics" value="${escapeHtml(topics)}" placeholder="中文化, 本地优先, 工具链" />
            <small>用逗号分隔，最多保留 6 个。</small>
          </label>
          <label>
            <span>默认分支</span>
            <select name="defaultBranch">
              ${branchOptions
                .map((branch) => `<option value="${escapeHtml(branch)}" ${branch === currentBranch ? "selected" : ""}>${escapeHtml(branch)}</option>`)
                .join("")}
            </select>
            <small>代码页、README、提交记录和 HTTP clone 默认指向这个分支。</small>
          </label>
          <label class="checkbox-row branch-protection-row">
            <input type="checkbox" name="protectDefaultBranch" ${protectDefaultBranch ? "checked" : ""} />
            <span>
              <strong>保护默认分支</strong>
              <small>开启后，HTTP push 不能直接更新或删除默认分支；请通过合并请求进入默认分支。</small>
            </span>
          </label>
          <div class="form-row">
            <label>
              <span>主要语言</span>
              <input name="language" value="${escapeHtml(repo.language || "")}" placeholder="JavaScript" />
            </label>
            <label>
              <span>开源协议</span>
              <select name="license">
                ${licenses
                  .map((license) => `<option value="${escapeHtml(license)}" ${license === currentLicense ? "selected" : ""}>${escapeHtml(license)}</option>`)
                  .join("")}
              </select>
            </label>
          </div>
          <fieldset class="visibility-field">
            <legend>公开 / 私有</legend>
            <label>
              <input type="radio" name="visibility" value="public" ${repo.visibility !== "private" ? "checked" : ""} />
              <span>公开仓库</span>
              <small>所有访客都能浏览代码；push 需要 owner 或写权限协作者。</small>
            </label>
            <label>
              <input type="radio" name="visibility" value="private" ${repo.visibility === "private" ? "checked" : ""} />
              <span>私有仓库</span>
              <small>只有 owner 和协作者能浏览、clone；push 需要写权限。</small>
            </label>
          </fieldset>
          <div class="form-message ${flash ? "success" : ""}" data-form-message>${flash ? escapeHtml(flash) : ""}</div>
          <button class="primary-button" type="submit">保存设置</button>
        </form>

        <aside class="settings-side">
          <section class="panel settings-panel">
            <p class="eyebrow">Clone</p>
            <h2>HTTP clone 地址</h2>
            <div class="readonly-row">
              <span>地址</span>
              <label>
                <input value="${escapeHtml(httpCloneUrl)}" readonly />
                <button class="icon-button" type="button" data-copy="${escapeHtml(httpCloneUrl)}" aria-label="复制 HTTP clone 地址">${icon("copy")}</button>
              </label>
            </div>
            <div class="readonly-row">
              <span>命令</span>
              <input value="${escapeHtml(cloneCommand)}" readonly />
            </div>
          </section>
          <section class="panel settings-panel">
            <p class="eyebrow">权限</p>
            <h2>Owner 管理</h2>
            <p>当前登录账号是 ${escapeHtml(repo.owner)}，可以修改仓库信息、切换可见性、删除仓库和管理协作者。</p>
            <a class="soft-button" href="${repoUrl(repo)}/settings/issues" data-link>管理 Issue 标签和模板</a>
            <p class="settings-note">仓库 owner 和仓库名第一版暂不开放修改，避免本地 Git 路径和已有 clone 地址失效。</p>
          </section>
          <section class="panel settings-panel collaborator-panel">
            <p class="eyebrow">协作者</p>
            <h2>仓库访问权限</h2>
            <form class="mini-form" data-invite-collaborator data-owner="${escapeHtml(repo.owner)}" data-repo="${escapeHtml(repo.name)}">
              <label>
                <span>用户名</span>
                <input name="username" placeholder="已注册用户" required />
              </label>
              <label>
                <span>权限</span>
                <select name="permission">
                  <option value="read">只读：可浏览、clone、pull</option>
                  <option value="write">读写：可浏览、clone、pull、push</option>
                </select>
              </label>
              <div class="form-message" data-form-message></div>
              <button class="primary-button" type="submit">发送邀请</button>
            </form>
            <div class="collaborator-list invitation-list">
              ${pendingInvitations.length ? pendingInvitations.map((item) => renderCollaboratorInvitationAdminRow(repo, item)).join("") : ""}
              ${handledInvitations.length ? handledInvitations.map((item) => renderCollaboratorInvitationAdminRow(repo, item)).join("") : ""}
            </div>
            <div class="collaborator-list">
              ${collaborators.length ? collaborators.map((item) => renderCollaboratorRow(repo, item)).join("") : renderEmptyState("还没有协作者", "私有仓库可以添加只读或读写协作者。")}
            </div>
          </section>
          ${renderWebhookManager(repo, webhooks, webhookDeliveries)}
          <section class="panel settings-panel audit-panel">
            <p class="eyebrow">审计</p>
            <h2>仓库操作日志</h2>
            ${cache.loading.auditLogs && !cache.auditLogs ? renderLoadingBlock("正在读取审计日志...") : ""}
            ${cache.errors.auditLogs ? renderEmptyState("审计日志读取失败", cache.errors.auditLogs) : ""}
            ${cache.auditLogs ? renderAuditLogList(auditLogs, "还没有仓库审计日志") : ""}
          </section>
        </aside>

        <section class="panel danger-zone">
          <div>
            <p class="eyebrow">危险操作区</p>
            <h2>删除仓库</h2>
            <p>删除后会移除仓库记录、本地裸 Git 仓库，以及这个仓库下的所有 Issue。这个操作不能撤销。</p>
          </div>
          <form class="danger-form" data-delete-repo data-owner="${escapeHtml(repo.owner)}" data-repo="${escapeHtml(repo.name)}">
            <label>
              <span>输入 ${escapeHtml(repo.name)} 确认删除</span>
              <input name="confirmName" autocomplete="off" placeholder="完整仓库名" />
            </label>
            <div class="form-message" data-form-message></div>
            <button class="primary-button danger-button" type="submit">删除这个仓库</button>
          </form>
        </section>
      </section>
    `
  );
}

function renderRepoIssueSettingsPage() {
  const repo = findRepoFromRoute();
  if (!repo) return renderNotFound();

  if (!repo.canAdmin) {
    return renderRepoFrame(
      repo,
      `<section class="settings-layout settings-single">${
        state.auth.user
          ? renderEmptyState("只有仓库拥有者可以管理 Issue 配置", "标签、模板和默认负责人会影响仓库协作流程。")
          : renderLoginRequired("登录后才能管理 Issue 配置", "只有仓库拥有者可以访问这个页面。")
      }</section>`
    );
  }

  const cache = getRepoCache(repo);
  ensureRepoIssueMeta(repo, cache);
  const meta = cache.issueMeta;
  const flash = state.flash?.route === location.pathname ? state.flash.text : "";

  return renderRepoFrame(
    repo,
    `
      <section class="settings-layout issue-settings-layout">
        <div class="settings-main">
          <section class="panel repo-form settings-form">
            <div class="panel-head">
              <div>
                <p class="eyebrow">Issue 配置</p>
                <h2>标签管理</h2>
              </div>
              <a class="soft-button" href="${repoUrl(repo)}/settings" data-link>返回仓库设置</a>
            </div>
            ${flash ? `<div class="form-message success">${escapeHtml(flash)}</div>` : ""}
            ${cache.loading.issueMeta && !meta ? renderLoadingBlock("正在读取 Issue 配置...") : ""}
            ${cache.errors.issueMeta ? renderEmptyState("Issue 配置读取失败", cache.errors.issueMeta) : ""}
            ${meta ? renderIssueLabelManager(repo, meta.labels || []) : ""}
          </section>
          ${meta ? renderIssueTemplateManager(repo, meta) : ""}
        </div>
        <aside class="settings-side">
          <section class="panel settings-panel">
            <p class="eyebrow">负责人</p>
            <h2>可指派成员</h2>
            <p>负责人来自仓库 owner 和协作者。需要更多负责人时，先在仓库设置里添加协作者。</p>
            <div class="assignee-list">
              ${meta ? (meta.assignees || []).map((user) => `<span>${escapeHtml(user.username)}</span>`).join("") : ""}
            </div>
          </section>
          <section class="panel settings-panel">
            <p class="eyebrow">模板</p>
            <h2>用于新建 Issue</h2>
            <p>模板会预填类型、正文、标签和负责人；提交前仍然可以手动调整。</p>
          </section>
        </aside>
      </section>
    `
  );
}

function renderIssueLabelManager(repo, labels) {
  return `
    <form class="mini-form label-create-form" data-create-issue-label data-owner="${escapeHtml(repo.owner)}" data-repo="${escapeHtml(repo.name)}">
      <label>
        <span>标签名</span>
        <input name="name" placeholder="例如：性能" required />
      </label>
      <label>
        <span>颜色</span>
        <input name="color" type="color" value="#64748b" />
      </label>
      <label>
        <span>说明</span>
        <input name="description" placeholder="这个标签用于什么问题" />
      </label>
      <div class="form-message" data-form-message></div>
      <button class="primary-button" type="submit">新增标签</button>
    </form>
    <div class="label-manage-list">
      ${
        labels.length
          ? labels.map((label) => renderIssueLabelRow(repo, label)).join("")
          : renderEmptyState("还没有标签", "先创建几个常用标签，例如缺陷、需求、文档。")
      }
    </div>
  `;
}

function renderIssueLabelRow(repo, label) {
  return `
    <form class="label-manage-row" data-update-issue-label data-owner="${escapeHtml(repo.owner)}" data-repo="${escapeHtml(repo.name)}" data-id="${escapeHtml(label.id)}">
      <span class="issue-label-swatch" style="background:${escapeHtml(label.color)}"></span>
      <input name="name" value="${escapeHtml(label.name)}" required />
      <input name="color" type="color" value="${escapeHtml(label.color)}" />
      <input name="description" value="${escapeHtml(label.description || "")}" placeholder="标签说明" />
      <button class="soft-button" type="submit">保存</button>
      <button class="soft-button danger-text" type="button" data-delete-issue-label data-owner="${escapeHtml(repo.owner)}" data-repo="${escapeHtml(repo.name)}" data-id="${escapeHtml(label.id)}">删除</button>
      <div class="form-message" data-form-message></div>
    </form>
  `;
}

function renderIssueTemplateManager(repo, meta) {
  const labels = meta.labels || [];
  const assignees = meta.assignees || [];
  const templates = meta.templates || [];
  return `
    <section class="panel repo-form settings-form">
      <div class="panel-head">
        <div>
          <p class="eyebrow">Issue 模板</p>
          <h2>新建模板</h2>
        </div>
      </div>
      <form class="issue-form template-form" data-create-issue-template data-owner="${escapeHtml(repo.owner)}" data-repo="${escapeHtml(repo.name)}">
        <div class="form-row">
          <label>
            <span>模板标题</span>
            <input name="title" placeholder="例如：性能问题" required />
          </label>
          <label>
            <span>默认类型</span>
            <select name="type">
              ${issueTypeLabels.map((type) => `<option>${escapeHtml(type)}</option>`).join("")}
            </select>
          </label>
        </div>
        <label>
          <span>正文模板</span>
          <textarea name="body" rows="5" placeholder="写下模板里的提问结构。"></textarea>
        </label>
        ${renderCheckboxGroup("默认标签", "labels", labels, [], "name", "name", "label-choice-grid")}
        ${renderCheckboxGroup("默认负责人", "assignees", assignees, [], "username", "username", "label-choice-grid")}
        <div class="form-message" data-form-message></div>
        <button class="primary-button" type="submit">新增模板</button>
      </form>
      <div class="template-list">
        ${
          templates.length
            ? templates.map((template) => renderIssueTemplateRow(repo, template, labels, assignees)).join("")
            : renderEmptyState("还没有模板", "模板会让新建 Issue 更快，也能减少沟通来回。")
        }
      </div>
    </section>
  `;
}

function renderIssueTemplateRow(repo, template, labels, assignees) {
  return `
    <form class="template-row" data-update-issue-template data-owner="${escapeHtml(repo.owner)}" data-repo="${escapeHtml(repo.name)}" data-id="${escapeHtml(template.id)}">
      <div class="form-row">
        <label>
          <span>标题</span>
          <input name="title" value="${escapeHtml(template.title)}" required />
        </label>
        <label>
          <span>类型</span>
          <select name="type">
            ${issueTypeLabels.map((type) => `<option ${template.type === type ? "selected" : ""}>${escapeHtml(type)}</option>`).join("")}
          </select>
        </label>
      </div>
      <label>
        <span>正文</span>
        <textarea name="body" rows="4">${escapeHtml(template.body || "")}</textarea>
      </label>
      ${renderCheckboxGroup("标签", "labels", labels, template.labels || [], "name", "name", "label-choice-grid")}
      ${renderCheckboxGroup("负责人", "assignees", assignees, template.assignees || [], "username", "username", "label-choice-grid")}
      <div class="template-actions">
        <button class="soft-button" type="submit">保存模板</button>
        <button class="soft-button danger-text" type="button" data-delete-issue-template data-owner="${escapeHtml(repo.owner)}" data-repo="${escapeHtml(repo.name)}" data-id="${escapeHtml(template.id)}">删除模板</button>
      </div>
      <div class="form-message" data-form-message></div>
    </form>
  `;
}

function renderCheckboxGroup(title, name, items, selected = [], valueKey = "name", labelKey = "name", className = "label-choice-grid") {
  const selectedSet = new Set((selected || []).map((item) => String(item).toLowerCase()));
  return `
    <fieldset class="${escapeHtml(className)}">
      <legend>${escapeHtml(title)}</legend>
      ${
        items.length
          ? items
              .map((item) => {
                const value = item[valueKey];
                const checked = selectedSet.has(String(value).toLowerCase()) ? "checked" : "";
                return `
                  <label>
                    <input type="checkbox" name="${escapeHtml(name)}" value="${escapeHtml(value)}" ${checked} />
                    <span>${escapeHtml(item[labelKey])}</span>
                  </label>
                `;
              })
              .join("")
          : `<p class="permission-note">暂无可选项。</p>`
      }
    </fieldset>
  `;
}

const webhookEventOptions = [
  { value: "push", label: "Git push" },
  { value: "issues", label: "Issue" },
  { value: "pull_request", label: "合并请求" },
];

function renderWebhookEventChoices(selected = ["push"]) {
  const selectedSet = new Set((selected.length ? selected : ["push"]).map((item) => String(item).toLowerCase()));
  return `
    <fieldset class="webhook-event-grid">
      <legend>触发事件</legend>
      ${webhookEventOptions
        .map(
          (item) => `
            <label>
              <input type="checkbox" name="events" value="${escapeHtml(item.value)}" ${selectedSet.has(item.value) ? "checked" : ""} />
              <span>${escapeHtml(item.label)}</span>
            </label>
          `
        )
        .join("")}
    </fieldset>
  `;
}

function webhookEventLabel(value) {
  return webhookEventOptions.find((item) => item.value === value)?.label || value;
}

function renderWebhookManager(repo, webhooks, deliveries) {
  return `
    <section class="panel settings-panel webhook-panel">
      <p class="eyebrow">Webhook</p>
      <h2>推送到外部服务</h2>
      <form class="mini-form webhook-create-form" data-create-webhook data-owner="${escapeHtml(repo.owner)}" data-repo="${escapeHtml(repo.name)}">
        <label>
          <span>Payload URL</span>
          <input name="url" type="url" placeholder="https://example.com/zhua-webhook" required />
        </label>
        <label>
          <span>Secret</span>
          <input name="secret" type="password" autocomplete="new-password" placeholder="可选，用于签名" />
        </label>
        ${renderWebhookEventChoices(["push"])}
        <label class="checkbox-row compact-check">
          <input type="checkbox" name="active" checked />
          <span>启用</span>
        </label>
        <div class="form-message" data-form-message></div>
        <button class="primary-button" type="submit">添加 webhook</button>
      </form>
      <div class="webhook-list">
        ${webhooks.length ? webhooks.map((webhook) => renderWebhookRow(repo, webhook)).join("") : renderEmptyState("还没有 webhook", "添加后，Git push 会向指定地址发送 JSON payload。")}
      </div>
      <div class="webhook-delivery-list">
        <h3>最近投递</h3>
        ${
          deliveries.length
            ? deliveries.slice(0, 6).map(renderWebhookDeliveryRow).join("")
            : `<p class="settings-note">还没有投递记录。创建 webhook 后，下一次 Git push 会生成记录。</p>`
        }
      </div>
    </section>
  `;
}

function renderWebhookRow(repo, webhook) {
  return `
    <form class="webhook-row" data-update-webhook data-owner="${escapeHtml(repo.owner)}" data-repo="${escapeHtml(repo.name)}" data-id="${escapeHtml(webhook.id)}">
      <div class="webhook-row-head">
        <strong>${escapeHtml(webhook.url)}</strong>
        <span>${webhook.active ? "已启用" : "已停用"} · ${(webhook.events || []).map(webhookEventLabel).map(escapeHtml).join("、")} · ${webhook.hasSecret ? "已设置 secret" : "未设置 secret"}</span>
      </div>
      <label>
        <span>URL</span>
        <input name="url" type="url" value="${escapeHtml(webhook.url)}" required />
      </label>
      <label>
        <span>Secret</span>
        <input name="secret" type="password" autocomplete="new-password" placeholder="留空表示不修改" />
      </label>
      ${renderWebhookEventChoices(webhook.events || ["push"])}
      <label class="checkbox-row compact-check">
        <input type="checkbox" name="active" ${webhook.active ? "checked" : ""} />
        <span>启用</span>
      </label>
      <div class="webhook-row-actions">
        <div class="form-message" data-form-message></div>
        <button class="soft-button" type="submit">保存</button>
        <button class="soft-button danger-text" type="button" data-delete-webhook data-owner="${escapeHtml(repo.owner)}" data-repo="${escapeHtml(repo.name)}" data-id="${escapeHtml(webhook.id)}">删除</button>
      </div>
    </form>
  `;
}

function renderWebhookDeliveryRow(delivery) {
  const statusLabel = delivery.status === "success" ? "成功" : delivery.status === "pending" ? "等待中" : "失败";
  const statusClass = delivery.status === "success" ? "success" : delivery.status === "pending" ? "neutral" : "danger";
  const detail = delivery.statusCode ? `${delivery.statusCode} · ${delivery.durationMs || 0}ms` : delivery.error || `${delivery.durationMs || 0}ms`;
  return `
    <article class="webhook-delivery-row">
      <div>
        <strong>${escapeHtml(webhookEventLabel(delivery.event))}</strong>
        <span>${formatDate(delivery.createdAt)} · ${escapeHtml(detail)}</span>
      </div>
      <span class="status-pill ${statusClass}">${statusLabel}</span>
    </article>
  `;
}

function renderCollaboratorRow(repo, collaborator) {
  const permission = collaborator.permission === "write" ? "读写" : "只读";
  return `
    <article class="collaborator-row">
      <div>
        <strong>${escapeHtml(collaborator.username)}</strong>
        <span>${permission} · 添加于 ${formatDate(collaborator.createdAt)}</span>
      </div>
      <button class="soft-button danger-text" type="button" data-remove-collaborator data-owner="${escapeHtml(repo.owner)}" data-repo="${escapeHtml(repo.name)}" data-username="${escapeHtml(collaborator.username)}">移除</button>
    </article>
  `;
}

function collaboratorInvitationStatusLabel(status) {
  if (status === "accepted") return "已接受";
  if (status === "declined") return "已拒绝";
  if (status === "canceled") return "已取消";
  return "待确认";
}

function renderCollaboratorInvitationAdminRow(repo, invitation) {
  const permission = invitation.permission === "write" ? "读写" : "只读";
  const pending = invitation.status === "pending";
  return `
    <article class="collaborator-row collaborator-invitation-admin-row">
      <div>
        <strong>${escapeHtml(invitation.username)}</strong>
        <span>${permission} · ${collaboratorInvitationStatusLabel(invitation.status)} · 邀请于 ${formatDate(invitation.createdAt)}</span>
      </div>
      ${
        pending
          ? `<button class="soft-button danger-text" type="button" data-cancel-collaborator-invitation data-owner="${escapeHtml(repo.owner)}" data-repo="${escapeHtml(repo.name)}" data-id="${escapeHtml(invitation.id)}">取消邀请</button>`
          : `<span class="status-pill">${collaboratorInvitationStatusLabel(invitation.status)}</span>`
      }
    </article>
  `;
}

function renderAllIssuesPage() {
  const filters = getIssueFilters();
  const key = issueListPath("/api/issues", filters);
  const listState = ensureIssueList(state.issueLists, key, key, ["issues"]);
  const payload = listState.data || {};
  const issues = payload.issues || [];
  const counts = payload.counts || { open: 0, closed: 0 };
  const pagination = payload.pagination || { page: filters.page, pageSize: 20, total: 0, totalPages: 1 };

  return `
    <section class="page-head plain-head">
      <div>
        <p class="eyebrow">全站议题</p>
        <h1>把问题、需求和讨论集中处理</h1>
        <p>这里汇总本地所有仓库的 Issue。第一版先做状态、类型和关键词筛选。</p>
      </div>
    </section>
    <section class="issues-layout">
      ${renderIssueFilterPanel(filters, "/issues")}
      <div class="panel issues-panel">
        ${renderIssueListHeader("全部议题", counts, pagination.total)}
        ${listState.loading && !listState.data ? renderLoadingBlock("正在读取议题...") : ""}
        ${listState.error ? renderEmptyState("议题读取失败", listState.error) : ""}
        ${listState.data ? renderIssueList(issues, { showRepo: true }) : ""}
        ${listState.data ? renderPagination("/issues", filters, pagination) : ""}
      </div>
    </section>
  `;
}

function renderRepoIssuesPage() {
  const repo = findRepoFromRoute();
  if (!repo) return renderNotFound();

  const filters = getIssueFilters();
  const cache = getRepoCache(repo);
  const path = issueListPath(`${repoApiBase(repo)}/issues`, filters);
  const listState = ensureIssueList(cache.issueLists, path, path, ["repoIssues"]);
  if (repo.canWrite) ensureRepoIssueMeta(repo, cache);
  const payload = listState.data || {};
  const issues = payload.issues || [];
  const counts = payload.counts || { open: 0, closed: 0 };
  const pagination = payload.pagination || { page: filters.page, pageSize: 20, total: 0, totalPages: 1 };
  const bulkFormId = `issue-bulk-${repo.id}`;

  return renderRepoFrame(
    repo,
    `
      <section class="issues-layout repo-issues-layout">
        ${renderIssueFilterPanel(filters, `${repoUrl(repo)}/issues`)}
        <div class="panel issues-panel">
          ${renderIssueListHeader(`${escapeHtml(repo.name)} 的议题`, counts, pagination.total)}
          ${listState.loading && !listState.data ? renderLoadingBlock("正在读取仓库议题...") : ""}
          ${listState.error ? renderEmptyState("议题读取失败", listState.error) : ""}
          ${listState.data ? renderIssueBulkPanel(repo, issues, cache, bulkFormId) : ""}
          ${listState.data ? renderIssueList(issues, { showRepo: false, bulkFormId }) : ""}
          ${listState.data ? renderPagination(`${repoUrl(repo)}/issues`, filters, pagination) : ""}
        </div>
      </section>
      ${renderNewIssueForm(repo)}
    `
  );
}

function renderRepoPullsPage() {
  const repo = findRepoFromRoute();
  if (!repo) return renderNotFound();
  const cache = getRepoCache(repo);
  const filters = getPullFilters();
  const listState = ensureRepoPullList(repo, cache, filters);
  const payload = listState.data || {};
  const pulls = payload.pullRequests || [];
  const pagination = payload.pagination || { page: filters.page, pageSize: 20, total: 0, totalPages: 1 };

  return renderRepoFrame(
    repo,
    `
      <section class="pulls-layout">
        ${renderPullFilterPanel(filters, `${repoUrl(repo)}/pulls`)}
        <div class="panel pulls-panel">
          <div class="panel-head">
            <div>
              <p class="eyebrow">Pull Request</p>
              <h2>合并请求</h2>
            </div>
            <a class="primary-button" href="${repoUrl(repo)}/pulls/new" data-link>${icon("plus")}新建</a>
          </div>
          ${renderPullCounts(payload.counts || { open: 0, merged: 0, closed: 0 }, pagination.total)}
          ${listState.loading && !listState.data ? renderLoadingBlock("正在读取合并请求...") : ""}
          ${listState.error ? renderEmptyState("合并请求读取失败", listState.error) : ""}
          ${listState.data ? renderPullList(repo, pulls) : ""}
          ${listState.data ? renderPagination(`${repoUrl(repo)}/pulls`, filters, pagination) : ""}
        </div>
      </section>
    `
  );
}

function renderPullList(repo, pulls) {
  if (!pulls.length) {
    return renderEmptyState("还没有合并请求", "创建一个合并请求，把分支上的改动组织成可讨论、可合并的协作记录。");
  }

  return `
    <div class="pull-list">
      ${pulls
        .map(
          (pullRequest) => `
            <article class="pull-row">
              <div>
                <div class="pull-title-line">
                  ${renderPullStatusPill(pullRequest)}
                  <a href="${repoUrl(repo)}/pulls/${pullRequest.number}" data-link>${escapeHtml(pullRequest.title)}</a>
                </div>
                <p>#${pullRequest.number} · ${escapeHtml(pullRequest.author)} · ${escapeHtml(pullRequest.headBranch)} → ${escapeHtml(pullRequest.baseBranch)} · ${formatDate(pullRequest.updatedAt)}</p>
                ${renderPullReviewBadges(pullRequest)}
              </div>
              <span>${pullRequest.commentCount || 0} 评论</span>
            </article>
          `
        )
        .join("")}
    </div>
  `;
}

function renderPullReviewBadges(pullRequest) {
  const summary = pullRequest.reviewSummary || { approved: 0, changesRequested: 0, commented: 0 };
  const total = (summary.approved || 0) + (summary.changesRequested || 0) + (summary.commented || 0);
  if (!total) {
    return `<div class="pull-review-badges empty"><span>暂无审阅</span></div>`;
  }
  return `
    <div class="pull-review-badges" aria-label="审阅结论汇总">
      ${summary.approved ? `<span class="approved">已批准 ${summary.approved}</span>` : ""}
      ${summary.changesRequested ? `<span class="changes-requested">请求修改 ${summary.changesRequested}</span>` : ""}
      ${summary.commented ? `<span>审阅评论 ${summary.commented}</span>` : ""}
    </div>
  `;
}

function renderPullCounts(counts, total) {
  return `
    <div class="issue-counts pull-counts">
      <span>${counts.open || 0} 开放</span>
      <span>${counts.merged || 0} 已合并</span>
      <span>${counts.closed || 0} 已关闭</span>
      <strong>${total || 0} 条结果</strong>
    </div>
  `;
}

function renderPullFilterPanel(filters, baseUrl) {
  return `
    <aside class="filter-panel issue-filter-panel">
      <form class="stacked-form" data-pull-filter data-base-url="${escapeHtml(baseUrl)}">
        <label>
          <span>关键词</span>
          <input name="q" value="${escapeHtml(filters.q)}" placeholder="标题、说明、分支" />
        </label>
        <label>
          <span>状态</span>
          <select name="status">
            <option value="open" ${filters.status === "open" ? "selected" : ""}>开放</option>
            <option value="merged" ${filters.status === "merged" ? "selected" : ""}>已合并</option>
            <option value="closed" ${filters.status === "closed" ? "selected" : ""}>已关闭</option>
            <option value="all" ${filters.status === "all" ? "selected" : ""}>全部</option>
          </select>
        </label>
        <label>
          <span>作者</span>
          <input name="author" value="${escapeHtml(filters.author)}" placeholder="用户名" />
        </label>
        <button class="primary-button" type="submit">${icon("search")}筛选</button>
      </form>
    </aside>
  `;
}

function renderPushFilterPanel(filters, baseUrl, branches, authors) {
  return `
    <aside class="filter-panel issue-filter-panel">
      <form class="stacked-form" data-push-filter data-base-url="${escapeHtml(baseUrl)}">
        <label>
          <span>关键词</span>
          <input name="q" value="${escapeHtml(filters.q)}" placeholder="提交说明、分支、hash" />
        </label>
        <label>
          <span>分支</span>
          <select name="branch">
            <option value="">全部分支</option>
            ${branches
              .map((branch) => `<option value="${escapeHtml(branch)}" ${filters.branch === branch ? "selected" : ""}>${escapeHtml(branch)}</option>`)
              .join("")}
          </select>
        </label>
        <label>
          <span>作者 / 推送者</span>
          <input name="author" value="${escapeHtml(filters.author)}" list="push-authors" placeholder="用户名或提交作者" />
          <datalist id="push-authors">
            ${authors.map((author) => `<option value="${escapeHtml(author)}"></option>`).join("")}
          </datalist>
        </label>
        <button class="primary-button" type="submit">${icon("search")}筛选</button>
      </form>
    </aside>
  `;
}

function refChangeLabel(type) {
  return {
    create: "创建分支",
    update: "更新分支",
    force: "强制推送",
    delete: "删除分支",
  }[type] || "引用变更";
}

function renderRefActivityList(refActivities) {
  if (!refActivities.length) {
    return "";
  }

  return `
    <section class="ref-activity-block">
      <h3>引用变更</h3>
      <div class="ref-activity-list">
        ${refActivities
          .map(
            (item) => `
              <article class="ref-activity-row ${escapeHtml(item.changeType)}">
                <strong>${escapeHtml(refChangeLabel(item.changeType))}</strong>
                <span>${escapeHtml(item.branch || item.refName)} · ${escapeHtml(shortCommitHash(item.oldHash))} → ${escapeHtml(shortCommitHash(item.newHash))}</span>
                <time>${escapeHtml(item.actor)} · ${formatDate(item.createdAt)}</time>
              </article>
            `
          )
          .join("")}
      </div>
    </section>
  `;
}

function renderPushList(repo, pushes) {
  if (!pushes.length) {
    return renderEmptyState("还没有匹配的推送记录", "通过 HTTP push 推送新提交后，这里会按分支和作者记录活动。");
  }

  return `
    <div class="push-list">
      ${pushes
        .map(
          (push) => `
            <article class="push-row">
              <div>
                <div class="push-title-line">
                  <code>${escapeHtml(shortCommitHash(push.commitHash))}</code>
                  <strong>${escapeHtml(push.message || "未命名提交")}</strong>
                </div>
                <p>${escapeHtml(push.branch || repo.defaultBranch || "main")} · ${escapeHtml(push.author || push.actor)} · ${formatDate(push.committedAt)}</p>
              </div>
              <span>由 ${escapeHtml(push.actor || push.author)} 推送 · ${formatDate(push.pushedAt)}</span>
            </article>
          `
        )
        .join("")}
    </div>
  `;
}

function renderPagination(baseUrl, filters, pagination) {
  if (!pagination || pagination.totalPages <= 1) return "";
  const current = pagination.page || 1;
  const totalPages = pagination.totalPages || 1;
  const linkFor = (page) => {
    const nextFilters = { ...filters, page };
    const keys = Object.hasOwn(filters, "assignee")
      ? ["q", "status", "type", "repoId", "author", "label", "assignee", "page"]
      : Object.hasOwn(filters, "branch")
        ? ["q", "status", "repoId", "branch", "review", "author", "page", "pageSize"]
        : Object.hasOwn(filters, "visibility")
          ? ["q", "language", "visibility", "sort", "page", "pageSize"]
          : ["q", "status", "repoId", "author", "page"];
    const params = listQueryParams(nextFilters, keys);
    return `${baseUrl}${params.toString() ? `?${params}` : ""}`;
  };
  return `
    <nav class="pagination-bar" aria-label="分页">
      <a class="soft-button ${current <= 1 ? "disabled" : ""}" href="${current <= 1 ? "#" : linkFor(current - 1)}" ${current <= 1 ? "" : "data-link"}>上一页</a>
      <span>第 ${current} / ${totalPages} 页</span>
      <a class="soft-button ${current >= totalPages ? "disabled" : ""}" href="${current >= totalPages ? "#" : linkFor(current + 1)}" ${current >= totalPages ? "" : "data-link"}>下一页</a>
    </nav>
  `;
}

function renderNewPullPage() {
  const repo = findRepoFromRoute();
  if (!repo) return renderNotFound();
  if (!state.auth.user) {
    return renderRepoFrame(repo, renderLoginRequired("登录后才能创建合并请求", "合并请求需要记录创建者身份。"));
  }
  const branches = Array.isArray(repo.branches) && repo.branches.length ? repo.branches : [repo.defaultBranch || "main"];
  const baseBranch = repo.defaultBranch || branches[0] || "main";
  const headBranches = branches.filter((branch) => branch !== baseBranch);
  const issues = state.data.issues.filter((issue) => issue.repoId === repo.id && issue.status === "open");

  return renderRepoFrame(
    repo,
    `
      <section class="form-layout">
        <form class="panel repo-form" data-create-pull data-owner="${escapeHtml(repo.owner)}" data-repo="${escapeHtml(repo.name)}">
          <div class="panel-head">
            <div>
              <p class="eyebrow">新建合并请求</p>
              <h2>选择分支并说明这次改动</h2>
            </div>
          </div>
          <div class="form-row">
            <label>
              <span>目标分支</span>
              <select name="baseBranch">
                ${branches.map((branch) => `<option value="${escapeHtml(branch)}" ${branch === baseBranch ? "selected" : ""}>${escapeHtml(branch)}</option>`).join("")}
              </select>
            </label>
            <label>
              <span>来源分支</span>
              <select name="headBranch">
                ${(headBranches.length ? headBranches : branches)
                  .map((branch) => `<option value="${escapeHtml(branch)}">${escapeHtml(branch)}</option>`)
                  .join("")}
              </select>
            </label>
          </div>
          <label>
            <span>标题</span>
            <input name="title" placeholder="例如：整理中文贡献指南" required />
          </label>
          <label>
            <span>说明</span>
            <textarea name="body" rows="5" placeholder="说明改了什么、为什么改、需要重点看哪里。"></textarea>
          </label>
          <label>
            <span>关联 Issue</span>
            <select name="issueNumber">
              <option value="">暂不关联</option>
              ${issues
                .map((issue) => `<option value="${issue.number}">#${issue.number} ${escapeHtml(issue.title)}</option>`)
                .join("")}
            </select>
          </label>
          <div class="form-message" data-form-message></div>
          <button class="primary-button" type="submit">${icon("plus")}创建合并请求</button>
        </form>
        <aside class="new-repo-notes">
          <h2>第一版 PR 会记录</h2>
          <ul>
            <li>目标分支和来源分支</li>
            <li>提交和文件差异概览</li>
            <li>评论时间线</li>
            <li>可合并 / 有冲突 / 已合并状态</li>
          </ul>
        </aside>
      </section>
    `
  );
}

function renderPullDetailPage() {
  const repo = findRepoFromRoute();
  if (!repo) return renderNotFound();
  const cache = getRepoCache(repo);
  ensurePullDetail(repo, cache, state.route.number);
  const pullRequest = cache.pullDetails[state.route.number];
  const loading = cache.loading[`pull:${state.route.number}`];
  const error = cache.errors[`pull:${state.route.number}`];

  if (loading && !pullRequest) return renderRepoFrame(repo, renderLoadingBlock("正在读取合并请求..."));
  if (error) return renderRepoFrame(repo, renderEmptyState("合并请求读取失败", error));
  if (!pullRequest) return renderRepoFrame(repo, renderLoadingBlock("准备读取合并请求..."));

  return renderRepoFrame(
    repo,
    `
      <section class="pull-detail-layout">
        <div class="pull-main">
          <section class="panel pull-title-panel">
            <div class="issue-title-line">
              <h1>${escapeHtml(pullRequest.title)} <span>#${pullRequest.number}</span></h1>
              ${renderPullStatusPill(pullRequest)}
            </div>
            <p>${escapeHtml(pullRequest.author)} 请求将 ${escapeHtml(pullRequest.headBranch)} 合并到 ${escapeHtml(pullRequest.baseBranch)}，最后更新于 ${formatDate(pullRequest.updatedAt)}。</p>
            ${renderPullSubnav(repo, pullRequest, "conversation")}
          </section>
          ${renderPullStatusNotice(repo, pullRequest)}
          ${renderPullBody(pullRequest)}
          ${renderPullCompare(pullRequest)}
          ${renderPullConflictPanel(pullRequest)}
          ${renderPullReviews(repo, pullRequest)}
          ${renderPullComments(repo, pullRequest)}
          ${renderPullCommentForm(repo, pullRequest)}
        </div>
        <aside class="issue-side">
          ${renderSubscriptionPanel("pull", repo, pullRequest)}
          ${renderPullIssuePanel(repo, pullRequest)}
          ${renderPullMetaPanel(repo, pullRequest)}
        </aside>
      </section>
    `
  );
}

function renderPullFilesPage() {
  const repo = findRepoFromRoute();
  if (!repo) return renderNotFound();
  const cache = getRepoCache(repo);
  ensurePullDetail(repo, cache, state.route.number);
  const pullRequest = cache.pullDetails[state.route.number];
  const loading = cache.loading[`pull:${state.route.number}`];
  const error = cache.errors[`pull:${state.route.number}`];

  if (loading && !pullRequest) return renderRepoFrame(repo, renderLoadingBlock("正在读取文件改动..."));
  if (error) return renderRepoFrame(repo, renderEmptyState("文件改动读取失败", error));
  if (!pullRequest) return renderRepoFrame(repo, renderLoadingBlock("准备读取文件改动..."));

  return renderRepoFrame(
    repo,
    `
      <section class="pull-files-layout">
        <div class="panel pull-title-panel">
          <div class="issue-title-line">
            <h1>${escapeHtml(pullRequest.title)} <span>#${pullRequest.number}</span></h1>
            ${renderPullStatusPill(pullRequest)}
          </div>
          <p>${escapeHtml(pullRequest.headBranch)} → ${escapeHtml(pullRequest.baseBranch)} 的文件改动和行级评论。</p>
          ${renderPullSubnav(repo, pullRequest, "files")}
        </div>
        ${renderPullDiff(repo, pullRequest)}
        ${renderPullLineComments(repo, pullRequest)}
        ${renderPullLineCommentForm(repo, pullRequest)}
      </section>
    `
  );
}

function renderPullSubnav(repo, pullRequest, active) {
  const base = `${repoUrl(repo)}/pulls/${pullRequest.number}`;
  const files = pullRequest.compare?.files?.length || 0;
  return `
    <nav class="pull-subnav" aria-label="合并请求视图">
      <a class="${active === "conversation" ? "active" : ""}" href="${base}" data-link>会话</a>
      <a class="${active === "files" ? "active" : ""}" href="${base}/files" data-link>文件改动 ${files}</a>
    </nav>
  `;
}

function renderPullStatusPill(pullRequest) {
  const stateName = pullRequest.mergeState || "clean";
  return `<span class="status-pill pull-${escapeHtml(stateName)}">${escapeHtml(pullRequest.mergeStateLabel || "可合并")}</span>`;
}

function renderPullStatusNotice(repo, pullRequest) {
  const summary = pullRequest.reviewSummary || { approved: 0, changesRequested: 0, commented: 0 };
  const messages = [];
  if (pullRequest.status === "merged") messages.push(`已由 ${pullRequest.mergedBy || "维护者"} 合并。`);
  else if (pullRequest.mergeState === "conflict") messages.push("当前存在冲突，需要先在来源分支解决。");
  else if (pullRequest.status === "open") messages.push(repo.canWrite ? "当前可合并，合并前建议检查 diff 和审阅意见。" : "等待仓库维护者合并。");
  if (summary.changesRequested) messages.push(`${summary.changesRequested} 条审阅请求修改。`);
  if (summary.approved) messages.push(`${summary.approved} 条审阅已批准。`);
  return `
    <section class="pull-status-notice">
      <strong>${escapeHtml(pullRequest.mergeStateLabel || "合并状态")}</strong>
      <span>${escapeHtml(messages.join(" "))}</span>
    </section>
  `;
}

function renderPullBody(pullRequest) {
  return `
    <article class="timeline-card">
      <div class="timeline-head">
        <strong>${escapeHtml(pullRequest.author)}</strong>
        <span>创建于 ${formatDate(pullRequest.createdAt)}</span>
      </div>
      <div class="timeline-body">${escapeHtml(pullRequest.body || "这个合并请求还没有说明。").replace(/\n/g, "<br />")}</div>
    </article>
  `;
}

function renderPullCompare(pullRequest) {
  const compare = pullRequest.compare || { commits: [], files: [], ahead: 0, behind: 0 };
  return `
    <section class="panel pull-compare-panel">
      <div class="panel-head">
        <div>
          <p class="eyebrow">分支对比</p>
          <h2>${escapeHtml(pullRequest.headBranch)} → ${escapeHtml(pullRequest.baseBranch)}</h2>
        </div>
        <div class="issue-counts">
          <span>${compare.ahead || 0} 个提交领先</span>
          <span>${compare.behind || 0} 个提交落后</span>
        </div>
      </div>
      <div class="commit-list">
        ${(compare.commits || [])
          .map(
            (commit) =>
              `<article class="commit-row"><div><strong>${escapeHtml(commit.message)}</strong><span>${escapeHtml(commit.author)} · ${formatDate(commit.date)}</span></div><code>${escapeHtml(commit.hash)}</code></article>`
          )
          .join("") || renderEmptyState("没有新增提交", "来源分支相对目标分支没有新增提交。")}
      </div>
      ${renderPullFileList(compare.files || [])}
      <a class="soft-button pull-files-link" href="${location.pathname}/files" data-link>查看完整 diff</a>
    </section>
  `;
}

function renderPullFileList(files = []) {
  return `
    <div class="pull-file-list">
      ${(files || [])
        .map((file) => {
          const label = file.previousPath ? `${file.previousPath} → ${file.path}` : file.path;
          const statusLabel = commitStatusLabel(file.status);
          return `
            <div class="pull-file-row">
              <strong class="commit-file-status ${commitStatusClass(file.status)}" aria-label="文件状态：${escapeHtml(statusLabel)}">${escapeHtml(statusLabel)}</strong>
              <span title="${escapeHtml(label)}">${escapeHtml(label)}</span>
            </div>
          `;
        })
        .join("")}
    </div>
  `;
}

function renderPullConflictPanel(pullRequest) {
  if (pullRequest.mergeState !== "conflict") return "";
  const conflicts = pullRequest.conflicts || { files: [], message: "", diff: "" };
  return `
    <section class="panel pull-conflict-panel">
      <div class="panel-head">
        <div>
          <p class="eyebrow">冲突详情</p>
          <h2>自动合并被阻止</h2>
        </div>
        <strong>${conflicts.files?.length || 0} 个冲突文件</strong>
      </div>
      <p>${escapeHtml(conflicts.message || "来源分支和目标分支存在冲突，需要先在分支上解决。")}</p>
      <div class="pull-file-list">
        ${(conflicts.files || []).map((file) => `<div><span>冲突</span><strong>${escapeHtml(file.path)}</strong></div>`).join("")}
      </div>
      ${conflicts.diff ? `<div class="diff-panel"><div class="diff-view">${renderDiff(conflicts.diff)}</div></div>` : ""}
    </section>
  `;
}

function reviewStateLabel(state) {
  return {
    approved: "批准",
    changes_requested: "请求修改",
    commented: "评论",
  }[state] || "评论";
}

function renderPullReviews(repo, pullRequest) {
  const reviews = pullRequest.reviews || [];
  const summary = pullRequest.reviewSummary || { approved: 0, changesRequested: 0, commented: 0 };
  const reviewFilter = state.route.params.get("review") || "all";
  const visibleReviews = reviewFilter === "all" ? reviews : reviews.filter((review) => review.state === reviewFilter);
  const reviewBase = `${repoUrl(repo)}/pulls/${pullRequest.number}`;
  const reviewFilterLink = (value) => `${reviewBase}${value === "all" ? "" : `?review=${encodeURIComponent(value)}`}`;
  return `
    <section class="panel pull-review-panel">
      <div class="panel-head">
        <div>
          <p class="eyebrow">审阅</p>
          <h2>批准、请求修改和评审意见</h2>
        </div>
        <div class="issue-counts">
          <span>${summary.approved || 0} 批准</span>
          <span>${summary.changesRequested || 0} 请求修改</span>
        </div>
      </div>
      <nav class="review-filter-tabs">
        <a class="${reviewFilter === "all" ? "active" : ""}" href="${reviewFilterLink("all")}" data-link>全部 ${reviews.length}</a>
        <a class="${reviewFilter === "approved" ? "active" : ""}" href="${reviewFilterLink("approved")}" data-link>批准 ${summary.approved || 0}</a>
        <a class="${reviewFilter === "changes_requested" ? "active" : ""}" href="${reviewFilterLink("changes_requested")}" data-link>请求修改 ${summary.changesRequested || 0}</a>
        <a class="${reviewFilter === "commented" ? "active" : ""}" href="${reviewFilterLink("commented")}" data-link>评论 ${summary.commented || 0}</a>
      </nav>
      <div class="review-list">
        ${
          visibleReviews.length
            ? visibleReviews.map(renderReview).join("")
            : renderEmptyState(reviews.length ? "没有匹配的审阅" : "还没有审阅", "可以先提交普通评论，也可以给出批准或请求修改。")
        }
      </div>
      ${renderPullReviewForm(repo, pullRequest)}
    </section>
  `;
}

function renderReview(review) {
  return `
    <article class="review-row review-${escapeHtml(review.state)}" id="review-${escapeHtml(review.id)}">
      <strong>${escapeHtml(reviewStateLabel(review.state))}</strong>
      <div>
        <span>${escapeHtml(review.author)} · ${formatDate(review.createdAt)} · <a href="#review-${escapeHtml(review.id)}">定位</a></span>
        ${review.body ? `<p>${escapeHtml(review.body).replace(/\n/g, "<br />")}</p>` : ""}
      </div>
    </article>
  `;
}

function renderPullReviewForm(repo, pullRequest) {
  if (!state.auth.user || pullRequest.status !== "open") return "";
  return `
    <form class="issue-form review-form" data-review-pull data-owner="${escapeHtml(repo.owner)}" data-repo="${escapeHtml(repo.name)}" data-number="${pullRequest.number}">
      <div class="form-row">
        <label>
          <span>审阅结论</span>
          <select name="state">
            <option value="commented">仅评论</option>
            <option value="approved">批准</option>
            <option value="changes_requested">请求修改</option>
          </select>
        </label>
      </div>
      <label>
        <span>审阅说明</span>
        <textarea name="body" rows="3" placeholder="写下测试结论、需要修改的点，或为什么可以合并。"></textarea>
      </label>
      <div class="form-message" data-form-message></div>
      <button class="primary-button" type="submit">提交审阅</button>
    </form>
  `;
}

function renderPullDiff(repo, pullRequest) {
  const compare = pullRequest.compare || { files: [], diff: "" };
  const files = compare.files || [];
  const commits = compare.commits || [];
  const stats = diffStats(compare.diff);
  const latestCommit = commits[commits.length - 1];
  const lineCommentCount = (pullRequest.lineComments || []).filter((comment) => !comment.deletedAt).length;
  return `
    <section class="panel pull-diff-panel">
      <div class="panel-head">
        <div>
          <p class="eyebrow">PR diff</p>
          <h2>${escapeHtml(pullRequest.headBranch)} → ${escapeHtml(pullRequest.baseBranch)}</h2>
        </div>
        <strong>${files.length} 个文件</strong>
      </div>
      <div class="pull-diff-summary" aria-label="PR 文件改动摘要">
        <span>${icon("file")}${files.length} 个文件</span>
        <span>${icon("branch")}${compare.ahead || commits.length || 0} 个提交</span>
        <span>${icon("discussion")}${lineCommentCount} 条行评</span>
        <span class="diff-stat-add">+${stats.added}</span>
        <span class="diff-stat-del">-${stats.deleted}</span>
        ${latestCommit?.hash ? `<code>${escapeHtml(shortCommitHash(latestCommit.hash))}</code>` : ""}
      </div>
      ${renderPullFileList(files)}
      <div class="diff-panel">
        <div class="diff-view">${compare.diff ? renderDiff(compare.diff, { lineComments: pullRequest.lineComments || [] }) : renderEmptyState("没有可展示的 diff", "来源分支相对目标分支没有文件差异。")}</div>
      </div>
    </section>
  `;
}

function renderPullLineComments(repo, pullRequest) {
  const comments = pullRequest.lineComments || [];
  return `
    <section class="panel line-comment-panel">
      <div class="panel-head">
        <div>
          <p class="eyebrow">行级评论</p>
          <h2>针对文件和行号讨论</h2>
        </div>
        <strong>${comments.length} 条</strong>
      </div>
      <div class="line-comment-list">
        ${
          comments.length
            ? comments.map((comment) => renderLineComment(repo, pullRequest, comment)).join("")
            : renderEmptyState("还没有行级评论", "选择文件和行号后，可以把意见落到具体改动上。")
        }
      </div>
    </section>
  `;
}

function renderLineComment(repo, pullRequest, comment) {
  const line = comment.side === "left" ? comment.oldLine : comment.newLine;
  const href = `${repoUrl(repo)}/pulls/${pullRequest.number}/files#line-comment-${encodeURIComponent(comment.id)}`;
  const deleted = Boolean(comment.deletedAt);
  const edited = !deleted && comment.updatedAt && comment.updatedAt !== comment.createdAt;
  return `
    <article class="line-comment-row ${deleted ? "is-deleted" : ""}">
      <strong>${escapeHtml(comment.filePath)}:${escapeHtml(line || "")}</strong>
      <div>
        <span>${escapeHtml(comment.author)} · ${comment.side === "left" ? "旧版本" : "新版本"} · ${formatDate(comment.createdAt)}${edited ? ` · 编辑于 ${formatDate(comment.updatedAt)}` : ""}${deleted ? ` · 删除于 ${formatDate(comment.deletedAt)}` : ""}</span>
        <p>${deleted ? "这条行评论已删除。" : escapeHtml(comment.body).replace(/\n/g, "<br />")}</p>
        <div class="comment-toolrow">
          <a href="${href}">定位到 diff</a>
          ${renderCommentActions("pull-line", repo, pullRequest.number, comment)}
        </div>
      </div>
    </article>
  `;
}

function renderPullLineCommentForm(repo, pullRequest) {
  if (!state.auth.user || pullRequest.status !== "open") return "";
  const files = pullRequest.compare?.files || [];
  if (!files.length) {
    return `
      <section class="panel line-comment-panel">
        ${renderEmptyState(
          "当前没有可评论的文件差异",
          "来源分支相对目标分支没有文件改动时，先用普通评论沟通，或继续推送新的提交。",
          `<a class="soft-button" href="${repoUrl(repo)}/pulls/${pullRequest.number}" data-link>返回会话</a>`
        )}
      </section>
    `;
  }
  return `
    <section class="panel line-comment-panel">
      <form class="issue-form" data-line-comment-pull data-owner="${escapeHtml(repo.owner)}" data-repo="${escapeHtml(repo.name)}" data-number="${pullRequest.number}">
        <div class="form-row">
          <label>
            <span>文件</span>
            <select name="filePath" required>
              ${files.map((file) => `<option value="${escapeHtml(file.path)}">${escapeHtml(file.path)}</option>`).join("")}
            </select>
          </label>
          <label>
            <span>版本侧</span>
            <select name="side">
              <option value="right">新版本</option>
              <option value="left">旧版本</option>
            </select>
          </label>
          <label>
            <span>行号</span>
            <input name="line" type="number" min="1" value="1" required />
          </label>
        </div>
        <label>
          <span>评论</span>
          <textarea name="body" rows="3" placeholder="指出这一行为什么需要调整，或记录已经确认的细节。" required></textarea>
        </label>
        <div class="form-message" data-form-message></div>
        <button class="primary-button" type="submit">评论到文件行</button>
      </form>
    </section>
  `;
}

function renderPullComments(repo, pullRequest) {
  return `
    <div class="timeline">
      ${(pullRequest.comments || []).map((comment) => renderComment(comment, { kind: "pull", repo, number: pullRequest.number })).join("")}
    </div>
  `;
}

function renderPullCommentForm(repo, pullRequest) {
  if (!state.auth.user) {
    return `<section class="panel comment-panel">${renderLoginRequired("登录后才能评论", "合并请求评论需要当前账号身份。")}</section>`;
  }

  return `
    <section class="panel comment-panel">
      <form class="issue-form" data-comment-pull data-owner="${escapeHtml(repo.owner)}" data-repo="${escapeHtml(repo.name)}" data-number="${pullRequest.number}">
        <label>
          <span>添加评论</span>
          <textarea name="body" rows="4" placeholder="补充评审意见、测试结论或合并前需要确认的点。" required></textarea>
        </label>
        <div class="form-message" data-form-message></div>
        <button class="primary-button" type="submit">提交评论</button>
      </form>
    </section>
  `;
}

function renderPullIssuePanel(repo, pullRequest) {
  const linkedIssues = pullRequest.linkedIssues || [];
  const linkedNumbers = new Set(linkedIssues.map((issue) => issue.number));
  const candidates = state.data.issues.filter((issue) => issue.repoId === repo.id && !linkedNumbers.has(issue.number));
  return `
    <section class="panel aside-panel pull-linked-panel">
      <h2>关联 Issue</h2>
      <div class="linked-issue-list">
        ${
          linkedIssues.length
            ? linkedIssues
                .map(
                  (issue) => `
                    <a href="${repoUrl(repo)}/issues/${issue.number}" data-link>
                      <strong>#${issue.number}</strong>
                      <span>${escapeHtml(issue.title)}</span>
                    </a>
                  `
                )
                .join("")
            : `<p class="permission-note">还没有关联 Issue。</p>`
        }
      </div>
      ${
        state.auth.user && candidates.length
          ? `
            <form class="mini-form" data-link-pull-issue data-owner="${escapeHtml(repo.owner)}" data-repo="${escapeHtml(repo.name)}" data-number="${pullRequest.number}">
              <select name="issueNumber">
                ${candidates
                  .map((issue) => `<option value="${issue.number}">#${issue.number} ${escapeHtml(issue.title)}</option>`)
                  .join("")}
              </select>
              <div class="form-message" data-form-message></div>
              <button class="soft-button" type="submit">关联</button>
            </form>
          `
          : ""
      }
    </section>
  `;
}

function renderPullMetaPanel(repo, pullRequest) {
  const canMerge = repo.canWrite && pullRequest.status === "open" && pullRequest.mergeState === "clean";
  const flash = state.flash?.route === location.pathname ? state.flash.text : "";
  return `
    <section class="panel aside-panel pull-merge-panel">
      ${renderReportButton("pull", pullRequest.id)}
      <h2>合并状态</h2>
      <p>${escapeHtml(pullRequest.mergeStateLabel || "可合并")}</p>
      <dl class="repo-facts">
        <div><dt>目标</dt><dd>${escapeHtml(pullRequest.baseBranch)}</dd></div>
        <div><dt>来源</dt><dd>${escapeHtml(pullRequest.headBranch)}</dd></div>
        <div><dt>状态</dt><dd>${escapeHtml(pullRequest.status)}</dd></div>
        ${
          pullRequest.mergeCommit
            ? `<div><dt>合并提交</dt><dd><code>${escapeHtml(shortCommitHash(pullRequest.mergeCommit))}</code></dd></div>`
            : ""
        }
        ${
          pullRequest.mergeStrategy
            ? `<div><dt>合并方式</dt><dd>${escapeHtml(mergeStrategyText(pullRequest.mergeStrategy))}</dd></div>`
            : ""
        }
      </dl>
      <a class="soft-button" href="${repoUrl(repo)}/pulls/${pullRequest.number}/files" data-link>查看 diff</a>
      ${
        canMerge
          ? `<div class="merge-action-stack">
              <label>
                <span>合并方式</span>
                <select data-merge-strategy>
                  <option value="merge">普通合并</option>
                  <option value="squash">压缩合并</option>
                  <option value="rebase">变基合并</option>
                </select>
              </label>
              <button class="primary-button" type="button" data-merge-pull data-owner="${escapeHtml(repo.owner)}" data-repo="${escapeHtml(repo.name)}" data-number="${pullRequest.number}">合并</button>
            </div>`
          : `<span class="permission-note">${pullRequest.status === "merged" ? "这个合并请求已经合并。" : repo.canWrite ? "有冲突时需要先在分支上解决。" : "只有仓库 owner 可以合并。"}</span>`
      }
      <div class="form-message ${flash ? "success" : ""}" data-form-message>${flash ? escapeHtml(flash) : ""}</div>
    </section>
  `;
}

function mergeStrategyText(strategy) {
  return {
    merge: "普通合并",
    squash: "压缩合并",
    rebase: "变基合并",
  }[strategy] || "普通合并";
}

function renderIssueDetailPage() {
  const repo = findRepoFromRoute();
  if (!repo) return renderNotFound();

  const issue = state.data.issues.find((item) => item.repoId === repo.id && item.number === state.route.number);
  if (!issue) return renderNotFound();
  const isEditing = state.route.params.get("edit") === "1";
  const cache = getRepoCache(repo);
  if (isEditing) ensureRepoIssueMeta(repo, cache);

  return renderRepoFrame(
    repo,
    `
      <section class="issue-detail-layout">
        <div class="issue-main">
          <div class="panel issue-title-panel">
            <div class="issue-title-line">
              <h1>${escapeHtml(issue.title)} <span>#${issue.number}</span></h1>
              ${renderIssueStatusPill(issue)}
            </div>
            <p>${escapeHtml(issue.author)} 在 ${formatDate(issue.createdAt)} 创建，最后更新于 ${formatDate(issue.updatedAt)}。</p>
            ${
              repo.canWrite
                ? `<div class="issue-actions">
                    <a class="soft-button" href="${repoUrl(repo)}/issues/${issue.number}${isEditing ? "" : "?edit=1"}" data-link>${isEditing ? "取消编辑" : "编辑 Issue"}</a>
                    <button class="soft-button danger-text" type="button" data-delete-issue data-owner="${escapeHtml(repo.owner)}" data-repo="${escapeHtml(repo.name)}" data-number="${issue.number}">删除 Issue</button>
                  </div>`
                : ""
            }
          </div>
          ${isEditing ? renderIssueEditForm(repo, issue, cache) : ""}
          ${!isEditing ? `<div class="timeline">${renderIssueBody(issue)}${issue.comments.slice(1).map((comment) => renderComment(comment, { kind: "issue", repo, number: issue.number })).join("")}</div>` : ""}
          ${renderCommentForm(repo, issue)}
        </div>
        <aside class="issue-side">
          ${renderSubscriptionPanel("issue", repo, issue)}
          ${renderIssueMetaPanel(repo, issue)}
        </aside>
      </section>
    `
  );
}

function renderIssueEditForm(repo, issue, cache) {
  const meta = cache.issueMeta || { labels: [], assignees: [] };
  return `
    <section class="panel new-issue-panel">
      ${cache.loading.issueMeta && !cache.issueMeta ? renderLoadingBlock("正在读取标签和负责人...") : ""}
      ${cache.errors.issueMeta ? renderEmptyState("Issue 配置读取失败", cache.errors.issueMeta) : ""}
      <form class="issue-form" data-update-issue data-owner="${escapeHtml(repo.owner)}" data-repo="${escapeHtml(repo.name)}" data-number="${issue.number}">
        <div class="form-row">
          <label>
            <span>标题</span>
            <input name="title" value="${escapeHtml(issue.title)}" required />
          </label>
          <label>
            <span>状态</span>
            <select name="status">
              <option value="open" ${issue.status === "open" ? "selected" : ""}>开放</option>
              <option value="closed" ${issue.status === "closed" ? "selected" : ""}>已关闭</option>
            </select>
          </label>
        </div>
        <label>
          <span>类型</span>
          <select name="type">
            ${issueTypeLabels.map((type) => `<option ${issue.type === type ? "selected" : ""}>${escapeHtml(type)}</option>`).join("")}
          </select>
        </label>
        <label>
          <span>正文</span>
          <textarea name="body" rows="6">${escapeHtml(issue.comments[0]?.body || "")}</textarea>
        </label>
        ${renderIssueChoicePanel("标签", "labels", meta.labels || [], issue.labels || [], "name", "name", "issue-label-options")}
        ${renderIssueChoicePanel("负责人", "assignees", meta.assignees || [], issue.assignees || [], "username", "username", "issue-label-options")}
        <div class="form-message" data-form-message></div>
        <button class="primary-button" type="submit">保存 Issue</button>
      </form>
    </section>
  `;
}

function renderIssueFilterPanel(filters, baseUrl) {
  const showRepoFilter = baseUrl === "/issues";
  const repoOptions = showRepoFilter
    ? (state.data.repositories || [])
        .map((repo) => `<option value="${escapeHtml(repo.id)}" ${filters.repoId === repo.id ? "selected" : ""}>${escapeHtml(repo.owner)}/${escapeHtml(repo.name)}</option>`)
        .join("")
    : "";
  return `
    <aside class="filter-panel issue-filter-panel">
      <form class="stacked-form" data-issue-filter data-base-url="${escapeHtml(baseUrl)}">
        <label>
          <span>关键词</span>
          <input name="q" value="${escapeHtml(filters.q)}" placeholder="标题、正文、作者、标签" />
        </label>
        <label>
          <span>状态</span>
          <select name="status">
            <option value="open" ${filters.status === "open" ? "selected" : ""}>开放</option>
            <option value="closed" ${filters.status === "closed" ? "selected" : ""}>已关闭</option>
            <option value="all" ${filters.status === "all" ? "selected" : ""}>全部</option>
          </select>
        </label>
        <label>
          <span>类型</span>
          <select name="type">
            <option value="">全部类型</option>
            ${issueTypeLabels
              .map((type) => `<option value="${escapeHtml(type)}" ${filters.type === type ? "selected" : ""}>${escapeHtml(type)}</option>`)
              .join("")}
          </select>
        </label>
        ${
          showRepoFilter
            ? `<label>
                <span>仓库</span>
                <select name="repoId">
                  <option value="">全部仓库</option>
                  ${repoOptions}
                </select>
              </label>`
            : ""
        }
        <label>
          <span>作者</span>
          <input name="author" value="${escapeHtml(filters.author)}" placeholder="用户名" />
        </label>
        <label>
          <span>标签</span>
          <input name="label" value="${escapeHtml(filters.label)}" placeholder="例如：文档" />
        </label>
        <label>
          <span>负责人</span>
          <input name="assignee" value="${escapeHtml(filters.assignee)}" placeholder="用户名" />
        </label>
        <button class="primary-button" type="submit">${icon("search")}筛选</button>
      </form>
    </aside>
  `;
}

function renderIssueListHeader(title, counts, visibleCount) {
  return `
    <div class="panel-head">
      <div>
        <p class="eyebrow">列表</p>
        <h2>${title}</h2>
      </div>
      <div class="issue-counts">
        <span>${counts.open} 开放</span>
        <span>${counts.closed} 已关闭</span>
        <strong>${visibleCount} 条结果</strong>
      </div>
    </div>
  `;
}

function renderIssueList(issues, options = {}) {
  if (!issues.length) {
    return renderEmptyState("没有找到匹配的 Issue", "换个筛选条件试试，或者在仓库页创建一个新的 Issue。");
  }

  return `
    <div class="issue-list">
      ${issues.map((issue) => renderIssueCard(issue, options)).join("")}
    </div>
  `;
}

function renderIssueCard(issue, options = {}) {
  const repo = issueRepo(issue);
  if (!repo) return "";

  const firstComment = issue.comments[0]?.body || "";
  return `
    <article class="issue-row ${options.bulkFormId ? "is-selectable" : ""}">
      ${
        options.bulkFormId
          ? `<label class="issue-row-check" title="选择 Issue">
              <input type="checkbox" name="issueNumber" value="${issue.number}" form="${escapeHtml(options.bulkFormId)}" />
            </label>`
          : ""
      }
      <div class="issue-row-main">
        <div class="issue-row-title">
          ${renderIssueStatusPill(issue)}
          <a href="${repoUrl(repo)}/issues/${issue.number}" data-link>${escapeHtml(issue.title)}</a>
        </div>
        <p>
          ${options.showRepo ? `<a href="${repoUrl(repo)}" data-link>${escapeHtml(repo.owner)}/${escapeHtml(repo.name)}</a> · ` : ""}
          #${issue.number} · ${escapeHtml(issue.author)} · ${formatDate(issue.updatedAt)}
        </p>
        ${firstComment ? `<small>${escapeHtml(firstComment)}</small>` : ""}
        <div class="issue-label-row">
          <span class="type-chip">${escapeHtml(issue.type || "讨论")}</span>
          ${(issue.labels || []).map((label) => `<span>${escapeHtml(label)}</span>`).join("")}
        </div>
      </div>
      <div class="issue-row-side">
        <span>${issue.comments.length} 评论</span>
      </div>
    </article>
  `;
}

function renderIssueBulkPanel(repo, issues, cache, formId) {
  if (!repo.canWrite || !issues.length) return "";
  const meta = cache.issueMeta || { labels: [], assignees: [] };
  return `
    <section class="issue-bulk-panel">
      ${cache.loading.issueMeta && !cache.issueMeta ? renderLoadingBlock("正在读取批量设置...") : ""}
      ${cache.errors.issueMeta ? renderEmptyState("批量设置读取失败", cache.errors.issueMeta) : ""}
      <form class="issue-bulk-form" id="${escapeHtml(formId)}" data-bulk-issues data-owner="${escapeHtml(repo.owner)}" data-repo="${escapeHtml(repo.name)}">
        <div>
          <p class="eyebrow">批量处理</p>
          <strong>选中 Issue 后统一设置标签和负责人</strong>
        </div>
        ${renderIssueChoicePanel("标签", "labels", meta.labels || [], [], "name", "name", "issue-label-options compact-options")}
        ${renderIssueChoicePanel("负责人", "assignees", meta.assignees || [], [], "username", "username", "issue-label-options compact-options")}
        <div class="form-message" data-form-message></div>
        <button class="soft-button" type="submit">应用到选中项</button>
      </form>
    </section>
  `;
}

function renderNewIssueForm(repo) {
  if (!state.auth.user) {
    return `
      <section class="panel new-issue-panel">
        ${renderLoginRequired("登录后才能提交 Issue", "公开仓库可以浏览，但提交 Issue 和评论需要登录。")}
      </section>
    `;
  }
  const user = currentUser();
  const cache = getRepoCache(repo);
  ensureRepoIssueMeta(repo, cache);
  const meta = cache.issueMeta || { labels: [], templates: [], assignees: [] };
  return `
    <section class="panel new-issue-panel">
      <div class="panel-head">
        <div>
          <p class="eyebrow">新建</p>
          <h2>提交 Issue</h2>
        </div>
      </div>
      ${cache.loading.issueMeta && !cache.issueMeta ? renderLoadingBlock("正在读取标签、模板和负责人...") : ""}
      ${cache.errors.issueMeta ? renderEmptyState("Issue 配置读取失败", cache.errors.issueMeta) : ""}
      <form class="issue-form" data-create-issue data-owner="${escapeHtml(repo.owner)}" data-repo="${escapeHtml(repo.name)}">
        <label>
          <span>Issue 模板</span>
          <select name="templateId" data-issue-template-select data-owner="${escapeHtml(repo.owner)}" data-repo="${escapeHtml(repo.name)}">
            <option value="">不使用模板</option>
            ${(meta.templates || []).map((template) => `<option value="${escapeHtml(template.id)}">${escapeHtml(template.title)}</option>`).join("")}
          </select>
        </label>
        <div class="form-row">
          <label>
            <span>类型</span>
            <select name="type">
              ${issueTypeLabels.map((type) => `<option>${escapeHtml(type)}</option>`).join("")}
            </select>
          </label>
          <label>
            <span>作者</span>
            <input value="${escapeHtml(user.username)}" readonly />
          </label>
        </div>
        <label>
          <span>标题</span>
          <input name="title" placeholder="用一句话说明问题或建议" required />
        </label>
        <label>
          <span>说明</span>
          <textarea name="body" rows="5" placeholder="补充背景、复现步骤、期望结果或讨论上下文。"></textarea>
        </label>
        ${renderIssueChoicePanel("标签", "labels", meta.labels || [], [], "name", "name", "issue-label-options")}
        ${renderIssueChoicePanel("负责人", "assignees", meta.assignees || [], [], "username", "username", "issue-label-options")}
        <div class="form-message" data-form-message></div>
        <button class="primary-button" type="submit">${icon("plus")}发布 Issue</button>
      </form>
    </section>
  `;
}

function renderIssueChoicePanel(title, name, items, selected = [], valueKey = "name", labelKey = "name", className = "issue-label-options") {
  const selectedSet = new Set((selected || []).map((item) => String(item).toLowerCase()));
  return `
    <fieldset class="${escapeHtml(className)}">
      <legend>${escapeHtml(title)}</legend>
      ${
        items.length
          ? items
              .map((item) => {
                const value = item[valueKey];
                const checked = selectedSet.has(String(value).toLowerCase()) ? "checked" : "";
                const style = item.color ? ` style="--label-color:${escapeHtml(item.color)}"` : "";
                return `
                  <label${style}>
                    <input type="checkbox" name="${escapeHtml(name)}" value="${escapeHtml(value)}" ${checked} />
                    <span>${escapeHtml(item[labelKey])}</span>
                  </label>
                `;
              })
              .join("")
          : `<p class="permission-note">暂无可选项。</p>`
      }
    </fieldset>
  `;
}

function renderIssueBody(issue) {
  const body = issue.comments[0]?.body || "这个 Issue 还没有正文。";
  return `
    <article class="timeline-card">
      <div class="timeline-head">
        <strong>${escapeHtml(issue.author)}</strong>
        <span>创建于 ${formatDate(issue.createdAt)}</span>
      </div>
      <div class="timeline-body">${escapeHtml(body).replace(/\n/g, "<br />")}</div>
    </article>
  `;
}

function sameUsername(left, right) {
  return String(left || "").trim().toLowerCase() === String(right || "").trim().toLowerCase();
}

function canEditCommentItem(comment) {
  const user = currentUser();
  return Boolean(user && comment && !comment.deletedAt && sameUsername(comment.author, user.username));
}

function canDeleteCommentItem(repo, comment) {
  return Boolean(comment && !comment.deletedAt && (canEditCommentItem(comment) || repo?.canWrite));
}

function renderCommentActions(kind, repo, number, comment) {
  const canEdit = canEditCommentItem(comment);
  const canDelete = canDeleteCommentItem(repo, comment);
  if (!canEdit && !canDelete) return "";
  return `
    <span class="comment-actions-inline">
      ${
        canEdit
          ? `<button class="plain-action" type="button" data-edit-comment data-kind="${kind}" data-owner="${escapeHtml(repo.owner)}" data-repo="${escapeHtml(repo.name)}" data-number="${number}" data-comment-id="${escapeHtml(comment.id)}" data-body="${escapeHtml(comment.body)}">编辑</button>`
          : ""
      }
      ${
        canDelete
          ? `<button class="plain-action danger-text" type="button" data-delete-comment data-kind="${kind}" data-owner="${escapeHtml(repo.owner)}" data-repo="${escapeHtml(repo.name)}" data-number="${number}" data-comment-id="${escapeHtml(comment.id)}">删除</button>`
          : ""
      }
    </span>
  `;
}

function renderComment(comment, options = {}) {
  const deleted = Boolean(comment.deletedAt);
  const edited = !deleted && comment.updatedAt && comment.updatedAt !== comment.createdAt;
  return `
    <article class="timeline-card ${deleted ? "is-deleted" : ""}">
      <div class="timeline-head">
        <strong>${escapeHtml(comment.author)}</strong>
        <span>评论于 ${formatDate(comment.createdAt)}${edited ? ` · 编辑于 ${formatDate(comment.updatedAt)}` : ""}${deleted ? ` · 删除于 ${formatDate(comment.deletedAt)}` : ""}</span>
      </div>
      <div class="timeline-body">${deleted ? "<em>这条评论已删除。</em>" : escapeHtml(comment.body).replace(/\n/g, "<br />")}</div>
      ${options.kind && options.repo ? `<div class="timeline-tools">${renderCommentActions(options.kind, options.repo, options.number, comment)}</div>` : ""}
    </article>
  `;
}

function renderComment(comment, options = {}) {
  const deleted = Boolean(comment.deletedAt);
  const edited = !deleted && comment.updatedAt && comment.updatedAt !== comment.createdAt;
  const body = comment.takedown
    ? escapeHtml(comment.takedown.notice || "内容因违反规则暂不可见")
    : deleted
      ? "<em>这条评论已删除。</em>"
      : escapeHtml(comment.body).replace(/\n/g, "<br />");
  const reportType = options.kind === "issue" ? "issue_comment" : options.kind ? "pull_comment" : "";
  return `
    <article class="timeline-card ${deleted ? "is-deleted" : ""}">
      <div class="timeline-head">
        <strong>${escapeHtml(comment.author)}</strong>
        <span>评论于 ${formatDate(comment.createdAt)}${edited ? ` · 编辑于 ${formatDate(comment.updatedAt)}` : ""}${deleted ? ` · 删除于 ${formatDate(comment.deletedAt)}` : ""}</span>
      </div>
      <div class="timeline-body">${body}</div>
      ${reportType ? renderReportButton(reportType, comment.id) : ""}
      ${options.kind && options.repo ? `<div class="timeline-tools">${renderCommentActions(options.kind, options.repo, options.number, comment)}</div>` : ""}
    </article>
  `;
}

function renderCommentForm(repo, issue) {
  if (!state.auth.user) {
    return `
      <section class="panel comment-panel">
        ${renderLoginRequired("登录后才能评论", "评论和状态操作需要当前账号身份。")}
      </section>
    `;
  }
  const user = currentUser();
  return `
    <section class="panel comment-panel">
      <form class="issue-form" data-comment-issue data-owner="${escapeHtml(repo.owner)}" data-repo="${escapeHtml(repo.name)}" data-number="${issue.number}">
        <label>
          <span>添加评论</span>
          <textarea name="body" rows="4" placeholder="继续补充上下文，或者记录处理结论。" required></textarea>
        </label>
        <input type="hidden" name="author" value="${escapeHtml(user.username)}" />
        <div class="form-message" data-form-message></div>
        <div class="comment-actions">
          ${
            repo.canWrite
              ? `<button class="soft-button" type="button" data-toggle-issue data-owner="${escapeHtml(repo.owner)}" data-repo="${escapeHtml(repo.name)}" data-number="${issue.number}" data-status="${issue.status === "open" ? "closed" : "open"}">
                  ${issue.status === "open" ? "关闭 Issue" : "重新打开"}
                </button>`
              : "<span class=\"permission-note\">只有仓库拥有者可以关闭或重开。</span>"
          }
          <button class="primary-button" type="submit">提交评论</button>
        </div>
      </form>
    </section>
  `;
}

function renderIssueMetaPanel(repo, issue) {
  return `
    <section class="panel aside-panel">
      <h2>议题信息</h2>
      <dl class="repo-facts">
        <div><dt>状态</dt><dd>${issue.status === "open" ? "开放" : "已关闭"}</dd></div>
        <div><dt>类型</dt><dd>${escapeHtml(issue.type || "讨论")}</dd></div>
        <div><dt>仓库</dt><dd><a href="${repoUrl(repo)}" data-link>${escapeHtml(repo.name)}</a></dd></div>
        <div><dt>指派</dt><dd>${issue.assignees?.length ? issue.assignees.map(escapeHtml).join(", ") : "未指派"}</dd></div>
      </dl>
      ${renderReportButton("issue", issue.id)}
      <div class="issue-label-row side-labels">
        ${(issue.labels || []).map((label) => `<span>${escapeHtml(label)}</span>`).join("") || "<span>暂无标签</span>"}
      </div>
    </section>
  `;
}

function renderSubscriptionPanel(kind, repo, subject) {
  const subscription = subject.subscription || { subscribed: false, subscriberCount: 0, subscribers: [] };
  const isSubscribed = Boolean(subscription.subscribed);
  const label = kind === "pull" ? "合并请求通知" : "Issue 通知";
  const number = Number(subject.number);
  const buttonText = isSubscribed ? "取消订阅" : "订阅";
  const note = isSubscribed
    ? "有新评论、状态变化和提及时会提醒你。"
    : "订阅后会收到评论、状态变化和提及提醒。";
  return `
    <section class="panel aside-panel subscription-panel">
      <div class="subscription-head">
        <h2>${escapeHtml(label)}</h2>
        <span class="${isSubscribed ? "on" : ""}">${isSubscribed ? "已订阅" : "未订阅"}</span>
      </div>
      <p>${escapeHtml(note)}</p>
      <div class="subscription-meta">
        <span>${Number(subscription.subscriberCount || 0)} 人订阅</span>
        ${subscription.reason && subscription.reason !== "muted" ? `<span>${escapeHtml(subscriptionReasonLabel(subscription.reason))}</span>` : ""}
      </div>
      ${
        state.auth.user
          ? `<button class="soft-button subscription-button ${isSubscribed ? "danger-text" : ""}" type="button" data-toggle-subscription data-kind="${kind}" data-owner="${escapeHtml(repo.owner)}" data-repo="${escapeHtml(repo.name)}" data-number="${number}" data-subscribed="${isSubscribed ? "1" : "0"}">${icon("bell")}<span>${buttonText}</span></button>`
          : `<a class="soft-button" href="/login?redirect=${encodeURIComponent(location.pathname + location.search)}" data-link>${icon("bell")}<span>登录后订阅</span></a>`
      }
    </section>
  `;
}

function subscriptionReasonLabel(reason) {
  return {
    manual: "手动订阅",
    owner: "仓库 owner",
    author: "作者",
    assignee: "负责人",
    participant: "参与者",
    reviewer: "审阅者",
  }[reason] || reason;
}

function renderIssueStatusPill(issue) {
  const isOpen = issue.status === "open";
  return `<span class="status-pill ${isOpen ? "open" : "closed"}">${isOpen ? "开放" : "已关闭"}</span>`;
}

function getIssueFilters() {
  return {
    q: (state.route.params.get("q") || "").trim(),
    status: state.route.params.get("status") || "open",
    type: state.route.params.get("type") || "",
    repoId: state.route.params.get("repoId") || "",
    author: state.route.params.get("author") || "",
    label: state.route.params.get("label") || "",
    assignee: state.route.params.get("assignee") || "",
    page: Math.max(1, Number(state.route.params.get("page") || "1") || 1),
  };
}

function getPullFilters() {
  return {
    q: (state.route.params.get("q") || "").trim(),
    status: state.route.params.get("status") || "open",
    repoId: state.route.params.get("repoId") || "",
    branch: state.route.params.get("branch") || "",
    review: state.route.params.get("review") || "",
    author: state.route.params.get("author") || "",
    page: Math.max(1, Number(state.route.params.get("page") || "1") || 1),
  };
}

function getPushFilters() {
  return {
    q: (state.route.params.get("q") || "").trim(),
    branch: state.route.params.get("branch") || "",
    author: state.route.params.get("author") || "",
    page: Math.max(1, Number(state.route.params.get("page") || "1") || 1),
  };
}

function getSearchFilters() {
  const type = state.route.params.get("type") || "all";
  return {
    q: (state.route.params.get("q") || "").trim(),
    type: ["all", "repository", "code", "issue", "pull"].includes(type) ? type : "all",
    page: Math.max(1, Number(state.route.params.get("page") || "1") || 1),
  };
}

function renderRepoFrame(repo, content) {
  return `
    ${renderRepoHeader(repo)}
    ${renderRepoTabs(repo)}
    ${content}
  `;
}

function renderRepoHeader(repo) {
  const quickMuteButton =
    state.auth.user && repo.canRead
      ? `<button class="soft-button repo-mute-toggle" type="button" data-toggle-repo-mute data-repo-id="${escapeHtml(repo.id)}" data-muted="${repo.notificationMuted ? "true" : "false"}">${icon("bell")}${repo.notificationMuted ? "取消静默" : "静默仓库"}</button>`
      : "";
  const starButton =
    state.auth.user && repo.canRead
      ? `<button class="soft-button repo-star-toggle" type="button" data-toggle-repo-star data-owner="${escapeHtml(repo.owner)}" data-repo="${escapeHtml(repo.name)}" data-starred="${repo.starred ? "1" : "0"}">${icon("star")}${repo.starred ? "已收藏" : "收藏"}</button>`
      : "";
  const watchButton =
    state.auth.user && repo.canRead
      ? `<button class="soft-button repo-watch-toggle" type="button" data-toggle-repo-watch data-owner="${escapeHtml(repo.owner)}" data-repo="${escapeHtml(repo.name)}" data-watched="${repo.watched ? "1" : "0"}">${icon("eye")}${repo.watched ? "已关注" : "关注"}</button>`
      : "";
  const reportButton = renderReportButton("repository", repo.id);
  const forkButton =
    state.auth.user && repo.canRead
      ? `<a class="soft-button" href="${repoUrl(repo)}/fork" data-link>${icon("fork")}Fork</a>`
      : "";
  return `
    <section class="repo-head">
      <div class="repo-title">
        ${icon("repo")}
        <span class="repo-path">
          <a href="${userUrl(repo.owner)}" data-link>${escapeHtml(repo.owner)}</a>
          <span class="repo-separator">/</span>
          <a href="${repoUrl(repo)}" data-link>${escapeHtml(repo.name)}</a>
        </span>
        <em>${repo.visibility === "private" ? "私有" : "公开"}</em>
      </div>
      <p>${escapeHtml(repo.description)}</p>
      <div class="repo-head-meta">
        <span>${icon("branch")}${escapeHtml(repo.defaultBranch || "main")}</span>
        <span>${icon("star")}${repo.stars} 星标</span>
        <span>${icon("eye")}${repo.watchers || 0} 关注</span>
        <span>${icon("fork")}${repo.forks} 派生</span>
        <span>${icon("issue")}${repo.openIssues || 0} 开放议题</span>
      </div>
      ${quickMuteButton || starButton || watchButton || forkButton || reportButton ? `<div class="repo-head-actions">${starButton}${watchButton}${quickMuteButton}${forkButton}${reportButton}</div>` : ""}
    </section>
  `;
}

function renderRepoTabs(repo) {
  return `
    <nav class="repo-tabs" aria-label="仓库导航">
      ${repoTab(repo, "代码", repoUrl(repo))}
      ${repoTab(repo, `议题 ${repo.openIssues || 0}`, `${repoUrl(repo)}/issues`)}
      ${repoTab(repo, `合并请求 ${repo.openPullRequests || 0}`, `${repoUrl(repo)}/pulls`)}
      ${repoTab(repo, "提交", `${repoUrl(repo)}/commits`)}
      ${repoTab(repo, "推送", `${repoUrl(repo)}/pushes`)}
      ${repoTab(repo, "Releases", `${repoUrl(repo)}/releases`)}
      ${repoTab(repo, "Insights", `${repoUrl(repo)}/insights`)}
      ${repo.canAdmin ? repoTab(repo, "设置", `${repoUrl(repo)}/settings`) : ""}
    </nav>
  `;
}

function renderClonePanel(repo) {
  const httpUrl = repo.httpClonePath ? `${location.origin}${repo.httpClonePath}` : repo.clonePath || "";
  const command = `git clone "${httpUrl}"`;
  return `
    <section class="clone-panel">
      <div>
        <strong>${icon("branch")}HTTP 克隆</strong>
        <span>公开仓库可匿名 clone；私有仓库需要读权限。${repo.canWrite ? "当前账号有写权限。" : ""}</span>
      </div>
      <label>
        <input value="${escapeHtml(command)}" readonly />
        <button class="icon-button" type="button" data-copy="${escapeHtml(command)}" aria-label="复制 clone 命令">${icon("copy")}</button>
      </label>
    </section>
  `;
}

function renderBranchToolbar(repo, branch, baseUrl, extra = {}) {
  return `
    <div class="branch-toolbar">
      <label>
        ${icon("branch")}
        <select data-branch-switch data-base-url="${escapeHtml(baseUrl)}" data-path="${escapeHtml(extra.path || "")}" data-type="${escapeHtml(extra.type || "")}">
          ${(repo.branches || [repo.defaultBranch || "main"])
            .map((item) => `<option value="${escapeHtml(item)}" ${item === branch ? "selected" : ""}>${escapeHtml(item)}</option>`)
            .join("")}
        </select>
      </label>
    </div>
  `;
}

function renderPathBar(repo, targetPath, targetType, branch) {
  const parts = targetPath ? targetPath.split("/") : [];
  let currentPath = "";
  const crumbs = parts.map((part, index) => {
    currentPath = currentPath ? `${currentPath}/${part}` : part;
    const isLast = index === parts.length - 1;
    const type = isLast ? targetType : "tree";
    return `<a href="${branchHref(repoUrl(repo), branch, { path: currentPath, type })}" data-link>${escapeHtml(part)}</a>`;
  });

  return `
    <div class="path-bar">
      <a href="${branchHref(repoUrl(repo), branch)}" data-link>${escapeHtml(repo.name)}</a>
      ${crumbs.map((crumb) => `<span>/</span>${crumb}`).join("")}
    </div>
  `;
}

function renderTreeViewer(repo, cache, targetPath, branch) {
  const key = `${branch}:${targetPath || "__root__"}`;
  const items = cache.trees[key];
  const loading = cache.loading[`tree:${key}`];
  const error = cache.errors[`tree:${key}`];

  if (loading && !items) return renderLoadingBlock("正在读取文件树...");
  if (error) return renderEmptyState("文件树读取失败", error);
  if (!items) return renderLoadingBlock("准备读取文件树...");

  const parentPath = targetPath.split("/").slice(0, -1).join("/");
  const parentLink = parentPath ? branchHref(repoUrl(repo), branch, { path: parentPath, type: "tree" }) : branchHref(repoUrl(repo), branch);

  const rows = [
    targetPath
      ? `<a class="tree-row" href="${parentLink}" data-link><span>${icon("folder")}..</span><em>返回上一级</em></a>`
      : "",
    ...items
      .sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === "tree" ? -1 : 1))
      .map((item) => {
        const type = item.type === "tree" ? "tree" : "blob";
        const href = branchHref(repoUrl(repo), branch, { path: item.path, type });
        return `
          <a class="tree-row" href="${href}" data-link>
            <span>
              ${icon(type === "tree" ? "folder" : "file")}
              <strong>${escapeHtml(item.name)}</strong>
              <small>${escapeHtml(item.lastCommit?.message || "暂无提交信息")}</small>
            </span>
            <em>${type === "tree" ? "目录" : formatBytes(item.size)}</em>
          </a>
        `;
      }),
  ].join("");

  return `
    <section class="panel code-panel">
      <div class="code-toolbar">
        <strong>${escapeHtml(branch)}</strong>
        <span>${items.length} 个条目</span>
      </div>
      <div class="tree-list">${rows || renderEmptyState("这个目录是空的", "暂时没有文件。")}</div>
    </section>
  `;
}

function renderFileViewer(repo, cache, targetPath, branch) {
  const key = `${branch}:${targetPath}`;
  const file = cache.files[key];
  const content = file?.content;
  const loading = cache.loading[`file:${key}`];
  const error = cache.errors[`file:${key}`];

  if (loading && content === undefined) return renderLoadingBlock("正在读取文件...");
  if (error) return renderEmptyState("文件读取失败", error);
  if (content === undefined) return renderLoadingBlock("准备读取文件...");

  return `
    <section class="panel file-panel">
      <div class="code-toolbar">
        <div class="code-toolbar-main">
          <strong>${icon("file")}${escapeHtml(targetPath)}</strong>
          <span>${formatBytes(file.size)} · ${content.split(/\r?\n/).length} 行 · ${escapeHtml(file.lastCommit?.message || "暂无提交信息")}</span>
        </div>
        ${renderReportButton("file", `${repo.id}:${targetPath}`)}
      </div>
      <pre class="code-view"><code>${highlightCode(content, targetPath)}</code></pre>
    </section>
  `;
}

function renderReadmePanel(repo, cache, branch) {
  const readme = cache.readmes[branch];
  if (cache.loading[`readme:${branch}`] && !readme) return renderLoadingBlock("正在读取 README...");
  if (cache.errors.readme) return renderEmptyState("README 读取失败", cache.errors.readme);
  if (!readme) return "";

  return `
    <section class="panel readme-panel">
      <div class="code-toolbar">
        <div class="code-toolbar-main">
          <strong>${icon("file")}${escapeHtml(readme.fileName || "README.md")}</strong>
          <span>${formatBytes(readme.size)} · ${escapeHtml(readme.lastCommit?.message || "暂无提交信息")}</span>
        </div>
        ${renderReportButton("file", `${repo.id}:${readme.fileName || "README.md"}`)}
      </div>
      <article class="readme-content">${renderMarkdown(readme.content || "这个仓库还没有 README。")}</article>
    </section>
  `;
}

function renderRepoAbout(repo) {
  const topics = repo.topics || [];
  return `
    <section class="panel aside-panel repo-about-panel">
      <div class="aside-panel-head">
        <h2>关于</h2>
        <span>${repo.visibility === "private" ? "私有" : "公开"}</span>
      </div>
      <p class="repo-about-summary">${escapeHtml(repo.description || "这个仓库还没有描述。")}</p>
      ${topics.length ? `<div class="topic-row">${topics.map((topic) => `<a href="/explore?q=${encodeURIComponent(topic)}" data-link>${escapeHtml(topic)}</a>`).join("")}</div>` : ""}
      <dl class="repo-facts">
        <div><dt>主要语言</dt><dd>${escapeHtml(repo.language || "未知")}</dd></div>
        <div><dt>协议</dt><dd>${escapeHtml(repo.license || "未声明")}</dd></div>
        <div><dt>更新时间</dt><dd>${formatDate(repo.updatedAt)}</dd></div>
      </dl>
    </section>
  `;
}

function renderCommitMiniList(repo, cache, branch) {
  const commits = cache.commitsByBranch[branch] || [];
  const isLoading = cache.loading[`commits:${branch}`] && !commits.length;
  return `
    <section class="panel aside-panel repo-commit-panel">
      <div class="aside-panel-head">
        <h2>最近提交</h2>
        <a href="${branchHref(`${repoUrl(repo)}/commits`, branch)}" data-link>全部</a>
      </div>
      ${isLoading ? renderLoadingBlock("正在读取提交...") : ""}
      <div class="mini-commit-list">
        ${
          commits.length
            ? commits
                .slice(0, 4)
                .map(
                  (commit) => `
                    <article>
                      <a href="${repoUrl(repo)}/commits/${encodeURIComponent(commit.hash)}" data-link><strong>${escapeHtml(commit.message)}</strong></a>
                      <span><code>${escapeHtml(shortCommitHash(commit.hash))}</code>${formatDate(commit.date)}</span>
                    </article>
                  `
                )
                .join("")
            : isLoading
              ? ""
              : renderEmptyState("还没有提交", "初始化代码后，最近提交会显示在这里。")
        }
      </div>
    </section>
  `;
}

function renderCommitTimeline(repo, cache, branch) {
  const commits = cache.commitsByBranch[branch] || [];
  if (cache.loading[`commits:${branch}`] && !commits.length) return renderLoadingBlock("正在读取提交记录...");
  if (cache.errors.commits) return renderEmptyState("提交记录读取失败", cache.errors.commits);
  if (!commits.length) return renderEmptyState("还没有提交", "这个仓库暂时没有可展示的提交记录。");

  return `
    <div class="commit-list">
      ${commits
        .map(
          (commit) => `
            <article class="commit-row">
              <div>
                <a href="${repoUrl(repo)}/commits/${encodeURIComponent(commit.hash)}" data-link><strong>${escapeHtml(commit.message)}</strong></a>
                <span>${escapeHtml(commit.author)} · ${formatDate(commit.date)}</span>
              </div>
              <code>${escapeHtml(commit.hash)}</code>
            </article>
          `
        )
        .join("")}
    </div>
  `;
}

function renderLoadingBlock(text) {
  return `<div class="loading-block">${escapeHtml(text)}</div>`;
}

function renderRepoShellPlaceholder(activeLabel) {
  const repo = findRepoFromRoute();
  if (!repo) return renderNotFound();

  return `
    <section class="repo-head">
      <div class="repo-title">
        ${icon("repo")}
        <a href="${userUrl(repo.owner)}" data-link>${escapeHtml(repo.owner)}</a>
        <span>/</span>
        <a href="${repoUrl(repo)}" data-link>${escapeHtml(repo.name)}</a>
        <em>${repo.visibility === "private" ? "私有" : "公开"}</em>
      </div>
      <p>${escapeHtml(repo.description)}</p>
    </section>
    <nav class="repo-tabs" aria-label="仓库导航">
      ${repoTab(repo, "代码", repoUrl(repo))}
      ${repoTab(repo, `议题 ${repo.openIssues || 0}`, `${repoUrl(repo)}/issues`)}
      ${repoTab(repo, "提交", `${repoUrl(repo)}/commits`)}
      ${repo.canAdmin ? repoTab(repo, "设置", `${repoUrl(repo)}/settings`) : ""}
    </nav>
    <section class="placeholder-panel">
      <h2>${escapeHtml(activeLabel)}页面骨架已接入</h2>
      <p>仓库标题区和仓库内导航已经可用。代码树、README、提交记录和议题内容会在第 4、第 5 部分继续补全。</p>
    </section>
  `;
}

function repoTab(repo, label, href) {
  const current = location.pathname.replace(/\/$/, "") || "/";
  const target = href.replace(/\/$/, "") || "/";
  const active =
    current === target ||
    ["/issues", "/pulls", "/commits", "/pushes", "/releases", "/insights", "/settings"].some((suffix) => target.endsWith(suffix) && current.startsWith(`${target}/`));
  return `<a href="${href}" class="${active ? "active" : ""}" data-link>${escapeHtml(label)}</a>`;
}

function legalMetaValue(key) {
  return state.data.legalMeta?.[key] || "";
}

function renderLegalLinks(compact = false) {
  return legalPageOrder
    .map((key) => {
      const page = legalPages[key];
      return `<a href="${page.path}" data-link>${compact ? escapeHtml(page.title.replace("与开源侵权投诉", "投诉").replace("公司信息与联系方式", "公司信息")) : escapeHtml(page.title)}</a>`;
    })
    .join("");
}

function renderLegalFooter() {
  const meta = state.data.legalMeta || {};
  return `
    <footer class="legal-footer">
      <div>
        <span>${escapeHtml(meta.companyName || "公司主体待填写")}</span>
        <span>${escapeHtml(meta.icpRecord || "ICP备案号待填写")}</span>
        <span>${escapeHtml(meta.policeRecord || "公安备案号待填写")}</span>
        <a href="mailto:${escapeHtml(meta.contactEmail || "legal@example.com")}">${escapeHtml(meta.contactEmail || "legal@example.com")}</a>
      </div>
    </footer>
  `;
}

function renderGitPushGuidePage() {
  return `
    <section class="page-head">
      <p class="eyebrow">Git 推送指南</p>
      <h1>把本地代码推到爪栈</h1>
      <p>仓库创建后，可在仓库页复制 HTTP clone 地址。推送流程会在后续版本继续简化。</p>
      <div class="dashboard-actions guide-actions">
        <a class="primary-button" href="/new" data-link>${icon("plus")}新建仓库</a>
        <a class="soft-button" href="/repositories" data-link>查看仓库</a>
      </div>
    </section>
    <section class="panel wide-panel guide-panel">
      <div class="guide-grid">
        <article>
          <span>1</span>
          <h2>创建仓库</h2>
          <p>先在爪栈里建立代码空间，确认仓库名称、可见性和默认分支。</p>
        </article>
        <article>
          <span>2</span>
          <h2>复制地址</h2>
          <p>在仓库页复制 HTTP clone 地址，例如 <code>http://localhost:5177/git/owner/repo.git</code>。</p>
        </article>
        <article>
          <span>3</span>
          <h2>准备推送</h2>
          <p>本地提交后执行 <code>git push</code>。推送鉴权后续会做成更简单的流程。</p>
        </article>
      </div>
    </section>
  `;
}

function renderLegalMetaList() {
  const meta = state.data.legalMeta || {};
  return `
    <dl class="legal-meta-list">
      <div><dt>公司名称</dt><dd>${escapeHtml(meta.companyName || "公司主体待填写")}</dd></div>
      <div><dt>ICP备案</dt><dd>${escapeHtml(meta.icpRecord || "ICP备案号待填写")}</dd></div>
      <div><dt>公安备案</dt><dd>${escapeHtml(meta.policeRecord || "公安备案号待填写")}</dd></div>
      <div><dt>联系邮箱</dt><dd><a href="mailto:${escapeHtml(meta.contactEmail || "legal@example.com")}">${escapeHtml(meta.contactEmail || "legal@example.com")}</a></dd></div>
    </dl>
  `;
}

function renderLegalPage(key = "terms") {
  const page = legalPages[key] || legalPages.terms;
  const version = legalMetaValue(page.versionKey) || "local-draft";
  return `
    <section class="legal-page">
      <header class="legal-hero">
        <p class="eyebrow">法律与合规</p>
        <h1>${escapeHtml(page.title)}</h1>
        <p>${escapeHtml(page.intro)}</p>
        <span>当前版本：${escapeHtml(version)}</span>
      </header>
      <nav class="legal-tabs" aria-label="法律页面">
        ${legalPageOrder
          .map((item) => {
            const legalPage = legalPages[item];
            return `<a href="${legalPage.path}" class="${item === key ? "active" : ""}" data-link>${escapeHtml(legalPage.title)}</a>`;
          })
          .join("")}
      </nav>
      <div class="legal-content">
        ${
          key === "legal"
            ? `<section class="legal-section"><h2>公开信息</h2>${renderLegalMetaList()}</section>`
            : ""
        }
        ${page.sections
          .map(
            ([title, body]) => `
              <section class="legal-section">
                <h2>${escapeHtml(title)}</h2>
                <p>${escapeHtml(body)}</p>
              </section>
            `
          )
          .join("")}
      </div>
    </section>
  `;
}

function renderLegalConsentPage() {
  if (!state.auth.user) {
    return renderLoginRequired("请先登录", "登录后才能确认当前协议版本。");
  }
  const consent = state.data.legalConsent || { required: [], pending: [], hasAcceptedCurrent: false };
  const termsVersion = legalMetaValue("termsVersion") || consent.required.find((item) => item.type === "terms")?.version || "";
  const privacyVersion = legalMetaValue("privacyVersion") || consent.required.find((item) => item.type === "privacy")?.version || "";
  if (consent.hasAcceptedCurrent) {
    return `
      <section class="auth-panel legal-consent-panel">
        <img src="/assets/paw-logo.jpg" alt="爪栈" />
        <h1>协议已确认</h1>
        <p>当前账号已经确认最新版用户协议和隐私政策。</p>
        <a class="primary-button" href="/" data-link>回到工作台</a>
      </section>
    `;
  }
  return `
    <section class="auth-panel legal-consent-panel">
      <img src="/assets/paw-logo.jpg" alt="爪栈" />
      <h1>确认最新版协议</h1>
      <p>继续使用代码托管、Issue、PR、评论、Webhook 和 Git push 前，需要确认当前用户协议与隐私政策。</p>
      <form class="auth-form" data-legal-consent>
        <input type="hidden" name="termsVersion" value="${escapeHtml(termsVersion)}" />
        <input type="hidden" name="privacyVersion" value="${escapeHtml(privacyVersion)}" />
        <label class="legal-consent-check">
          <input type="checkbox" name="agreeLegal" value="true" required />
          <span>我已阅读并同意 <a href="/terms" data-link>用户协议</a> 和 <a href="/privacy" data-link>隐私政策</a></span>
        </label>
        <div class="legal-consent-docs">
          <a href="/community-rules" data-link>社区规范</a>
          <a href="/copyright" data-link>版权投诉</a>
          <a href="/report" data-link>违法信息举报</a>
        </div>
        <div class="form-message" data-form-message></div>
        <button class="primary-button" type="submit">确认并继续</button>
        <button class="soft-button" type="button" data-logout>不同意，退出登录</button>
      </form>
    </section>
  `;
}

function renderNotFound() {
  return `
    <section class="placeholder-panel">
      <h1>没有找到这个页面</h1>
      <p>地址可能写错了，或者这个本地资源还没有创建。</p>
      <a class="primary-button" href="/" data-link>回到工作台</a>
    </section>
  `;
}

function findRepoFromRoute() {
  const { owner, repo } = state.route;
  if (!owner || !repo) return null;
  return state.data.repositories.find(
    (item) => item.owner.toLowerCase() === owner.toLowerCase() && item.name.toLowerCase() === repo.toLowerCase()
  );
}

function isTextEditingTarget(target) {
  const element = target?.closest?.("input, textarea, select, [contenteditable='true']");
  return Boolean(element);
}

function focusGlobalSearchInput() {
  const input = document.querySelector('[data-global-search] input[name="q"]');
  if (!input) return false;
  input.focus();
  input.select();
  return true;
}

function bindEvents() {
  document.addEventListener("click", async (event) => {
    const copyButton = event.target.closest("[data-copy]");
    if (copyButton) {
      event.preventDefault();
      handleCopy(copyButton);
      return;
    }

    const logoutButton = event.target.closest("[data-logout]");
    if (logoutButton) {
      event.preventDefault();
      handleLogout();
      return;
    }

    const sendRegisterSmsButton = event.target.closest("[data-send-register-sms]");
    if (sendRegisterSmsButton) {
      event.preventDefault();
      await handleSendRegisterSms(sendRegisterSmsButton);
      return;
    }

    const registerNextButton = event.target.closest("[data-register-next]");
    if (registerNextButton) {
      event.preventDefault();
      handleRegisterNext(registerNextButton);
      return;
    }

    const registerBackButton = event.target.closest("[data-register-back]");
    if (registerBackButton) {
      event.preventDefault();
      handleRegisterBack(registerBackButton);
      return;
    }

    const assetFavoriteButton = event.target.closest("[data-toggle-asset-favorite]");
    if (assetFavoriteButton) {
      event.preventDefault();
      await handleToggleAssetFavorite(assetFavoriteButton);
      return;
    }

    const clearAssetRatingButton = event.target.closest("[data-clear-asset-rating]");
    if (clearAssetRatingButton) {
      event.preventDefault();
      await handleClearAssetRating(clearAssetRatingButton);
      return;
    }

    const deleteAssetButton = event.target.closest("[data-delete-asset]");
    if (deleteAssetButton) {
      event.preventDefault();
      await handleDeleteAsset(deleteAssetButton);
      return;
    }

    const deleteAssetCommentButton = event.target.closest("[data-delete-asset-comment]");
    if (deleteAssetCommentButton) {
      event.preventDefault();
      await handleDeleteAssetComment(deleteAssetCommentButton);
      return;
    }

    const removeAssetGroupMemberButton = event.target.closest("[data-remove-asset-group-member]");
    if (removeAssetGroupMemberButton) {
      event.preventDefault();
      await handleRemoveAssetGroupMember(removeAssetGroupMemberButton);
      return;
    }

    const leaveAssetGroupButton = event.target.closest("[data-leave-asset-group]");
    if (leaveAssetGroupButton) {
      event.preventDefault();
      await handleRemoveAssetGroupMember(leaveAssetGroupButton);
      return;
    }

    const deleteAssetGroupButton = event.target.closest("[data-delete-asset-group]");
    if (deleteAssetGroupButton) {
      event.preventDefault();
      await handleDeleteAssetGroup(deleteAssetGroupButton);
      return;
    }

    const repoStarButton = event.target.closest("[data-toggle-repo-star]");
    if (repoStarButton) {
      event.preventDefault();
      await handleToggleRepoStar(repoStarButton);
      return;
    }

    const repoWatchButton = event.target.closest("[data-toggle-repo-watch]");
    if (repoWatchButton) {
      event.preventDefault();
      await handleToggleRepoWatch(repoWatchButton);
      return;
    }

    const reviewContentButton = event.target.closest("[data-review-content]");
    if (reviewContentButton) {
      event.preventDefault();
      await handleReviewContent(reviewContentButton);
      return;
    }

    const reportTargetButton = event.target.closest("[data-report-target]");
    if (reportTargetButton) {
      event.preventDefault();
      await handleReportTarget(reportTargetButton);
      return;
    }

    const handleReportButton = event.target.closest("[data-handle-report]");
    if (handleReportButton) {
      event.preventDefault();
      await handleModerationReport(handleReportButton);
      return;
    }

    const liftTakedownButton = event.target.closest("[data-lift-takedown]");
    if (liftTakedownButton) {
      event.preventDefault();
      await handleLiftTakedown(liftTakedownButton);
      return;
    }

    const toggleIssueButton = event.target.closest("[data-toggle-issue]");
    if (toggleIssueButton) {
      event.preventDefault();
      handleToggleIssue(toggleIssueButton);
      return;
    }

    const editCommentButton = event.target.closest("[data-edit-comment]");
    if (editCommentButton) {
      event.preventDefault();
      await handleEditComment(editCommentButton);
      return;
    }

    const deleteCommentButton = event.target.closest("[data-delete-comment]");
    if (deleteCommentButton) {
      event.preventDefault();
      await handleDeleteComment(deleteCommentButton);
      return;
    }

    const mergePullButton = event.target.closest("[data-merge-pull]");
    if (mergePullButton) {
      event.preventDefault();
      handleMergePull(mergePullButton);
      return;
    }

    const subscriptionButton = event.target.closest("[data-toggle-subscription]");
    if (subscriptionButton) {
      event.preventDefault();
      handleToggleSubscription(subscriptionButton);
      return;
    }

    const unsubscribeUserSubscriptionButton = event.target.closest("[data-unsubscribe-user-subscription]");
    if (unsubscribeUserSubscriptionButton) {
      event.preventDefault();
      handleUnsubscribeUserSubscription(unsubscribeUserSubscriptionButton);
      return;
    }

    const revokeSessionButton = event.target.closest("[data-revoke-session]");
    if (revokeSessionButton) {
      event.preventDefault();
      handleRevokeSession(revokeSessionButton);
      return;
    }

    const revokeSshKeyButton = event.target.closest("[data-revoke-ssh-key]");
    if (revokeSshKeyButton) {
      event.preventDefault();
      await handleRevokeSshKey(revokeSshKeyButton);
      return;
    }

    const removeCollaboratorButton = event.target.closest("[data-remove-collaborator]");
    if (removeCollaboratorButton) {
      event.preventDefault();
      handleRemoveCollaborator(removeCollaboratorButton);
      return;
    }

    const deleteWebhookButton = event.target.closest("[data-delete-webhook]");
    if (deleteWebhookButton) {
      event.preventDefault();
      await handleDeleteWebhook(deleteWebhookButton);
      return;
    }

    const cancelCollaboratorInvitationButton = event.target.closest("[data-cancel-collaborator-invitation]");
    if (cancelCollaboratorInvitationButton) {
      event.preventDefault();
      await handleCancelCollaboratorInvitation(cancelCollaboratorInvitationButton);
      return;
    }

    const respondCollaboratorInvitationButton = event.target.closest("[data-respond-collaborator-invitation]");
    if (respondCollaboratorInvitationButton) {
      event.preventDefault();
      await handleRespondCollaboratorInvitation(respondCollaboratorInvitationButton);
      return;
    }

    const respondOrganizationInvitationButton = event.target.closest("[data-respond-organization-invitation]");
    if (respondOrganizationInvitationButton) {
      event.preventDefault();
      await handleRespondOrganizationInvitation(respondOrganizationInvitationButton);
      return;
    }

    const cancelOrganizationInvitationButton = event.target.closest("[data-cancel-organization-invitation]");
    if (cancelOrganizationInvitationButton) {
      event.preventDefault();
      await handleCancelOrganizationInvitation(cancelOrganizationInvitationButton);
      return;
    }

    const deleteIssueLabelButton = event.target.closest("[data-delete-issue-label]");
    if (deleteIssueLabelButton) {
      event.preventDefault();
      handleDeleteIssueLabel(deleteIssueLabelButton);
      return;
    }

    const deleteIssueTemplateButton = event.target.closest("[data-delete-issue-template]");
    if (deleteIssueTemplateButton) {
      event.preventDefault();
      handleDeleteIssueTemplate(deleteIssueTemplateButton);
      return;
    }

    const deleteIssueButton = event.target.closest("[data-delete-issue]");
    if (deleteIssueButton) {
      event.preventDefault();
      handleDeleteIssue(deleteIssueButton);
      return;
    }

    const notificationActionButton = event.target.closest("[data-notification-action]");
    if (notificationActionButton) {
      event.preventDefault();
      await handleNotificationAction(notificationActionButton);
      return;
    }

    const markNotificationReadButton = event.target.closest("[data-mark-notification-read]");
    if (markNotificationReadButton) {
      event.preventDefault();
      handleMarkNotificationRead(markNotificationReadButton);
      return;
    }

    const markAllNotificationsReadButton = event.target.closest("[data-mark-all-notifications-read]");
    if (markAllNotificationsReadButton) {
      event.preventDefault();
      handleMarkAllNotificationsRead(markAllNotificationsReadButton);
      return;
    }

    const toggleRepoMuteButton = event.target.closest("[data-toggle-repo-mute]");
    if (toggleRepoMuteButton) {
      event.preventDefault();
      await handleToggleRepositoryMute(toggleRepoMuteButton);
      return;
    }

    const unmuteRepoButton = event.target.closest("[data-unmute-repository-notifications]");
    if (unmuteRepoButton) {
      event.preventDefault();
      await handleUnmuteRepositoryNotifications(unmuteRepoButton);
      return;
    }

    const removeOrganizationMemberButton = event.target.closest("[data-remove-organization-member]");
    if (removeOrganizationMemberButton) {
      event.preventDefault();
      await handleRemoveOrganizationMember(removeOrganizationMemberButton);
      return;
    }

    const deleteTeamButton = event.target.closest("[data-delete-team]");
    if (deleteTeamButton) {
      event.preventDefault();
      await handleDeleteTeam(deleteTeamButton);
      return;
    }

    const removeTeamMemberButton = event.target.closest("[data-remove-team-member]");
    if (removeTeamMemberButton) {
      event.preventDefault();
      await handleRemoveTeamMember(removeTeamMemberButton);
      return;
    }

    const removeTeamRepoButton = event.target.closest("[data-remove-team-repo]");
    if (removeTeamRepoButton) {
      event.preventDefault();
      await handleRemoveTeamRepository(removeTeamRepoButton);
      return;
    }

    const clearSearchButton = event.target.closest("[data-clear-search]");
    if (clearSearchButton) {
      event.preventDefault();
      const form = clearSearchButton.closest("[data-global-search]");
      const input = form?.querySelector('input[name="q"]');
      if (input) {
        input.value = "";
        input.focus();
      }
      state.query = "";
      clearSearchButton.hidden = true;
      if (state.route.name === "search") navigate("/search");
      return;
    }

    const dismissOnboardingButton = event.target.closest("[data-dismiss-onboarding]");
    if (dismissOnboardingButton) {
      event.preventDefault();
      dismissOnboarding();
      render();
      return;
    }

    const link = event.target.closest("[data-link]");
    if (!link) return;

    const href = link.getAttribute("href");
    if (!href || href.startsWith("http") || href.startsWith("mailto:")) return;

    event.preventDefault();
    navigate(href);
  });

  document.addEventListener("submit", async (event) => {
    const globalSearch = event.target.closest("[data-global-search]");
    if (globalSearch) {
      event.preventDefault();
      const formData = new FormData(globalSearch);
      state.query = String(formData.get("q") || "").trim();
      navigate(state.query ? `/search?q=${encodeURIComponent(state.query)}` : "/search");
      return;
    }

    const searchPageForm = event.target.closest("[data-search-page-form]");
    if (searchPageForm) {
      event.preventDefault();
      const formData = new FormData(searchPageForm);
      const q = String(formData.get("q") || "").trim();
      const type = String(formData.get("type") || "all").trim();
      navigate(searchPagePath({ q, type, page: 1 }));
      return;
    }

    const exploreSearch = event.target.closest("[data-explore-search]");
    if (exploreSearch) {
      event.preventDefault();
      const formData = new FormData(exploreSearch);
      const q = String(formData.get("q") || "").trim();
      const language = String(formData.get("language") || "").trim();
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (language) params.set("language", language);
      navigate(`/explore${params.toString() ? `?${params}` : ""}`);
      return;
    }

    const repositoryFilter = event.target.closest("[data-repository-filter]");
    if (repositoryFilter) {
      event.preventDefault();
      const formData = new FormData(repositoryFilter);
      navigate(
        repositoryDirectoryPath({
          q: String(formData.get("q") || "").trim(),
          language: String(formData.get("language") || "").trim(),
          visibility: String(formData.get("visibility") || "all").trim(),
          sort: String(formData.get("sort") || "updated").trim(),
        })
      );
      return;
    }

    const createProjectForm = event.target.closest("[data-create-project]");
    if (createProjectForm) {
      event.preventDefault();
      await handleCreateProject(createProjectForm);
      return;
    }

    const createProjectCardForm = event.target.closest("[data-create-project-card]");
    if (createProjectCardForm) {
      event.preventDefault();
      await handleCreateProjectCard(createProjectCardForm);
      return;
    }

    const createDiscussionForm = event.target.closest("[data-create-discussion]");
    if (createDiscussionForm) {
      event.preventDefault();
      await handleCreateDiscussion(createDiscussionForm);
      return;
    }

    const commentDiscussionForm = event.target.closest("[data-comment-discussion]");
    if (commentDiscussionForm) {
      event.preventDefault();
      await handleCommentDiscussion(commentDiscussionForm);
      return;
    }

    const adminUserSuspensionForm = event.target.closest("[data-admin-user-suspension]");
    if (adminUserSuspensionForm) {
      event.preventDefault();
      await handleAdminUserSuspension(adminUserSuspensionForm, event.submitter);
      return;
    }

    const discussionFilter = event.target.closest("[data-discussion-filter]");
    if (discussionFilter) {
      event.preventDefault();
      const formData = new FormData(discussionFilter);
      navigate(
        discussionDirectoryPath({
          q: String(formData.get("q") || "").trim(),
          status: String(formData.get("status") || "all").trim(),
          category: String(formData.get("category") || "all").trim(),
          repoId: String(formData.get("repoId") || "").trim(),
          author: String(formData.get("author") || "").trim(),
        })
      );
      return;
    }

    const activityFilter = event.target.closest("[data-activity-filter]");
    if (activityFilter) {
      event.preventDefault();
      const formData = new FormData(activityFilter);
      const filters = {
        q: String(formData.get("q") || "").trim(),
        type: String(formData.get("type") || "").trim(),
        repoId: String(formData.get("repoId") || "").trim(),
        actor: String(formData.get("actor") || "").trim(),
        page: 1,
      };
      navigate(activityPath(filters));
      return;
    }

    const issueFilter = event.target.closest("[data-issue-filter]");
    if (issueFilter) {
      event.preventDefault();
      const formData = new FormData(issueFilter);
      const params = new URLSearchParams();
      const q = String(formData.get("q") || "").trim();
      const status = String(formData.get("status") || "open").trim();
      const type = String(formData.get("type") || "").trim();
      const repoId = String(formData.get("repoId") || "").trim();
      const author = String(formData.get("author") || "").trim();
      const label = String(formData.get("label") || "").trim();
      const assignee = String(formData.get("assignee") || "").trim();
      if (q) params.set("q", q);
      if (status && status !== "open") params.set("status", status);
      if (type) params.set("type", type);
      if (repoId) params.set("repoId", repoId);
      if (author) params.set("author", author);
      if (label) params.set("label", label);
      if (assignee) params.set("assignee", assignee);
      const baseUrl = issueFilter.getAttribute("data-base-url") || "/issues";
      navigate(`${baseUrl}${params.toString() ? `?${params}` : ""}`);
      return;
    }

    const pullFilter = event.target.closest("[data-pull-filter]");
    if (pullFilter) {
      event.preventDefault();
      const formData = new FormData(pullFilter);
      const params = new URLSearchParams();
      const q = String(formData.get("q") || "").trim();
      const status = String(formData.get("status") || "open").trim();
      const repoId = String(formData.get("repoId") || "").trim();
      const branch = String(formData.get("branch") || "").trim();
      const review = String(formData.get("review") || "").trim();
      const author = String(formData.get("author") || "").trim();
      if (q) params.set("q", q);
      if (status && status !== "open") params.set("status", status);
      if (repoId) params.set("repoId", repoId);
      if (branch) params.set("branch", branch);
      if (review && review !== "all") params.set("review", review);
      if (author) params.set("author", author);
      const baseUrl = pullFilter.getAttribute("data-base-url") || location.pathname;
      navigate(`${baseUrl}${params.toString() ? `?${params}` : ""}`);
      return;
    }

    const pushFilter = event.target.closest("[data-push-filter]");
    if (pushFilter) {
      event.preventDefault();
      const formData = new FormData(pushFilter);
      const params = new URLSearchParams();
      const q = String(formData.get("q") || "").trim();
      const branch = String(formData.get("branch") || "").trim();
      const author = String(formData.get("author") || "").trim();
      if (q) params.set("q", q);
      if (branch) params.set("branch", branch);
      if (author) params.set("author", author);
      const baseUrl = pushFilter.getAttribute("data-base-url") || location.pathname;
      navigate(`${baseUrl}${params.toString() ? `?${params}` : ""}`);
      return;
    }

    const notificationFilter = event.target.closest("[data-notification-filter]");
    if (notificationFilter) {
      event.preventDefault();
      const formData = new FormData(notificationFilter);
      const filters = {
        box: String(formData.get("box") || "inbox").trim(),
        status: String(formData.get("status") || "all").trim(),
        q: String(formData.get("q") || "").trim(),
        type: String(formData.get("type") || "").trim(),
        repoId: String(formData.get("repoId") || "").trim(),
        page: 1,
      };
      navigate(notificationPath(filters));
      return;
    }

    const bulkNotificationsForm = event.target.closest("[data-bulk-notifications]");
    if (bulkNotificationsForm) {
      event.preventDefault();
      const submitter = event.submitter;
      const action = submitter?.value || "";
      await handleBulkNotifications(bulkNotificationsForm, action);
      return;
    }

    const unsubscribeSelectedSubscriptionsForm = event.target.closest("[data-unsubscribe-selected-subscriptions]");
    if (unsubscribeSelectedSubscriptionsForm) {
      event.preventDefault();
      await handleUnsubscribeSelectedSubscriptions(unsubscribeSelectedSubscriptionsForm);
      return;
    }

    const notificationPreferenceForm = event.target.closest("[data-update-notification-preferences]");
    if (notificationPreferenceForm) {
      event.preventDefault();
      await handleUpdateNotificationPreferences(notificationPreferenceForm);
      return;
    }

    const repositoryMuteForm = event.target.closest("[data-mute-repository-notifications]");
    if (repositoryMuteForm) {
      event.preventDefault();
      await handleMuteRepositoryNotifications(repositoryMuteForm);
      return;
    }

    const marketplaceSearchForm = event.target.closest("[data-marketplace-search]");
    if (marketplaceSearchForm) {
      event.preventDefault();
      const type = marketplaceSearchForm.getAttribute("data-type") || "skill";
      const formData = new FormData(marketplaceSearchForm);
      const q = String(formData.get("q") || "").trim();
      navigate(`${assetBasePath(type)}${q ? `?q=${encodeURIComponent(q)}` : ""}`);
      return;
    }

    const createAssetForm = event.target.closest("[data-create-asset]");
    if (createAssetForm) {
      event.preventDefault();
      await handleCreateAsset(createAssetForm);
      return;
    }

    const editAssetForm = event.target.closest("[data-edit-asset]");
    if (editAssetForm) {
      event.preventDefault();
      await handleEditAsset(editAssetForm);
      return;
    }

    const commentAssetForm = event.target.closest("[data-comment-asset]");
    if (commentAssetForm) {
      event.preventDefault();
      await handleCommentAsset(commentAssetForm);
      return;
    }

    const rateAssetForm = event.target.closest("[data-rate-asset]");
    if (rateAssetForm) {
      event.preventDefault();
      await handleRateAsset(rateAssetForm);
      return;
    }

    const createAssetGroupForm = event.target.closest("[data-create-asset-group]");
    if (createAssetGroupForm) {
      event.preventDefault();
      await handleCreateAssetGroup(createAssetGroupForm);
      return;
    }

    const addAssetGroupMemberForm = event.target.closest("[data-add-asset-group-member]");
    if (addAssetGroupMemberForm) {
      event.preventDefault();
      await handleAddAssetGroupMember(addAssetGroupMemberForm);
      return;
    }

    const createRepoForm = event.target.closest("[data-create-repo]");
    if (createRepoForm) {
      event.preventDefault();
      await handleCreateRepo(createRepoForm);
      return;
    }

    const createReleaseForm = event.target.closest("[data-create-release]");
    if (createReleaseForm) {
      event.preventDefault();
      await handleCreateRelease(createReleaseForm);
      return;
    }

    const forkRepoForm = event.target.closest("[data-fork-repo]");
    if (forkRepoForm) {
      event.preventDefault();
      await handleForkRepo(forkRepoForm);
      return;
    }

    const updateProfileForm = event.target.closest("[data-update-profile]");
    if (updateProfileForm) {
      event.preventDefault();
      await handleUpdateProfile(updateProfileForm);
      return;
    }

    const createOrganizationForm = event.target.closest("[data-create-organization]");
    if (createOrganizationForm) {
      event.preventDefault();
      await handleCreateOrganization(createOrganizationForm);
      return;
    }

    const addOrganizationMemberForm = event.target.closest("[data-add-organization-member]");
    if (addOrganizationMemberForm) {
      event.preventDefault();
      await handleAddOrganizationMember(addOrganizationMemberForm);
      return;
    }

    const inviteOrganizationMemberForm = event.target.closest("[data-invite-organization-member]");
    if (inviteOrganizationMemberForm) {
      event.preventDefault();
      await handleInviteOrganizationMember(inviteOrganizationMemberForm);
      return;
    }

    const createTeamForm = event.target.closest("[data-create-team]");
    if (createTeamForm) {
      event.preventDefault();
      await handleCreateTeam(createTeamForm);
      return;
    }

    const addTeamMemberForm = event.target.closest("[data-add-team-member]");
    if (addTeamMemberForm) {
      event.preventDefault();
      await handleAddTeamMember(addTeamMemberForm);
      return;
    }

    const grantTeamRepoForm = event.target.closest("[data-grant-team-repo]");
    if (grantTeamRepoForm) {
      event.preventDefault();
      await handleGrantTeamRepository(grantTeamRepoForm);
      return;
    }

    const updateRepoSettingsForm = event.target.closest("[data-update-repo-settings]");
    if (updateRepoSettingsForm) {
      event.preventDefault();
      await handleUpdateRepoSettings(updateRepoSettingsForm);
      return;
    }

    const inviteCollaboratorForm = event.target.closest("[data-invite-collaborator]");
    if (inviteCollaboratorForm) {
      event.preventDefault();
      await handleInviteCollaborator(inviteCollaboratorForm);
      return;
    }

    const createWebhookForm = event.target.closest("[data-create-webhook]");
    if (createWebhookForm) {
      event.preventDefault();
      await handleCreateWebhook(createWebhookForm);
      return;
    }

    const updateWebhookForm = event.target.closest("[data-update-webhook]");
    if (updateWebhookForm) {
      event.preventDefault();
      await handleUpdateWebhook(updateWebhookForm);
      return;
    }

    const createIssueLabelForm = event.target.closest("[data-create-issue-label]");
    if (createIssueLabelForm) {
      event.preventDefault();
      await handleCreateIssueLabel(createIssueLabelForm);
      return;
    }

    const updateIssueLabelForm = event.target.closest("[data-update-issue-label]");
    if (updateIssueLabelForm) {
      event.preventDefault();
      await handleUpdateIssueLabel(updateIssueLabelForm);
      return;
    }

    const createIssueTemplateForm = event.target.closest("[data-create-issue-template]");
    if (createIssueTemplateForm) {
      event.preventDefault();
      await handleCreateIssueTemplate(createIssueTemplateForm);
      return;
    }

    const updateIssueTemplateForm = event.target.closest("[data-update-issue-template]");
    if (updateIssueTemplateForm) {
      event.preventDefault();
      await handleUpdateIssueTemplate(updateIssueTemplateForm);
      return;
    }

    const deleteRepoForm = event.target.closest("[data-delete-repo]");
    if (deleteRepoForm) {
      event.preventDefault();
      await handleDeleteRepo(deleteRepoForm);
      return;
    }

    const loginForm = event.target.closest("[data-login]");
    if (loginForm) {
      event.preventDefault();
      await handleLogin(loginForm);
      return;
    }

    const registerForm = event.target.closest("[data-register]");
    if (registerForm) {
      event.preventDefault();
      await handleRegister(registerForm);
      return;
    }

    const legalConsentForm = event.target.closest("[data-legal-consent]");
    if (legalConsentForm) {
      event.preventDefault();
      await handleLegalConsent(legalConsentForm);
      return;
    }

    const changePasswordForm = event.target.closest("[data-change-password]");
    if (changePasswordForm) {
      event.preventDefault();
      await handleChangePassword(changePasswordForm);
      return;
    }

    const createSshKeyForm = event.target.closest("[data-create-ssh-key]");
    if (createSshKeyForm) {
      event.preventDefault();
      await handleCreateSshKey(createSshKeyForm);
      return;
    }

    const createIssueForm = event.target.closest("[data-create-issue]");
    if (createIssueForm) {
      event.preventDefault();
      await handleCreateIssue(createIssueForm);
      return;
    }

    const createPullForm = event.target.closest("[data-create-pull]");
    if (createPullForm) {
      event.preventDefault();
      await handleCreatePull(createPullForm);
      return;
    }

    const commentIssueForm = event.target.closest("[data-comment-issue]");
    if (commentIssueForm) {
      event.preventDefault();
      await handleCommentIssue(commentIssueForm);
      return;
    }

    const updateIssueForm = event.target.closest("[data-update-issue]");
    if (updateIssueForm) {
      event.preventDefault();
      await handleUpdateIssue(updateIssueForm);
      return;
    }

    const bulkIssuesForm = event.target.closest("[data-bulk-issues]");
    if (bulkIssuesForm) {
      event.preventDefault();
      await handleBulkIssues(bulkIssuesForm);
      return;
    }

    const commentPullForm = event.target.closest("[data-comment-pull]");
    if (commentPullForm) {
      event.preventDefault();
      await handleCommentPull(commentPullForm);
      return;
    }

    const reviewPullForm = event.target.closest("[data-review-pull]");
    if (reviewPullForm) {
      event.preventDefault();
      await handleReviewPull(reviewPullForm);
      return;
    }

    const lineCommentPullForm = event.target.closest("[data-line-comment-pull]");
    if (lineCommentPullForm) {
      event.preventDefault();
      await handleLineCommentPull(lineCommentPullForm);
      return;
    }

    const linkPullIssueForm = event.target.closest("[data-link-pull-issue]");
    if (linkPullIssueForm) {
      event.preventDefault();
      await handleLinkPullIssue(linkPullIssueForm);
    }
  });

  document.addEventListener("input", (event) => {
    const globalSearchInput = event.target.closest('[data-global-search] input[name="q"]');
    if (globalSearchInput) {
      const clearButton = globalSearchInput.closest("[data-global-search]")?.querySelector("[data-clear-search]");
      if (clearButton) clearButton.hidden = !globalSearchInput.value.trim();
    }

    const registerInput = event.target.closest("[data-register] input");
    if (registerInput) {
      handleRegisterDraftInput(registerInput);
    }

    const profileAvatarInput = event.target.closest("[data-profile-avatar-input]");
    if (profileAvatarInput) {
      const form = profileAvatarInput.closest("[data-update-profile]");
      syncProfileDraftFromForm(form);
      syncProfileAvatarPreview(form);
      return;
    }

    const profileEditorInput = event.target.closest("[data-update-profile] input, [data-update-profile] textarea");
    if (profileEditorInput) {
      const form = profileEditorInput.closest("[data-update-profile]");
      syncProfileDraftFromForm(form);
      if (profileEditorInput.name === "displayName") {
        syncProfileAvatarPreview(form);
      }
    }
  });

  document.addEventListener("change", (event) => {
    const registerInput = event.target.closest("[data-register] input");
    if (registerInput) {
      handleRegisterDraftInput(registerInput);
    }

    const issueTemplateSelect = event.target.closest("[data-issue-template-select]");
    if (issueTemplateSelect) {
      handleIssueTemplateSelect(issueTemplateSelect);
      return;
    }

    const avatarUploadInput = event.target.closest("[data-avatar-upload-input]");
    if (avatarUploadInput?.files?.[0]) {
      const form = avatarUploadInput.closest("[data-update-profile]");
      if (!isProfileAvatarUploading(form)) {
        uploadProfileAvatar(form, avatarUploadInput.files[0]);
      }
      return;
    }

    const branchSelect = event.target.closest("[data-branch-switch]");
    if (!branchSelect) return;
    const branch = branchSelect.value;
    const baseUrl = branchSelect.getAttribute("data-base-url") || location.pathname;
    const path = branchSelect.getAttribute("data-path") || "";
    const type = branchSelect.getAttribute("data-type") || "";
    const extra = {};
    if (path) extra.path = path;
    if (type && type !== "tree") extra.type = type;
    navigate(branchHref(baseUrl, branch, extra));
  });

  document.addEventListener("dragover", (event) => {
    const dropzone = event.target.closest("[data-avatar-dropzone]");
    if (!dropzone) return;
    if (isProfileAvatarUploading(dropzone.closest("[data-update-profile]"))) {
      event.preventDefault();
      return;
    }
    event.preventDefault();
    dropzone.classList.add("drag-active");
  });

  document.addEventListener("dragleave", (event) => {
    const dropzone = event.target.closest("[data-avatar-dropzone]");
    if (!dropzone || (event.relatedTarget && dropzone.contains(event.relatedTarget))) return;
    dropzone.classList.remove("drag-active");
  });

  document.addEventListener("drop", (event) => {
    const dropzone = event.target.closest("[data-avatar-dropzone]");
    if (!dropzone) return;
    if (isProfileAvatarUploading(dropzone.closest("[data-update-profile]"))) {
      event.preventDefault();
      dropzone.classList.remove("drag-active");
      return;
    }
    event.preventDefault();
    dropzone.classList.remove("drag-active");
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      uploadProfileAvatar(dropzone.closest("[data-update-profile]"), file);
    }
  });

  document.addEventListener(
    "error",
    (event) => {
      const preview = event.target.closest?.("[data-profile-avatar-preview]");
      if (!preview) return;
      const form = preview.closest("[data-update-profile]");
      if (!form) return;
      clearProfileAvatarObjectUrl(preview);
      preview.src = "/assets/paw-logo.jpg";
      const caption = form.querySelector("[data-profile-avatar-caption]");
      if (caption) {
        caption.textContent = "头像预览失败，请检查地址是否有效，或重新上传一张图片。";
      }
      setFormMessage(form.querySelector("[data-avatar-upload-message]"), "头像预览失败，请检查地址是否有效。", "error");
    },
    true
  );

  window.addEventListener("popstate", () => {
    state.flash = null;
    markRouteLoading();
    state.route = parseRoute(location.pathname, location.search);
    state.query = state.route.params.get("q") || "";
    render();
  });

  document.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    const shortcutPressed = ((event.ctrlKey || event.metaKey) && key === "k") || (!event.ctrlKey && !event.metaKey && !event.altKey && event.key === "/");
    if (shortcutPressed && !isTextEditingTarget(event.target)) {
      if (focusGlobalSearchInput()) event.preventDefault();
      return;
    }

    if (event.key === "Escape") {
      const input = document.activeElement?.closest?.('[data-global-search] input[name="q"]');
      if (!input) return;
      if (input.value.trim()) {
        input.value = "";
        input.dispatchEvent(new Event("input", { bubbles: true }));
      } else {
        input.blur();
      }
    }
  });
}

async function handleCreateRepo(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const formData = new FormData(form);
  const payload = Object.fromEntries(formData.entries());
  payload.repositoryIds = formData.getAll("repositoryIds").map((value) => String(value || "").trim()).filter(Boolean);

  message.textContent = "正在创建本地仓库...";
  message.className = "form-message";
  submit.disabled = true;

  try {
    const repo = await api("/api/repos", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    invalidateRepositoryDirectory();
    await loadBootstrap({ quiet: true });
    navigate(repoUrl(repo));
  } catch (error) {
    message.textContent = error.message;
    message.className = "form-message error";
    submit.disabled = false;
  }
}

async function handleCreateRelease(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const owner = form.getAttribute("data-owner");
  const repoName = form.getAttribute("data-repo");
  const formData = new FormData(form);
  const payload = Object.fromEntries(formData.entries());

  message.textContent = "正在创建发布...";
  message.className = "form-message";
  submit.disabled = true;

  try {
    const result = await api(`/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/releases`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    const repo = findRepoFromRoute();
    if (repo) {
      const cache = getRepoCache(repo);
      cache.releases = result.releases || [];
    }
    form.reset();
    message.textContent = "发布已创建。";
    message.className = "form-message success";
    render();
  } catch (error) {
    message.textContent = error.message;
    message.className = "form-message error";
    submit.disabled = false;
  }
}

async function handleForkRepo(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const owner = form.getAttribute("data-owner");
  const repoName = form.getAttribute("data-repo");
  const payload = Object.fromEntries(new FormData(form).entries());

  message.textContent = "正在创建 Fork...";
  message.className = "form-message";
  submit.disabled = true;

  try {
    const repo = await api(`/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/fork`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    state.data.repositories = [repo, ...state.data.repositories.filter((item) => item.id !== repo.id)];
    invalidateRepositoryDirectory();
    navigate(repoUrl(repo));
  } catch (error) {
    message.textContent = error.message;
    message.className = "form-message error";
    submit.disabled = false;
  }
}

async function handleCreateProject(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const formData = new FormData(form);
  const payload = {
    title: String(formData.get("title") || "").trim(),
    description: String(formData.get("description") || "").trim(),
    repoId: String(formData.get("repoId") || "").trim(),
    columns: String(formData.get("columns") || "")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
  };

  message.textContent = "正在创建项目...";
  message.className = "form-message";
  submit.disabled = true;

  try {
    await api("/api/projects", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    invalidateProjects();
    form.reset();
    message.textContent = "项目已创建。";
    message.className = "form-message success";
    render();
  } catch (error) {
    message.textContent = error.message;
    message.className = "form-message error";
  } finally {
    submit.disabled = false;
  }
}

async function handleCreateProjectCard(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const projectId = form.getAttribute("data-project-id");
  const columnId = form.getAttribute("data-column-id");
  const formData = new FormData(form);
  const payload = {
    columnId,
    title: String(formData.get("title") || "").trim(),
    note: String(formData.get("note") || "").trim(),
  };
  if (!payload.title) {
    setFormMessage(message, "卡片标题不能为空。", "error");
    return;
  }

  submit.disabled = true;
  setFormMessage(message, "正在添加卡片...");
  try {
    const result = await api(`/api/projects/${encodeURIComponent(projectId)}/cards`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (state.projects.data?.projects) {
      state.projects.data.projects = state.projects.data.projects.map((project) => (project.id === result.project.id ? result.project : project));
    }
    form.reset();
    render();
  } catch (error) {
    setFormMessage(message, error.message, "error");
  } finally {
    submit.disabled = false;
  }
}

async function handleCreateDiscussion(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const formData = new FormData(form);
  const payload = {
    repoId: String(formData.get("repoId") || "").trim(),
    category: String(formData.get("category") || "").trim(),
    title: String(formData.get("title") || "").trim(),
    body: String(formData.get("body") || "").trim(),
  };

  message.textContent = "正在发布讨论...";
  message.className = "form-message";
  submit.disabled = true;

  try {
    await api("/api/discussions", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    invalidateDiscussions();
    invalidateRepositoryDirectory();
    invalidateActivityFeed();
    form.reset();
    const categoryInput = form.querySelector('[name="category"]');
    if (categoryInput) categoryInput.value = "讨论";
    message.textContent = "讨论已发布。";
    message.className = "form-message success";
    render();
  } catch (error) {
    message.textContent = error.message;
    message.className = "form-message error";
  } finally {
    submit.disabled = false;
  }
}

async function handleCommentDiscussion(form) {
  const id = form.getAttribute("data-id");
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const body = String(new FormData(form).get("body") || "").trim();
  if (!body) {
    setFormMessage(message, "评论内容不能为空。", "error");
    return;
  }
  submit.disabled = true;
  setFormMessage(message, "正在发表评论...");
  try {
    const payload = await api(`/api/discussions/${encodeURIComponent(id)}/comments`, {
      method: "POST",
      body: JSON.stringify({ body }),
    });
    state.discussionDetails[id] = { data: payload, loading: false, error: "" };
    invalidateDiscussions();
    invalidateActivityFeed();
    form.reset();
    render();
  } catch (error) {
    setFormMessage(message, error.message, "error");
  } finally {
    submit.disabled = false;
  }
}

async function uploadProfileAvatar(form, file) {
  if (!form || isProfileAvatarUploading(form)) return;
  const submit = form.querySelector("button[type='submit']");
  const uploadMessage = form.querySelector("[data-avatar-upload-message]");
  const input = form.querySelector("[data-avatar-upload-input]");
  try {
    validateProfileAvatarFile(file);
  } catch (error) {
    setFormMessage(uploadMessage, error.message, "error");
    if (input) input.value = "";
    syncProfileAvatarPreview(form);
    return;
  }
  const localPreviewUrl = URL.createObjectURL(file);
  syncProfileAvatarPreview(form, localPreviewUrl, `正在准备上传 ${file.name} · ${formatBytes(file.size)}`);
  setFormMessage(uploadMessage, "正在上传头像 0%");
  setProfileAvatarUploading(form, true);
  if (submit) submit.disabled = true;
  try {
    const payload = await uploadBinary("/api/user/profile/avatar-upload", file, {
      onProgress: (value) => setFormMessage(uploadMessage, `正在上传头像 ${value}%`),
    });
    const avatarInput = profileAvatarField(form);
    if (avatarInput) avatarInput.value = payload.avatarUrl || "";
    saveProfileDraft(state.auth.user?.username, { avatar: payload.avatarUrl || "" });
    syncProfileAvatarPreview(form, "", "已上传成功，保存资料后会进入审核。");
    setFormMessage(uploadMessage, "头像上传完成，请继续提交资料审核。", "success");
  } catch (error) {
    setFormMessage(uploadMessage, error.message, "error");
    syncProfileAvatarPreview(form);
  } finally {
    if (input) input.value = "";
    setProfileAvatarUploading(form, false);
    if (submit) submit.disabled = false;
  }
}

async function handleUpdateProfile(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const formData = new FormData(form);
  const payload = {
    displayName: String(formData.get("displayName") || "").trim(),
    avatar: String(formData.get("avatar") || "").trim(),
    bio: String(formData.get("bio") || "").trim(),
  };
  if (!payload.displayName && !payload.avatar && !payload.bio) {
    setFormMessage(message, "请至少填写一项资料后再提交。", "error");
    return;
  }
  if ((payload.avatar || "").startsWith("data:")) {
    setFormMessage(message, "请先完成头像上传，再提交资料审核。", "error");
    return;
  }
  setFormMessage(message, "正在提交资料审核...");
  submit.disabled = true;
  try {
    await api("/api/user/profile", {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    saveProfileDraft(state.auth.user?.username, payload);
    state.flash = { route: location.pathname, text: "资料已提交审核，审核通过后会更新到公开主页。" };
    await loadBootstrap({ quiet: true });
    render();
  } catch (error) {
    setFormMessage(message, error.message, "error");
    submit.disabled = false;
  }
}

function resetMarketplaceCache() {
  state.marketplace.lists = {};
  state.marketplace.details = {};
  state.marketplace.loading = {};
  state.marketplace.errors = {};
}

async function handleCreateAsset(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const type = form.getAttribute("data-type") || "skill";
  const formData = new FormData(form);
  const payload = {
    type,
    title: String(formData.get("title") || "").trim(),
    slug: String(formData.get("slug") || "").trim(),
    summary: String(formData.get("summary") || "").trim(),
    body: String(formData.get("body") || "").trim(),
    installText: String(formData.get("installText") || "").trim(),
    runExample: String(formData.get("runExample") || "").trim(),
    compatibility: String(formData.get("compatibility") || "").trim(),
    manifestText: String(formData.get("manifestText") || "").trim(),
    riskFlags: String(formData.get("riskFlags") || "").trim(),
    groupId: String(formData.get("groupId") || "").trim(),
  };
  message.textContent = "正在提交审核...";
  message.className = "form-message";
  submit.disabled = true;
  try {
    validateMarketplaceAssetPayload(payload);
    const result = await api("/api/marketplace", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    resetMarketplaceCache();
    await loadBootstrap({ quiet: true });
    navigate(`${assetBasePath(type)}/${encodeURIComponent(result.asset.slug)}`);
  } catch (error) {
    setFormMessage(message, error.message, "error");
    submit.disabled = false;
  }
}

async function handleEditAsset(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const slug = form.getAttribute("data-slug");
  const formData = new FormData(form);
  const payload = {
    title: String(formData.get("title") || "").trim(),
    summary: String(formData.get("summary") || "").trim(),
    body: String(formData.get("body") || "").trim(),
    installText: String(formData.get("installText") || "").trim(),
    runExample: String(formData.get("runExample") || "").trim(),
    compatibility: String(formData.get("compatibility") || "").trim(),
    manifestText: String(formData.get("manifestText") || "").trim(),
    riskFlags: String(formData.get("riskFlags") || "").trim(),
  };
  setFormMessage(message, "正在保存并提交审核...");
  submit.disabled = true;
  try {
    validateMarketplaceAssetPayload({ ...payload, type: state.route.assetType || "skill", slug });
    const result = await api(`/api/marketplace/${encodeURIComponent(slug)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    resetMarketplaceCache();
    await loadBootstrap({ quiet: true });
    state.flash = { route: `${assetBasePath(result.asset.type)}/${encodeURIComponent(result.asset.slug)}`, text: "已保存，新版本进入审核队列。" };
    navigate(`${assetBasePath(result.asset.type)}/${encodeURIComponent(result.asset.slug)}`);
  } catch (error) {
    setFormMessage(message, error.message, "error");
    submit.disabled = false;
  }
}

async function handleDeleteAsset(button) {
  const slug = button.getAttribute("data-slug");
  const title = button.getAttribute("data-title") || slug;
  const confirmed = window.prompt(`删除后不可恢复。请输入名称确认删除：${title}`, "");
  if (confirmed !== title) {
    state.flash = { route: location.pathname, text: "删除已取消，确认名称不匹配。" };
    render();
    return;
  }
  button.disabled = true;
  try {
    await api(`/api/marketplace/${encodeURIComponent(slug)}`, { method: "DELETE" });
    resetMarketplaceCache();
    await loadBootstrap({ quiet: true });
    state.flash = { route: "/marketplace", text: "Skill/Agent 已删除。" };
    navigate("/marketplace");
  } catch (error) {
    state.flash = { route: location.pathname, text: error.message };
    button.disabled = false;
    render();
  }
}

async function handleCommentAsset(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const slug = form.getAttribute("data-slug");
  const formData = new FormData(form);
  const body = String(formData.get("body") || "").trim();
  message.textContent = "正在提交评论审核...";
  message.className = "form-message";
  submit.disabled = true;
  try {
    validateMarketplaceCommentBody(body);
    const result = await api(`/api/marketplace/${encodeURIComponent(slug)}/comments`, {
      method: "POST",
      body: JSON.stringify({ body }),
    });
    state.marketplace.details[slug] = { asset: result.asset };
    state.flash = { route: location.pathname, text: "评论已进入审核队列。" };
    render();
  } catch (error) {
    setFormMessage(message, error.message, "error");
    submit.disabled = false;
  }
}

async function handleDeleteAssetComment(button) {
  const slug = button.getAttribute("data-asset");
  const commentId = button.getAttribute("data-comment-id");
  if (!window.confirm("确定删除这条评论吗？")) return;
  button.disabled = true;
  try {
    const result = await api(`/api/marketplace/${encodeURIComponent(slug)}/comments/${encodeURIComponent(commentId)}`, {
      method: "DELETE",
    });
    state.marketplace.details[slug] = { asset: result.asset };
    resetMarketplaceCache();
    await loadBootstrap({ quiet: true });
    render();
  } catch (error) {
    state.flash = { route: location.pathname, text: error.message };
    button.disabled = false;
    render();
  }
}

async function handleCreateAssetGroup(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const formData = new FormData(form);
  const payload = {
    name: String(formData.get("name") || "").trim(),
    slug: String(formData.get("slug") || "").trim(),
    description: String(formData.get("description") || "").trim(),
  };
  message.textContent = "正在创建小组...";
  message.className = "form-message";
  submit.disabled = true;
  try {
    await api("/api/groups", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    await loadBootstrap({ quiet: true });
    state.flash = { route: "/groups", text: "小组已创建。" };
    navigate("/groups");
  } catch (error) {
    message.textContent = error.message;
    message.className = "form-message error";
    submit.disabled = false;
  }
}

async function handleRemoveAssetGroupMember(button) {
  const group = button.getAttribute("data-group");
  const username = button.getAttribute("data-username");
  const isSelf = button.hasAttribute("data-leave-asset-group");
  if (!window.confirm(isSelf ? "退出后将失去该小组内容的管理权限，确定退出吗？" : `确定移除成员 ${username} 吗？`)) return;
  button.disabled = true;
  try {
    await api(`/api/groups/${encodeURIComponent(group)}/members/${encodeURIComponent(username)}`, { method: "DELETE" });
    resetMarketplaceCache();
    await loadBootstrap({ quiet: true });
    state.flash = { route: "/groups", text: isSelf ? "已退出小组。" : "成员已移除。" };
    render();
  } catch (error) {
    state.flash = { route: location.pathname, text: error.message };
    button.disabled = false;
    render();
  }
}

async function handleDeleteAssetGroup(button) {
  const group = button.getAttribute("data-group");
  const name = button.getAttribute("data-name") || group;
  const confirmed = window.prompt(`解散小组后成员关系会移除，组内 Skill/Agent 会转为无小组归属。请输入小组名称确认：${name}`, "");
  if (confirmed !== name) {
    state.flash = { route: location.pathname, text: "解散已取消，确认名称不匹配。" };
    render();
    return;
  }
  button.disabled = true;
  try {
    await api(`/api/groups/${encodeURIComponent(group)}`, { method: "DELETE" });
    resetMarketplaceCache();
    await loadBootstrap({ quiet: true });
    state.flash = { route: "/groups", text: "小组已解散。" };
    navigate("/groups");
  } catch (error) {
    state.flash = { route: location.pathname, text: error.message };
    button.disabled = false;
    render();
  }
}

async function handleAddAssetGroupMember(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const group = form.getAttribute("data-group");
  const formData = new FormData(form);
  const username = String(formData.get("username") || "").trim();
  message.textContent = "正在添加...";
  message.className = "form-message";
  submit.disabled = true;
  try {
    await api(`/api/groups/${encodeURIComponent(group)}/members`, {
      method: "POST",
      body: JSON.stringify({ username }),
    });
    await loadBootstrap({ quiet: true });
    render();
  } catch (error) {
    message.textContent = error.message;
    message.className = "form-message error";
    submit.disabled = false;
  }
}

async function handleToggleAssetFavorite(button) {
  const slug = button.getAttribute("data-slug");
  const favorited = button.getAttribute("data-favorited") === "1";
  button.disabled = true;
  try {
    const result = await api(`/api/marketplace/${encodeURIComponent(slug)}/favorite`, {
      method: favorited ? "DELETE" : "POST",
    });
    state.marketplace.details[slug] = { asset: result.asset };
    resetMarketplaceCache();
    await loadBootstrap({ quiet: true });
    render();
  } catch (error) {
    state.flash = { route: location.pathname, text: error.message };
    button.disabled = false;
    render();
  }
}

async function handleRateAsset(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const slug = form.getAttribute("data-slug");
  const rating = Number.parseInt(new FormData(form).get("rating"), 10);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    setFormMessage(message, "请选择 1 到 5 分。", "error");
    return;
  }
  submit.disabled = true;
  try {
    const result = await api(`/api/marketplace/${encodeURIComponent(slug)}/rating`, {
      method: "POST",
      body: JSON.stringify({ rating }),
    });
    state.marketplace.details[slug] = { asset: result.asset };
    resetMarketplaceCache();
    await loadBootstrap({ quiet: true });
    render();
  } catch (error) {
    setFormMessage(message, error.message, "error");
    submit.disabled = false;
  }
}

async function handleClearAssetRating(button) {
  const slug = button.getAttribute("data-slug");
  button.disabled = true;
  try {
    const result = await api(`/api/marketplace/${encodeURIComponent(slug)}/rating`, {
      method: "DELETE",
    });
    state.marketplace.details[slug] = { asset: result.asset };
    resetMarketplaceCache();
    await loadBootstrap({ quiet: true });
    render();
  } catch (error) {
    state.flash = { route: location.pathname, text: error.message };
    button.disabled = false;
    render();
  }
}

async function handleReviewContent(button) {
  const id = button.getAttribute("data-id");
  const action = button.getAttribute("data-action");
  let reason = "";
  if (["reject", "hide", "takedown"].includes(action)) {
    const templates = moderationMeta().rejectionReasons || [];
    const title = action === "hide" ? "隐藏原因" : action === "takedown" ? "下架原因" : "拒绝原因";
    const templateText = templates.map((item, index) => `${index + 1}. ${item.label}：${item.text}`).join("\n");
    const input = window.prompt(`${title}，可填模板序号或直接输入：\n${templateText}`, templates[0]?.text || "");
    if (input === null) return;
    const selected = templates[Number(input.trim()) - 1];
    reason = selected ? selected.text : input;
  }
  button.disabled = true;
  try {
    await api(`/api/admin/moderation/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify({ action, reason }),
    });
    state.moderation.data = null;
    resetMarketplaceCache();
    await loadBootstrap({ quiet: true });
    render();
  } catch (error) {
    state.moderation.error = error.message;
    button.disabled = false;
    render();
  }
}

async function handleAdminUserSuspension(form, submitter) {
  const message = form.querySelector("[data-form-message]");
  const submitButtons = [...form.querySelectorAll("button")];
  const formData = new FormData(form);
  const username = String(formData.get("username") || "").trim();
  const reason = String(formData.get("reason") || "").trim();
  const action = submitter?.value === "unsuspend" ? "unsuspend" : "suspend";
  if (!username) {
    setFormMessage(message, "请填写用户名。", "error");
    return;
  }
  if (action === "suspend" && !reason) {
    setFormMessage(message, "封禁账号必须填写原因。", "error");
    return;
  }
  submitButtons.forEach((button) => {
    button.disabled = true;
  });
  setFormMessage(message, action === "suspend" ? "正在封禁账号..." : "正在解封账号...");
  try {
    await api(`/api/admin/users/${encodeURIComponent(username)}/suspension`, {
      method: action === "suspend" ? "POST" : "DELETE",
      body: action === "suspend" ? JSON.stringify({ reason }) : undefined,
    });
    form.reset();
    state.moderation.data = null;
    setFormMessage(message, action === "suspend" ? "账号已封禁，现有登录会话已撤销。" : "账号已解封。", "success");
    await loadBootstrap({ quiet: true });
    render();
  } catch (error) {
    setFormMessage(message, error.message, "error");
  } finally {
    submitButtons.forEach((button) => {
      button.disabled = false;
    });
  }
}

async function handleReportTarget(button) {
  const targetType = button.getAttribute("data-target-type") || "";
  const targetId = button.getAttribute("data-target-id") || "";
  const reason = window.prompt("举报原因：") || "";
  if (!reason.trim()) return;
  const detail = window.prompt("补充说明，可留空：") || "";
  button.disabled = true;
  try {
    await api("/api/reports", {
      method: "POST",
      body: JSON.stringify({ targetType, targetId, reason, detail }),
    });
    state.flash = { route: location.pathname, text: "举报已提交，维护者会在审核后台处理。" };
    render();
  } catch (error) {
    state.flash = { route: location.pathname, text: error.message };
    button.disabled = false;
    render();
  }
}

async function handleModerationReport(button) {
  const id = button.getAttribute("data-id");
  const status = button.getAttribute("data-status");
  const takedown = button.getAttribute("data-takedown") === "1";
  const reason = takedown ? window.prompt("下架原因：") || "" : "";
  if (takedown && !reason.trim()) return;
  button.disabled = true;
  try {
    await api(`/api/admin/reports/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify({ status, takedown, reason }),
    });
    state.moderation.data = null;
    await loadBootstrap({ quiet: true });
    render();
  } catch (error) {
    state.moderation.error = error.message;
    button.disabled = false;
    render();
  }
}

async function handleLiftTakedown(button) {
  const id = button.getAttribute("data-id");
  if (!window.confirm("确定解除这条下架记录吗？")) return;
  button.disabled = true;
  try {
    await api(`/api/admin/takedowns/${encodeURIComponent(id)}`, { method: "DELETE" });
    state.moderation.data = null;
    await loadBootstrap({ quiet: true });
    render();
  } catch (error) {
    state.moderation.error = error.message;
    button.disabled = false;
    render();
  }
}

async function handleCreateOrganization(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const formData = new FormData(form);
  const payload = {
    name: String(formData.get("name") || "").trim(),
    slug: String(formData.get("slug") || "").trim(),
    description: String(formData.get("description") || "").trim(),
  };

  message.textContent = "正在创建组织...";
  message.className = "form-message";
  submit.disabled = true;

  try {
    const result = await api("/api/orgs", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    state.organizations.list = null;
    state.organizations.listError = "";
    navigate(organizationUrl(result.organization));
  } catch (error) {
    message.textContent = error.message;
    message.className = "form-message error";
    submit.disabled = false;
  }
}

async function handleAddOrganizationMember(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const orgSlug = form.getAttribute("data-org");
  const formData = new FormData(form);
  const payload = {
    username: String(formData.get("username") || "").trim(),
    role: String(formData.get("role") || "member"),
  };

  message.textContent = "正在添加组织成员...";
  message.className = "form-message";
  submit.disabled = true;

  try {
    const result = await api(`/api/orgs/${encodeURIComponent(orgSlug)}/members`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    updateOrganizationDetail(orgSlug, { members: result.members || [] });
    state.organizations.list = null;
    state.flash = { route: location.pathname, text: "组织成员已保存。" };
    render();
  } catch (error) {
    message.textContent = error.message;
    message.className = "form-message error";
    submit.disabled = false;
  }
}

async function handleInviteOrganizationMember(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const orgSlug = form.getAttribute("data-org");
  const formData = new FormData(form);
  const payload = {
    username: String(formData.get("username") || "").trim(),
    role: String(formData.get("role") || "member"),
  };

  message.textContent = "正在发送组织邀请...";
  message.className = "form-message";
  submit.disabled = true;

  try {
    const result = await api(`/api/orgs/${encodeURIComponent(orgSlug)}/invitations`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    updateOrganizationDetail(orgSlug, { invitations: result.invitations || [] });
    state.organizations.list = null;
    state.flash = { route: location.pathname, text: "组织邀请已发送。" };
    render();
  } catch (error) {
    message.textContent = error.message;
    message.className = "form-message error";
    submit.disabled = false;
  }
}

async function handleCancelOrganizationInvitation(button) {
  const orgSlug = button.getAttribute("data-org");
  const id = button.getAttribute("data-id");
  const originalText = button.textContent;

  button.disabled = true;
  button.textContent = "正在取消...";

  try {
    const result = await api(`/api/orgs/${encodeURIComponent(orgSlug)}/invitations/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    updateOrganizationDetail(orgSlug, { invitations: result.invitations || [] });
    state.flash = { route: location.pathname, text: "组织邀请已取消。" };
    render();
  } catch (error) {
    button.disabled = false;
    button.textContent = originalText;
    state.flash = { route: location.pathname, text: error.message };
    render();
  }
}

async function handleRemoveOrganizationMember(button) {
  const orgSlug = button.getAttribute("data-org");
  const username = button.getAttribute("data-username");
  const originalText = button.textContent;

  button.disabled = true;
  button.textContent = "正在移除...";

  try {
    const result = await api(`/api/orgs/${encodeURIComponent(orgSlug)}/members/${encodeURIComponent(username)}`, {
      method: "DELETE",
    });
    updateOrganizationDetail(orgSlug, { members: result.members || [] });
    state.organizations.list = null;
    state.flash = { route: location.pathname, text: "组织成员已移除。" };
    render();
  } catch (error) {
    button.disabled = false;
    button.textContent = originalText;
    state.flash = { route: location.pathname, text: error.message };
    render();
  }
}

async function handleRespondOrganizationInvitation(button) {
  const id = button.getAttribute("data-id");
  const action = button.getAttribute("data-action");
  const originalText = button.textContent;

  button.disabled = true;
  button.textContent = action === "accept" ? "正在接受..." : "正在拒绝...";

  try {
    const result = await api(`/api/user/organization-invitations/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify({ action }),
    });
    state.organizationInvitations.data = null;
    resetOrganizations();
    await refreshNotificationCount({ renderAfter: false });
    state.flash = { route: location.pathname, text: action === "accept" ? "已接受组织邀请。" : "已拒绝组织邀请。" };
    render();
    return result;
  } catch (error) {
    button.disabled = false;
    button.textContent = originalText;
    state.flash = { route: location.pathname, text: error.message };
    render();
  }
}

async function handleCreateTeam(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const orgSlug = form.getAttribute("data-org");
  const formData = new FormData(form);
  const payload = {
    name: String(formData.get("name") || "").trim(),
    slug: String(formData.get("slug") || "").trim(),
    description: String(formData.get("description") || "").trim(),
  };

  message.textContent = "正在创建团队...";
  message.className = "form-message";
  submit.disabled = true;

  try {
    const result = await api(`/api/orgs/${encodeURIComponent(orgSlug)}/teams`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    updateOrganizationDetail(orgSlug, { teams: result.teams || [] });
    state.organizations.list = null;
    state.flash = { route: location.pathname, text: "团队已创建。" };
    render();
  } catch (error) {
    message.textContent = error.message;
    message.className = "form-message error";
    submit.disabled = false;
  }
}

async function handleDeleteTeam(button) {
  const orgSlug = button.getAttribute("data-org");
  const teamSlug = button.getAttribute("data-team");
  if (!window.confirm(`确定删除团队 ${teamSlug} 吗？团队成员和仓库授权会一起清理。`)) return;
  const originalText = button.textContent;

  button.disabled = true;
  button.textContent = "正在删除...";

  try {
    const result = await api(`/api/orgs/${encodeURIComponent(orgSlug)}/teams/${encodeURIComponent(teamSlug)}`, {
      method: "DELETE",
    });
    updateOrganizationDetail(orgSlug, { teams: result.teams || [] });
    state.organizations.list = null;
    state.flash = { route: location.pathname, text: "团队已删除。" };
    render();
  } catch (error) {
    button.disabled = false;
    button.textContent = originalText;
    state.flash = { route: location.pathname, text: error.message };
    render();
  }
}

async function handleAddTeamMember(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const orgSlug = form.getAttribute("data-org");
  const teamSlug = form.getAttribute("data-team");
  const formData = new FormData(form);
  const payload = {
    username: String(formData.get("username") || "").trim(),
  };

  message.textContent = "正在加入团队...";
  message.className = "form-message";
  submit.disabled = true;

  try {
    const result = await api(`/api/orgs/${encodeURIComponent(orgSlug)}/teams/${encodeURIComponent(teamSlug)}/members`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    replaceOrganizationTeam(orgSlug, result.team);
    state.flash = { route: location.pathname, text: "团队成员已加入。" };
    render();
  } catch (error) {
    message.textContent = error.message;
    message.className = "form-message error";
    submit.disabled = false;
  }
}

async function handleRemoveTeamMember(button) {
  const orgSlug = button.getAttribute("data-org");
  const teamSlug = button.getAttribute("data-team");
  const username = button.getAttribute("data-username");
  const originalText = button.textContent;

  button.disabled = true;
  button.textContent = "正在移除...";

  try {
    const result = await api(`/api/orgs/${encodeURIComponent(orgSlug)}/teams/${encodeURIComponent(teamSlug)}/members/${encodeURIComponent(username)}`, {
      method: "DELETE",
    });
    replaceOrganizationTeam(orgSlug, result.team);
    state.flash = { route: location.pathname, text: "团队成员已移除。" };
    render();
  } catch (error) {
    button.disabled = false;
    button.textContent = originalText;
    state.flash = { route: location.pathname, text: error.message };
    render();
  }
}

async function handleGrantTeamRepository(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const orgSlug = form.getAttribute("data-org");
  const teamSlug = form.getAttribute("data-team");
  const formData = new FormData(form);
  const payload = {
    repoId: String(formData.get("repoId") || "").trim(),
    permission: String(formData.get("permission") || "read"),
  };

  message.textContent = "正在保存团队仓库授权...";
  message.className = "form-message";
  submit.disabled = true;

  try {
    const result = await api(`/api/orgs/${encodeURIComponent(orgSlug)}/teams/${encodeURIComponent(teamSlug)}/repos`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    replaceOrganizationTeam(orgSlug, result.team);
    state.flash = { route: location.pathname, text: "团队仓库授权已保存。" };
    render();
  } catch (error) {
    message.textContent = error.message;
    message.className = "form-message error";
    submit.disabled = false;
  }
}

async function handleRemoveTeamRepository(button) {
  const orgSlug = button.getAttribute("data-org");
  const teamSlug = button.getAttribute("data-team");
  const repoId = button.getAttribute("data-repo-id");
  const originalText = button.textContent;

  button.disabled = true;
  button.textContent = "正在移除...";

  try {
    const result = await api(`/api/orgs/${encodeURIComponent(orgSlug)}/teams/${encodeURIComponent(teamSlug)}/repos/${encodeURIComponent(repoId)}`, {
      method: "DELETE",
    });
    replaceOrganizationTeam(orgSlug, result.team);
    state.flash = { route: location.pathname, text: "团队仓库授权已移除。" };
    render();
  } catch (error) {
    button.disabled = false;
    button.textContent = originalText;
    state.flash = { route: location.pathname, text: error.message };
    render();
  }
}

async function handleUpdateRepoSettings(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const owner = form.getAttribute("data-owner");
  const repoName = form.getAttribute("data-repo");
  const formData = new FormData(form);
  const payload = {
    description: String(formData.get("description") || ""),
    topics: String(formData.get("topics") || ""),
    defaultBranch: String(formData.get("defaultBranch") || ""),
    protectDefaultBranch: formData.has("protectDefaultBranch"),
    language: String(formData.get("language") || ""),
    license: String(formData.get("license") || ""),
    visibility: String(formData.get("visibility") || "public"),
  };

  state.flash = null;
  message.textContent = "正在保存仓库设置...";
  message.className = "form-message";
  submit.disabled = true;

  try {
    await api(`/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/settings`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    invalidateRepositoryDirectory();
    await loadBootstrap({ quiet: true });
    state.flash = { route: location.pathname, text: "仓库设置已保存。" };
    render();
  } catch (error) {
    message.textContent = error.message;
    message.className = "form-message error";
    submit.disabled = false;
  }
}

async function handleInviteCollaborator(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const owner = form.getAttribute("data-owner");
  const repoName = form.getAttribute("data-repo");
  const formData = new FormData(form);
  const payload = Object.fromEntries(formData.entries());

  message.textContent = "正在发送协作邀请...";
  message.className = "form-message";
  submit.disabled = true;

  try {
    await api(`/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/collaborator-invitations`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    await loadBootstrap({ quiet: true });
    state.flash = { route: location.pathname, text: "协作邀请已发送。" };
    render();
  } catch (error) {
    message.textContent = error.message;
    message.className = "form-message error";
    submit.disabled = false;
  }
}

function webhookPayloadFromForm(form, options = {}) {
  const formData = new FormData(form);
  const payload = {
    url: String(formData.get("url") || "").trim(),
    events: formData.getAll("events").map((value) => String(value || "").trim()).filter(Boolean),
    active: formData.has("active"),
  };
  const secret = String(formData.get("secret") || "").trim();
  if (secret || options.includeEmptySecret) payload.secret = secret;
  return payload;
}

async function handleCreateWebhook(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const owner = form.getAttribute("data-owner");
  const repoName = form.getAttribute("data-repo");
  const payload = webhookPayloadFromForm(form, { includeEmptySecret: true });

  message.textContent = "正在添加 webhook...";
  message.className = "form-message";
  submit.disabled = true;

  try {
    await api(`/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/webhooks`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    await loadBootstrap({ quiet: true });
    state.flash = { route: location.pathname, text: "Webhook 已添加。" };
    render();
  } catch (error) {
    message.textContent = error.message;
    message.className = "form-message error";
    submit.disabled = false;
  }
}

async function handleUpdateWebhook(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const owner = form.getAttribute("data-owner");
  const repoName = form.getAttribute("data-repo");
  const id = form.getAttribute("data-id");
  const payload = webhookPayloadFromForm(form);

  message.textContent = "正在保存 webhook...";
  message.className = "form-message";
  submit.disabled = true;

  try {
    await api(`/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/webhooks/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    await loadBootstrap({ quiet: true });
    state.flash = { route: location.pathname, text: "Webhook 已保存。" };
    render();
  } catch (error) {
    message.textContent = error.message;
    message.className = "form-message error";
    submit.disabled = false;
  }
}

async function handleDeleteWebhook(button) {
  if (!window.confirm("确定删除这个 webhook 吗？已有投递记录也会一起清理。")) return;
  const owner = button.getAttribute("data-owner");
  const repoName = button.getAttribute("data-repo");
  const id = button.getAttribute("data-id");
  const originalText = button.textContent;

  button.disabled = true;
  button.textContent = "正在删除...";

  try {
    await api(`/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/webhooks/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    await loadBootstrap({ quiet: true });
    state.flash = { route: location.pathname, text: "Webhook 已删除。" };
    render();
  } catch (error) {
    button.disabled = false;
    button.textContent = originalText;
  }
}

async function handleCancelCollaboratorInvitation(button) {
  const owner = button.getAttribute("data-owner");
  const repoName = button.getAttribute("data-repo");
  const id = button.getAttribute("data-id");
  const originalText = button.textContent;

  button.disabled = true;
  button.textContent = "正在取消...";

  try {
    await api(`/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/collaborator-invitations/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    await loadBootstrap({ quiet: true });
    state.flash = { route: location.pathname, text: "协作邀请已取消。" };
    render();
  } catch (error) {
    button.disabled = false;
    button.textContent = originalText;
  }
}

async function handleRespondCollaboratorInvitation(button) {
  const id = button.getAttribute("data-id");
  const action = button.getAttribute("data-action");
  const originalText = button.textContent;

  button.disabled = true;
  button.textContent = action === "accept" ? "正在接受..." : "正在拒绝...";

  try {
    await api(`/api/user/collaborator-invitations/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify({ action }),
    });
    state.collaboratorInvitations.data = null;
    state.subscriptionPrefs.data = null;
    await loadBootstrap({ quiet: true });
    state.flash = { route: location.pathname, text: action === "accept" ? "已接受协作邀请。" : "已拒绝协作邀请。" };
    render();
  } catch (error) {
    button.disabled = false;
    button.textContent = originalText;
  }
}

async function handleRemoveCollaborator(button) {
  const owner = button.getAttribute("data-owner");
  const repoName = button.getAttribute("data-repo");
  const username = button.getAttribute("data-username");
  const originalText = button.textContent;

  button.disabled = true;
  button.textContent = "正在移除...";

  try {
    await api(`/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/collaborators/${encodeURIComponent(username)}`, {
      method: "DELETE",
    });
    await loadBootstrap({ quiet: true });
    state.flash = { route: location.pathname, text: "协作者已移除。" };
    render();
  } catch (error) {
    button.disabled = false;
    button.textContent = originalText;
  }
}

function formPayload(form, listNames = []) {
  const formData = new FormData(form);
  const payload = Object.fromEntries(formData.entries());
  for (const name of listNames) {
    payload[name] = formData.getAll(name).map((value) => String(value || "").trim()).filter(Boolean);
  }
  return payload;
}

function setRepoIssueMeta(owner, repoName, meta) {
  const cache = state.repoCache[`${owner}/${repoName}`.toLowerCase()];
  if (cache && meta) cache.issueMeta = meta;
}

async function handleCreateIssueLabel(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const owner = form.getAttribute("data-owner");
  const repoName = form.getAttribute("data-repo");
  const payload = formPayload(form);

  message.textContent = "正在新增标签...";
  message.className = "form-message";
  submit.disabled = true;

  try {
    const result = await api(`/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/labels`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    setRepoIssueMeta(owner, repoName, result.meta);
    state.flash = { route: location.pathname, text: "标签已新增。" };
    render();
  } catch (error) {
    message.textContent = error.message;
    message.className = "form-message error";
    submit.disabled = false;
  }
}

async function handleUpdateIssueLabel(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const owner = form.getAttribute("data-owner");
  const repoName = form.getAttribute("data-repo");
  const id = form.getAttribute("data-id");
  const payload = formPayload(form);

  message.textContent = "正在保存标签...";
  message.className = "form-message";
  submit.disabled = true;

  try {
    const result = await api(`/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/labels/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    setRepoIssueMeta(owner, repoName, result.meta);
    state.flash = { route: location.pathname, text: "标签已保存。" };
    render();
  } catch (error) {
    message.textContent = error.message;
    message.className = "form-message error";
    submit.disabled = false;
  }
}

async function handleDeleteIssueLabel(button) {
  const owner = button.getAttribute("data-owner");
  const repoName = button.getAttribute("data-repo");
  const id = button.getAttribute("data-id");
  const originalText = button.textContent;
  button.disabled = true;
  button.textContent = "正在删除...";

  try {
    const result = await api(`/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/labels/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    setRepoIssueMeta(owner, repoName, result.meta);
    state.flash = { route: location.pathname, text: "标签已删除。" };
    render();
  } catch (error) {
    button.disabled = false;
    button.textContent = originalText;
  }
}

async function handleCreateIssueTemplate(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const owner = form.getAttribute("data-owner");
  const repoName = form.getAttribute("data-repo");
  const payload = formPayload(form, ["labels", "assignees"]);

  message.textContent = "正在新增模板...";
  message.className = "form-message";
  submit.disabled = true;

  try {
    const result = await api(`/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/templates`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    setRepoIssueMeta(owner, repoName, result.meta);
    state.flash = { route: location.pathname, text: "模板已新增。" };
    render();
  } catch (error) {
    message.textContent = error.message;
    message.className = "form-message error";
    submit.disabled = false;
  }
}

async function handleUpdateIssueTemplate(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const owner = form.getAttribute("data-owner");
  const repoName = form.getAttribute("data-repo");
  const id = form.getAttribute("data-id");
  const payload = formPayload(form, ["labels", "assignees"]);

  message.textContent = "正在保存模板...";
  message.className = "form-message";
  submit.disabled = true;

  try {
    const result = await api(`/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/templates/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    setRepoIssueMeta(owner, repoName, result.meta);
    state.flash = { route: location.pathname, text: "模板已保存。" };
    render();
  } catch (error) {
    message.textContent = error.message;
    message.className = "form-message error";
    submit.disabled = false;
  }
}

async function handleDeleteIssueTemplate(button) {
  const owner = button.getAttribute("data-owner");
  const repoName = button.getAttribute("data-repo");
  const id = button.getAttribute("data-id");
  const originalText = button.textContent;
  button.disabled = true;
  button.textContent = "正在删除...";

  try {
    const result = await api(`/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/templates/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    setRepoIssueMeta(owner, repoName, result.meta);
    state.flash = { route: location.pathname, text: "模板已删除。" };
    render();
  } catch (error) {
    button.disabled = false;
    button.textContent = originalText;
  }
}

async function handleDeleteRepo(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const owner = form.getAttribute("data-owner");
  const repoName = form.getAttribute("data-repo");
  const formData = new FormData(form);
  const confirmName = String(formData.get("confirmName") || "").trim();

  state.flash = null;
  if (confirmName !== repoName) {
    message.textContent = `请输入完整仓库名 ${repoName} 后再删除。`;
    message.className = "form-message error";
    return;
  }

  message.textContent = "正在删除仓库、本地 Git 数据和相关 Issue...";
  message.className = "form-message";
  submit.disabled = true;

  try {
    await api(`/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}`, {
      method: "DELETE",
      body: JSON.stringify({ confirmName }),
    });
    delete state.repoCache[`${owner.toLowerCase()}/${repoName.toLowerCase()}`];
    invalidateRepositoryDirectory();
    await loadBootstrap({ quiet: true });
    navigate("/home");
  } catch (error) {
    message.textContent = error.message;
    message.className = "form-message error";
    submit.disabled = false;
  }
}

async function handleLogin(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const formData = new FormData(form);
  const redirect = safeRedirectPath(formData.get("redirect") || "/home");
  const payload = {
    username: String(formData.get("username") || "").trim(),
    password: String(formData.get("password") || ""),
    captchaId: String(formData.get("captchaId") || ""),
    captchaAnswer: String(formData.get("captchaAnswer") || "").trim(),
  };

  message.textContent = "正在登录...";
  message.className = "form-message";
  submit.disabled = true;

  try {
    const result = await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    state.auth.user = result.user;
    resetNotifications();
    resetSubscriptionPreferences();
    resetNotificationTypePreferences();
    resetCollaboratorInvitations();
    resetOrganizationInvitations();
    resetOrganizations();
    state.loginCaptcha = null;
    await loadBootstrap({ quiet: true });
    navigate(redirect);
  } catch (error) {
    message.textContent = error.message;
    message.className = "form-message error";
    submit.disabled = false;
    state.loginCaptcha = null;
    ensureLoginCaptcha(true);
  }
}

function handleRegisterNext(button) {
  const form = button.closest("[data-register]");
  if (!form) return;
  const message = form.querySelector("[data-form-message]");
  const draft = syncRegisterDraftFromForm(form);
  const error = validateRegisterStepOneDraft(draft);
  if (error) {
    state.registerFlow.notice = { kind: "error", text: error };
    message.textContent = error;
    message.className = "form-message error";
    return;
  }
  message.textContent = "";
  state.registerFlow.notice = null;
  state.registerFlow.step = 2;
  state.registerCaptcha = null;
  render();
}

function handleRegisterBack(button) {
  const form = button.closest("[data-register]");
  if (form) syncRegisterDraftFromForm(form);
  state.registerFlow.step = 1;
  render();
}

async function handleSendRegisterSms(button) {
  const form = button.closest("[data-register]");
  if (!form) return;
  const message = form.querySelector("[data-form-message]");
  const draft = syncRegisterDraftFromForm(form);
  const validationError = validateRegisterStepOneDraft(draft);
  const payload = {
    username: draft.username,
    phone: draft.phone,
    purpose: "register",
    precheck: "register-step-1",
  };

  if (validationError) {
    state.registerFlow.notice = { kind: "error", text: validationError };
    message.textContent = validationError;
    message.className = "form-message error";
    return;
  }
  if (registerCountdownSeconds() > 0) return;

  message.textContent = "正在发送短信验证码...";
  message.className = "form-message";
  state.registerFlow.notice = { kind: "", text: "正在发送短信验证码..." };
  button.disabled = true;
  button.textContent = "发送中...";
  let shouldRender = false;

  try {
    const result = await api("/api/sms/send-code", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    const smsInput = form.querySelector('input[name="smsCode"]');
    if (result.devCode) {
      draft.smsCode = result.devCode;
      if (smsInput) smsInput.value = result.devCode;
    }
    const successText = result.devCode ? `本地开发验证码：${result.devCode}` : result.message || "验证码已发送。";
    message.textContent = successText;
    message.className = "form-message success";
    state.registerFlow.notice = { kind: "success", text: successText };
    startRegisterSmsCountdown(60);
    shouldRender = true;
  } catch (error) {
    state.registerFlow.notice = { kind: "error", text: error.message };
    message.textContent = error.message;
    message.className = "form-message error";
  } finally {
    if (shouldRender) {
      render();
    } else {
      button.disabled = false;
      button.textContent = "发送验证码";
    }
  }
}

async function handleRegister(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  syncRegisterDraftFromForm(form);
  const formData = new FormData(form);
  const redirect = safeRedirectPath(formData.get("redirect") || "/home");
  const payload = {
    username: String(formData.get("username") || "").trim(),
    displayName: String(formData.get("displayName") || "").trim(),
    password: String(formData.get("password") || ""),
    phone: String(formData.get("phone") || "").trim(),
    smsCode: String(formData.get("smsCode") || "").trim(),
    captchaId: String(formData.get("captchaId") || ""),
    captchaAnswer: String(formData.get("captchaAnswer") || "").trim(),
    termsVersion: String(formData.get("termsVersion") || "").trim(),
    privacyVersion: String(formData.get("privacyVersion") || "").trim(),
    agreeLegal: formData.get("agreeLegal") === "true",
  };

  const validationError = validateRegisterStepOneDraft(registerDraft());
  if (validationError) {
    state.registerFlow.step = 1;
    render();
    return;
  }
  if (!payload.smsCode) {
    state.registerFlow.notice = { kind: "error", text: "请输入短信验证码。" };
    message.textContent = "请输入短信验证码。";
    message.className = "form-message error";
    return;
  }
  if (!payload.captchaId || !payload.captchaAnswer) {
    state.registerFlow.notice = { kind: "error", text: "请先完成人机验证。" };
    message.textContent = "请先完成人机验证。";
    message.className = "form-message error";
    return;
  }
  if (!payload.agreeLegal) {
    state.registerFlow.notice = { kind: "error", text: "请先确认用户协议、隐私政策和社区规范。" };
    message.textContent = "请先确认用户协议、隐私政策和社区规范。";
    message.className = "form-message error";
    return;
  }

  message.textContent = "正在注册账号...";
  message.className = "form-message";
  state.registerFlow.notice = { kind: "", text: "正在注册账号..." };
  submit.disabled = true;

  try {
    const result = await api("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    state.auth.user = result.user;
    resetNotifications();
    resetSubscriptionPreferences();
    resetNotificationTypePreferences();
    resetCollaboratorInvitations();
    resetOrganizationInvitations();
    resetOrganizations();
    resetRegisterFlow();
    await loadBootstrap({ quiet: true });
    navigate(redirect);
  } catch (error) {
    state.registerFlow.notice = { kind: "error", text: error.message };
    message.textContent = error.message;
    message.className = "form-message error";
    submit.disabled = false;
    if (String(error.message || "").includes("短信验证码")) {
      registerDraft().smsCode = "";
      clearRegisterSmsCountdown();
    }
    registerDraft().captchaAnswer = "";
    state.registerCaptcha = null;
    ensureRegisterCaptcha(true);
  }
}

async function handleLegalConsent(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const formData = new FormData(form);
  const payload = {
    termsVersion: String(formData.get("termsVersion") || "").trim(),
    privacyVersion: String(formData.get("privacyVersion") || "").trim(),
    agreeLegal: formData.get("agreeLegal") === "true",
  };

  message.textContent = "正在记录协议确认...";
  message.className = "form-message";
  submit.disabled = true;

  try {
    await api("/api/legal/consents", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    await loadBootstrap({ quiet: true });
    navigate("/home");
  } catch (error) {
    message.textContent = error.message;
    message.className = "form-message error";
    submit.disabled = false;
  }
}

async function handleLogout() {
  try {
    await api("/api/auth/logout", { method: "POST", body: "{}" });
  } catch (error) {
    // Local logout should still clear the browser state if the server session is gone.
  }
  state.auth.user = null;
  resetNotifications();
  resetSubscriptionPreferences();
  resetNotificationTypePreferences();
  resetCollaboratorInvitations();
  resetOrganizationInvitations();
  resetOrganizations();
  await loadBootstrap({ quiet: true });
  navigate("/login");
}

function applyNotificationPayload(payload) {
  const filters = notificationFilters();
  state.notifications.unreadCount = payload.unreadCount || 0;
  state.notifications.data = payload;
  state.notifications.key = notificationListKey(filters);
  state.notifications.loading = false;
  state.notifications.error = "";
}

async function handleNotificationBulkAction(ids, action, trigger = null) {
  if (!ids.length) {
    state.flash = { route: location.pathname, text: "先选择要处理的通知。" };
    render();
    return;
  }
  const labels = {
    read: "标为已读",
    archive: "归档",
    delete: "删除",
  };
  if (!["read", "archive", "delete"].includes(action)) return;
  const originalText = trigger?.textContent || "";
  if (trigger) {
    trigger.disabled = true;
    trigger.textContent = "正在处理...";
  }

  try {
    const result = await api(notificationBulkApiPath(notificationFilters()), {
      method: "PATCH",
      body: JSON.stringify({ ids, action }),
    });
    applyNotificationPayload(result);
    state.flash = { route: location.pathname, text: `${labels[action]}完成，已处理 ${result.changed || 0} 条。` };
    render();
  } catch (error) {
    state.flash = { route: location.pathname, text: error.message };
    if (trigger) {
      trigger.disabled = false;
      trigger.textContent = originalText;
    }
    render();
  }
}

async function handleBulkNotifications(form, action) {
  const ids = [...form.querySelectorAll("input[name='notificationId']:checked")].map((input) => input.value);
  const trigger = [...form.querySelectorAll("button[name='action']")].find((button) => button.value === action);
  await handleNotificationBulkAction(ids, action, trigger);
}

async function handleNotificationAction(button) {
  const id = button.getAttribute("data-notification-id") || "";
  const action = button.getAttribute("data-notification-action") || "";
  await handleNotificationBulkAction(id ? [id] : [], action, button);
}

async function handleMarkNotificationRead(button) {
  const notificationId = button.getAttribute("data-mark-notification-read");
  const originalText = button.textContent;
  button.disabled = true;
  button.textContent = "正在更新...";

  try {
    const result = await api(`/api/notifications/${encodeURIComponent(notificationId)}/read`, {
      method: "PATCH",
      body: "{}",
    });
    state.notifications.unreadCount = result.unreadCount || 0;
    state.notifications.data = null;
    ensureNotificationList(notificationFilters());
    render();
  } catch (error) {
    button.disabled = false;
    button.textContent = originalText;
  }
}

async function handleMarkAllNotificationsRead(button) {
  const originalText = button.textContent;
  button.disabled = true;
  button.textContent = "正在更新...";

  try {
    const result = await api("/api/notifications/read-all", {
      method: "PATCH",
      body: "{}",
    });
    state.notifications.unreadCount = result.unreadCount || 0;
    state.notifications.data = null;
    ensureNotificationList(notificationFilters());
    render();
  } catch (error) {
    button.disabled = false;
    button.textContent = originalText;
  }
}

async function handleChangePassword(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const formData = new FormData(form);
  const payload = Object.fromEntries(formData.entries());

  message.textContent = "正在更新密码...";
  message.className = "form-message";
  submit.disabled = true;

  try {
    await api("/api/user/password", {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    form.reset();
    message.textContent = "密码已更新。";
    message.className = "form-message success";
  } catch (error) {
    message.textContent = error.message;
    message.className = "form-message error";
  } finally {
    submit.disabled = false;
  }
}

async function refreshSecurityData() {
  const payload = await api("/api/user/security");
  state.security.data = payload;
  state.security.loading = false;
  state.security.error = "";
  render();
}

async function handleCreateSshKey(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const formData = new FormData(form);
  const payload = {
    name: String(formData.get("name") || "").trim(),
    publicKey: String(formData.get("publicKey") || "").trim(),
  };
  message.textContent = "正在添加 SSH 公钥...";
  message.className = "form-message";
  submit.disabled = true;
  try {
    await api("/api/user/ssh-keys", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    await refreshSecurityData();
  } catch (error) {
    message.textContent = error.message;
    message.className = "form-message error";
    submit.disabled = false;
  }
}

async function handleRevokeSshKey(button) {
  const keyId = button.getAttribute("data-revoke-ssh-key");
  const originalText = button.textContent;
  button.disabled = true;
  button.textContent = "正在撤销...";
  try {
    await api(`/api/user/ssh-keys/${encodeURIComponent(keyId)}`, { method: "DELETE" });
    await refreshSecurityData();
  } catch (error) {
    button.disabled = false;
    button.textContent = originalText;
  }
}

async function handleRevokeSession(button) {
  const sessionId = button.getAttribute("data-revoke-session");
  const originalText = button.textContent;
  button.disabled = true;
  button.textContent = "正在撤销...";

  try {
    const result = await api(`/api/user/sessions/${encodeURIComponent(sessionId)}`, { method: "DELETE" });
    if (result.revokedCurrent) {
      state.auth.user = null;
      state.security.data = null;
      await loadBootstrap({ quiet: true });
      navigate("/login");
      return;
    }
    await refreshSecurityData();
  } catch (error) {
    button.disabled = false;
    button.textContent = originalText;
  }
}

async function handleCreateIssue(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const owner = form.getAttribute("data-owner");
  const repoName = form.getAttribute("data-repo");
  const payload = formPayload(form, ["labels", "assignees"]);

  message.textContent = "正在发布 Issue...";
  message.className = "form-message";
  submit.disabled = true;

  try {
    const issue = await api(`/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/issues`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    invalidateIssueLists(owner, repoName);
    await loadBootstrap({ quiet: true });
    navigate(`/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/issues/${issue.number}`);
  } catch (error) {
    message.textContent = error.message;
    message.className = "form-message error";
    submit.disabled = false;
  }
}

async function handleUpdateIssue(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const owner = form.getAttribute("data-owner");
  const repoName = form.getAttribute("data-repo");
  const number = form.getAttribute("data-number");
  const payload = formPayload(form, ["labels", "assignees"]);

  message.textContent = "正在保存 Issue...";
  message.className = "form-message";
  submit.disabled = true;

  try {
    const issue = await api(`/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/issues/${number}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    updateIssueInState(issue);
    invalidateIssueLists(owner, repoName);
    await loadBootstrap({ quiet: true });
    navigate(`/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/issues/${issue.number}`);
  } catch (error) {
    message.textContent = error.message;
    message.className = "form-message error";
    submit.disabled = false;
  }
}

async function handleDeleteIssue(button) {
  const owner = button.getAttribute("data-owner");
  const repoName = button.getAttribute("data-repo");
  const number = button.getAttribute("data-number");
  const originalText = button.textContent;

  button.disabled = true;
  button.textContent = "正在删除...";

  try {
    await api(`/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/issues/${number}`, {
      method: "DELETE",
    });
    state.data.issues = state.data.issues.filter((issue) => !(issue.number === Number(number) && issueRepo(issue)?.owner === owner && issueRepo(issue)?.name === repoName));
    invalidateIssueLists(owner, repoName);
    await loadBootstrap({ quiet: true });
    navigate(`/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/issues`);
  } catch (error) {
    button.disabled = false;
    button.textContent = originalText;
  }
}

function handleIssueTemplateSelect(select) {
  const owner = select.getAttribute("data-owner");
  const repoName = select.getAttribute("data-repo");
  const cache = state.repoCache[`${owner}/${repoName}`.toLowerCase()];
  const template = cache?.issueMeta?.templates?.find((item) => item.id === select.value);
  const form = select.closest("form");
  if (!form || !template) return;

  const type = form.querySelector('[name="type"]');
  const body = form.querySelector('[name="body"]');
  if (type) type.value = template.type || "讨论";
  if (body && !body.value.trim()) body.value = template.body || "";
  for (const checkbox of form.querySelectorAll('input[name="labels"], input[name="assignees"]')) {
    const list = checkbox.name === "labels" ? template.labels || [] : template.assignees || [];
    checkbox.checked = list.some((item) => String(item).toLowerCase() === checkbox.value.toLowerCase());
  }
}

async function handleBulkIssues(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const owner = form.getAttribute("data-owner");
  const repoName = form.getAttribute("data-repo");
  const formData = new FormData(form);
  const issueNumbers = formData
    .getAll("issueNumber")
    .map((value) => Number(value))
    .filter((value) => Number.isInteger(value) && value > 0);
  const payload = {
    issueNumbers,
    labels: formData.getAll("labels"),
    assignees: formData.getAll("assignees"),
  };
  if (!issueNumbers.length) {
    message.textContent = "请先勾选要处理的 Issue。";
    message.className = "form-message error";
    return;
  }

  message.textContent = "正在批量更新 Issue...";
  message.className = "form-message";
  submit.disabled = true;

  try {
    const result = await api(`/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/issues/bulk`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    for (const issue of result.issues || []) updateIssueInState(issue);
    invalidateIssueLists(owner, repoName);
    message.textContent = `已更新 ${result.updated || 0} 个 Issue。`;
    message.className = "form-message success";
    await loadBootstrap({ quiet: true });
    render();
  } catch (error) {
    message.textContent = error.message;
    message.className = "form-message error";
    submit.disabled = false;
  }
}

async function handleCreatePull(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const owner = form.getAttribute("data-owner");
  const repoName = form.getAttribute("data-repo");
  const formData = new FormData(form);
  const payload = Object.fromEntries(formData.entries());

  message.textContent = "正在创建合并请求...";
  message.className = "form-message";
  submit.disabled = true;

  try {
    const pullRequest = await api(`/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/pulls`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    invalidatePullLists(owner, repoName);
    await loadBootstrap({ quiet: true });
    const repo = findRepoFromRoute() || { owner, name: repoName };
    delete state.repoCache[`${owner}/${repoName}`.toLowerCase()];
    navigate(`${repoUrl(repo)}/pulls/${pullRequest.number}`);
  } catch (error) {
    message.textContent = error.message;
    message.className = "form-message error";
    submit.disabled = false;
  }
}

async function handleCommentIssue(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const owner = form.getAttribute("data-owner");
  const repoName = form.getAttribute("data-repo");
  const number = form.getAttribute("data-number");
  const formData = new FormData(form);
  const payload = Object.fromEntries(formData.entries());

  message.textContent = "正在提交评论...";
  message.className = "form-message";
  submit.disabled = true;

  try {
    const issue = await api(`/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/issues/${number}/comments`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    updateIssueInState(issue);
    invalidateIssueLists(owner, repoName);
    render();
  } catch (error) {
    message.textContent = error.message;
    message.className = "form-message error";
    submit.disabled = false;
  }
}

function commentEndpoint(button) {
  const kind = button.getAttribute("data-kind");
  const owner = encodeURIComponent(button.getAttribute("data-owner") || "");
  const repoName = encodeURIComponent(button.getAttribute("data-repo") || "");
  const number = encodeURIComponent(button.getAttribute("data-number") || "");
  const commentId = encodeURIComponent(button.getAttribute("data-comment-id") || "");
  if (kind === "issue") return `/api/repos/${owner}/${repoName}/issues/${number}/comments/${commentId}`;
  if (kind === "pull-line") return `/api/repos/${owner}/${repoName}/pulls/${number}/line-comments/${commentId}`;
  return `/api/repos/${owner}/${repoName}/pulls/${number}/comments/${commentId}`;
}

function applyCommentResult(button, result) {
  const kind = button.getAttribute("data-kind");
  const owner = button.getAttribute("data-owner");
  const repoName = button.getAttribute("data-repo");
  if (kind === "issue") {
    updateIssueInState(result);
    invalidateIssueLists(owner, repoName);
  } else {
    updatePullInCache(owner, repoName, result);
    invalidatePullLists(owner, repoName);
  }
}

async function handleEditComment(button) {
  const currentBody = button.getAttribute("data-body") || "";
  const body = window.prompt("编辑评论", currentBody);
  if (body === null) return;
  const nextBody = body.trim();
  if (!nextBody) {
    window.alert("评论内容不能为空。");
    return;
  }
  button.disabled = true;
  try {
    const result = await api(commentEndpoint(button), {
      method: "PATCH",
      body: JSON.stringify({ body: nextBody }),
    });
    applyCommentResult(button, result);
    render();
  } catch (error) {
    window.alert(error.message);
    button.disabled = false;
  }
}

async function handleDeleteComment(button) {
  if (!window.confirm("确定删除这条评论吗？删除后会保留一条占位记录。")) return;
  button.disabled = true;
  try {
    const result = await api(commentEndpoint(button), {
      method: "DELETE",
      body: JSON.stringify({}),
    });
    applyCommentResult(button, result);
    render();
  } catch (error) {
    window.alert(error.message);
    button.disabled = false;
  }
}

async function handleCommentPull(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const owner = form.getAttribute("data-owner");
  const repoName = form.getAttribute("data-repo");
  const number = form.getAttribute("data-number");
  const formData = new FormData(form);
  const payload = Object.fromEntries(formData.entries());

  message.textContent = "正在提交评论...";
  message.className = "form-message";
  submit.disabled = true;

  try {
    const pullRequest = await api(`/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/pulls/${number}/comments`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    updatePullInCache(owner, repoName, pullRequest);
    invalidatePullLists(owner, repoName);
    render();
  } catch (error) {
    message.textContent = error.message;
    message.className = "form-message error";
    submit.disabled = false;
  }
}

async function handleReviewPull(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const owner = form.getAttribute("data-owner");
  const repoName = form.getAttribute("data-repo");
  const number = form.getAttribute("data-number");
  const formData = new FormData(form);
  const payload = Object.fromEntries(formData.entries());

  message.textContent = "正在提交审阅...";
  message.className = "form-message";
  submit.disabled = true;

  try {
    const pullRequest = await api(`/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/pulls/${number}/reviews`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    updatePullInCache(owner, repoName, pullRequest);
    invalidatePullLists(owner, repoName);
    render();
  } catch (error) {
    message.textContent = error.message;
    message.className = "form-message error";
    submit.disabled = false;
  }
}

async function handleLineCommentPull(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const owner = form.getAttribute("data-owner");
  const repoName = form.getAttribute("data-repo");
  const number = form.getAttribute("data-number");
  const formData = new FormData(form);
  const side = String(formData.get("side") || "right");
  const line = Number(formData.get("line") || 0);
  const payload = {
    filePath: String(formData.get("filePath") || ""),
    side,
    oldLine: side === "left" ? line : undefined,
    newLine: side === "right" ? line : undefined,
    body: String(formData.get("body") || ""),
  };

  message.textContent = "正在提交行评论...";
  message.className = "form-message";
  submit.disabled = true;

  try {
    const pullRequest = await api(`/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/pulls/${number}/line-comments`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    updatePullInCache(owner, repoName, pullRequest);
    invalidatePullLists(owner, repoName);
    render();
  } catch (error) {
    message.textContent = error.message;
    message.className = "form-message error";
    submit.disabled = false;
  }
}

async function handleLinkPullIssue(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const owner = form.getAttribute("data-owner");
  const repoName = form.getAttribute("data-repo");
  const number = form.getAttribute("data-number");
  const formData = new FormData(form);
  const payload = {
    issueNumber: String(formData.get("issueNumber") || ""),
  };

  message.textContent = "正在关联 Issue...";
  message.className = "form-message";
  submit.disabled = true;

  try {
    const pullRequest = await api(`/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/pulls/${number}/issues`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    updatePullInCache(owner, repoName, pullRequest);
    invalidatePullLists(owner, repoName);
    render();
  } catch (error) {
    message.textContent = error.message;
    message.className = "form-message error";
    submit.disabled = false;
  }
}

async function handleToggleIssue(button) {
  const owner = button.getAttribute("data-owner");
  const repoName = button.getAttribute("data-repo");
  const number = button.getAttribute("data-number");
  const status = button.getAttribute("data-status");
  const originalText = button.textContent;

  button.disabled = true;
  button.textContent = status === "closed" ? "正在关闭..." : "正在重开...";

  try {
    const issue = await api(`/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/issues/${number}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    updateIssueInState(issue);
    invalidateIssueLists(owner, repoName);
    const repo = findRepoFromRoute();
    if (repo) {
      const repoIssues = state.data.issues.filter((item) => item.repoId === repo.id);
      repo.openIssues = repoIssues.filter((item) => item.status === "open").length;
      repo.closedIssues = repoIssues.filter((item) => item.status === "closed").length;
      repo.issueCount = repoIssues.length;
    }
    render();
  } catch (error) {
    button.disabled = false;
    button.textContent = originalText;
  }
}

async function handleMergePull(button) {
  const owner = button.getAttribute("data-owner");
  const repoName = button.getAttribute("data-repo");
  const number = button.getAttribute("data-number");
  const strategy = button.closest(".pull-merge-panel")?.querySelector("[data-merge-strategy]")?.value || "merge";
  const message = button.closest(".pull-merge-panel")?.querySelector("[data-form-message]");
  const originalText = button.textContent;

  button.disabled = true;
  button.textContent = "正在合并...";
  setFormMessage(message, `正在以${mergeStrategyText(strategy)}完成合并...`);

  try {
    const pullRequest = await api(`/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/pulls/${number}`, {
      method: "PATCH",
      body: JSON.stringify({ action: "merge", strategy }),
    });
    updatePullInCache(owner, repoName, pullRequest);
    invalidatePullLists(owner, repoName);
    state.flash = { route: location.pathname, text: `已按${mergeStrategyText(strategy)}完成合并。` };
    await loadBootstrap({ quiet: true });
    render();
  } catch (error) {
    button.disabled = false;
    button.textContent = originalText;
    setFormMessage(message, error.message, "error");
  }
}

async function handleToggleSubscription(button) {
  const kind = button.getAttribute("data-kind");
  const owner = button.getAttribute("data-owner");
  const repoName = button.getAttribute("data-repo");
  const number = button.getAttribute("data-number");
  const isSubscribed = button.getAttribute("data-subscribed") === "1";
  const endpointKind = kind === "pull" ? "pulls" : "issues";
  const originalText = button.textContent;

  button.disabled = true;
  button.textContent = isSubscribed ? "正在取消..." : "正在订阅...";

  try {
    const result = await api(`/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/${endpointKind}/${number}/subscription`, {
      method: isSubscribed ? "DELETE" : "PUT",
      body: "{}",
    });
    if (kind === "pull" && result.pullRequest) {
      updatePullInCache(owner, repoName, result.pullRequest);
      invalidatePullLists(owner, repoName);
    } else if (result.issue) {
      updateIssueInState(result.issue);
      invalidateIssueLists(owner, repoName);
    }
    resetSubscriptionPreferences();
    render();
  } catch (error) {
    button.disabled = false;
    button.textContent = originalText;
  }
}

function applySubscriptionState(type, subjectId, subscribed) {
  if (type === "issue") {
    const issue = state.data.issues.find((item) => item.id === subjectId);
    if (issue) {
      issue.subscription = {
        ...(issue.subscription || {}),
        subscribed,
        reason: subscribed ? issue.subscription?.reason || "manual" : "muted",
        subscriberCount: Math.max(0, Number(issue.subscription?.subscriberCount || 0) + (subscribed ? 1 : -1)),
      };
    }
    return;
  }

  const updatePull = (pullRequest) => {
    if (!pullRequest || pullRequest.id !== subjectId) return;
    pullRequest.subscription = {
      ...(pullRequest.subscription || {}),
      subscribed,
      reason: subscribed ? pullRequest.subscription?.reason || "manual" : "muted",
      subscriberCount: Math.max(0, Number(pullRequest.subscription?.subscriberCount || 0) + (subscribed ? 1 : -1)),
    };
  };

  (state.data.pullRequests || []).forEach(updatePull);
  for (const cache of Object.values(state.repoCache)) {
    Object.values(cache.pullDetails || {}).forEach(updatePull);
    (cache.pulls || []).forEach(updatePull);
    for (const listState of Object.values(cache.pullLists || {})) {
      (listState.data?.pullRequests || []).forEach(updatePull);
    }
  }
}

function parseSubscriptionValue(value) {
  const index = String(value || "").indexOf(":");
  if (index < 1) return null;
  const type = value.slice(0, index);
  const subjectId = value.slice(index + 1);
  if (!["issue", "pull"].includes(type) || !subjectId) return null;
  return { type, subjectId };
}

async function unsubscribeUserSubscriptions(items, trigger, message = null) {
  if (!items.length) {
    if (message) {
      message.textContent = "请选择要取消的订阅。";
      message.className = "form-message error";
    }
    return;
  }

  const originalText = trigger?.textContent || "";
  if (trigger) {
    trigger.disabled = true;
    trigger.textContent = "正在取消...";
  }
  if (message) {
    message.textContent = "正在取消订阅...";
    message.className = "form-message";
  }

  try {
    const result = await api(subscriptionPreferenceApiPath(subscriptionPreferenceFilters()), {
      method: "DELETE",
      body: JSON.stringify({ items }),
    });
    state.subscriptionPrefs.data = result;
    state.subscriptionPrefs.error = "";
    for (const item of items) applySubscriptionState(item.type, item.subjectId, false);
    render();
  } catch (error) {
    if (message) {
      message.textContent = error.message;
      message.className = "form-message error";
    }
    if (trigger) {
      trigger.disabled = false;
      trigger.textContent = originalText;
    }
  }
}

async function handleUnsubscribeUserSubscription(button) {
  const item = {
    type: button.getAttribute("data-kind"),
    subjectId: button.getAttribute("data-subject-id"),
  };
  await unsubscribeUserSubscriptions([item], button);
}

async function handleUnsubscribeSelectedSubscriptions(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const items = [...form.querySelectorAll('input[name="subscription"]:checked')]
    .map((input) => parseSubscriptionValue(input.value))
    .filter(Boolean);
  await unsubscribeUserSubscriptions(items, submit, message);
}

async function handleUpdateNotificationPreferences(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const preferences = {};
  for (const input of form.querySelectorAll('input[name="preference"]')) {
    preferences[input.value] = input.checked;
  }
  const participatingOnly = Boolean(form.querySelector('input[name="participatingOnly"]')?.checked);
  const originalText = submit?.textContent || "";

  if (submit) {
    submit.disabled = true;
    submit.textContent = "正在保存...";
  }
  if (message) {
    message.textContent = "正在保存通知类型...";
    message.className = "form-message";
  }

  try {
    const result = await api("/api/user/notification-preferences", {
      method: "PATCH",
      body: JSON.stringify({ preferences, participatingOnly }),
    });
    state.notificationTypePrefs.data = result;
    if (message) {
      message.textContent = "通知类型已保存。";
      message.className = "form-message success";
    }
  } catch (error) {
    if (message) {
      message.textContent = error.message;
      message.className = "form-message error";
    }
  } finally {
    if (submit) {
      submit.disabled = false;
      submit.textContent = originalText;
    }
  }
}

function applyRepositoryMuteState(repoId, muted) {
  const apply = (repo) => (repo && repo.id === repoId ? { ...repo, notificationMuted: muted } : repo);
  state.data.repositories = state.data.repositories.map(apply);
  for (const cache of Object.values(state.repoCache)) {
    if (cache.repo) cache.repo = apply(cache.repo);
  }
  invalidateRepositoryDirectory();
}

function applyRepositoryState(updatedRepo) {
  const apply = (repo) => (repo && repo.id === updatedRepo.id ? { ...repo, ...updatedRepo } : repo);
  state.data.repositories = state.data.repositories.map(apply);
  for (const cache of Object.values(state.repoCache)) {
    if (cache.repo) cache.repo = apply(cache.repo);
  }
  invalidateRepositoryDirectory();
}

async function handleToggleRepoStar(button) {
  const owner = button.getAttribute("data-owner");
  const repoName = button.getAttribute("data-repo");
  const starred = button.getAttribute("data-starred") === "1";
  button.disabled = true;
  try {
    const updatedRepo = await api(`/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/star`, {
      method: starred ? "DELETE" : "POST",
    });
    applyRepositoryState(updatedRepo);
    render();
  } catch (error) {
    state.flash = { route: location.pathname, text: error.message };
    button.disabled = false;
    render();
  }
}

async function handleToggleRepoWatch(button) {
  const owner = button.getAttribute("data-owner");
  const repoName = button.getAttribute("data-repo");
  const watched = button.getAttribute("data-watched") === "1";
  button.disabled = true;
  try {
    const updatedRepo = await api(`/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/watch`, {
      method: watched ? "DELETE" : "POST",
    });
    applyRepositoryState(updatedRepo);
    render();
  } catch (error) {
    state.flash = { route: location.pathname, text: error.message };
    button.disabled = false;
    render();
  }
}

async function handleToggleRepositoryMute(button) {
  const repoId = button.getAttribute("data-repo-id") || "";
  const muted = button.getAttribute("data-muted") === "true";
  const originalText = button.textContent;
  button.disabled = true;
  button.textContent = muted ? "正在取消..." : "正在静默...";

  try {
    await api("/api/user/repository-notification-mutes", {
      method: muted ? "DELETE" : "POST",
      body: JSON.stringify({ repoId }),
    });
    applyRepositoryMuteState(repoId, !muted);
    resetNotificationTypePreferences();
    state.flash = { route: location.pathname, text: muted ? "已取消静默仓库。" : "已静默这个仓库。" };
    render();
  } catch (error) {
    button.disabled = false;
    button.textContent = originalText;
    state.flash = { route: location.pathname, text: error.message };
    render();
  }
}

async function handleMuteRepositoryNotifications(form) {
  const message = form.querySelector("[data-form-message]");
  const submit = form.querySelector("button[type='submit']");
  const formData = new FormData(form);
  const repoId = String(formData.get("repoId") || "").trim();
  const originalText = submit?.textContent || "";
  if (!repoId) {
    if (message) {
      message.textContent = "请选择要静默的仓库。";
      message.className = "form-message error";
    }
    return;
  }

  if (submit) {
    submit.disabled = true;
    submit.textContent = "正在静默...";
  }
  if (message) {
    message.textContent = "正在更新静默仓库...";
    message.className = "form-message";
  }

  try {
    const result = await api("/api/user/repository-notification-mutes", {
      method: "POST",
      body: JSON.stringify({ repoId }),
    });
    applyRepositoryMuteState(repoId, true);
    state.notificationTypePrefs.data = result;
    render();
  } catch (error) {
    if (message) {
      message.textContent = error.message;
      message.className = "form-message error";
    }
    if (submit) {
      submit.disabled = false;
      submit.textContent = originalText;
    }
  }
}

async function handleUnmuteRepositoryNotifications(button) {
  const repoId = button.getAttribute("data-repo-id");
  const originalText = button.textContent;
  button.disabled = true;
  button.textContent = "正在取消...";

  try {
    const result = await api("/api/user/repository-notification-mutes", {
      method: "DELETE",
      body: JSON.stringify({ repoId }),
    });
    applyRepositoryMuteState(repoId, false);
    state.notificationTypePrefs.data = result;
    render();
  } catch (error) {
    button.disabled = false;
    button.textContent = originalText;
  }
}

function updateIssueInState(issue) {
  const index = state.data.issues.findIndex((item) => item.id === issue.id);
  if (index >= 0) {
    state.data.issues[index] = issue;
  } else {
    state.data.issues.unshift(issue);
  }
}

function updatePullInCache(owner, repoName, pullRequest) {
  const key = `${owner}/${repoName}`.toLowerCase();
  const cache = state.repoCache[key];
  const globalIndex = state.data.pullRequests.findIndex((item) => item.id === pullRequest.id);
  if (globalIndex >= 0) {
    state.data.pullRequests[globalIndex] = pullRequest;
  } else {
    state.data.pullRequests.unshift(pullRequest);
  }
  if (cache) {
    cache.pullDetails[pullRequest.number] = pullRequest;
  }
  if (cache?.pulls) {
    const index = cache.pulls.findIndex((item) => item.id === pullRequest.id);
    if (index >= 0) {
      cache.pulls[index] = pullRequest;
    } else {
      cache.pulls.unshift(pullRequest);
    }
  }
}

async function handleCopy(button) {
  const text = button.getAttribute("data-copy") || "";
  try {
    await navigator.clipboard.writeText(text);
    button.classList.add("copied");
    button.setAttribute("aria-label", "已复制");
    setTimeout(() => {
      button.classList.remove("copied");
      button.setAttribute("aria-label", "复制 clone 命令");
    }, 1200);
  } catch (error) {
    const input = button.parentElement?.querySelector("input");
    if (input) {
      input.select();
      document.execCommand("copy");
    }
  }
}

bindEvents();
loadBootstrap();
