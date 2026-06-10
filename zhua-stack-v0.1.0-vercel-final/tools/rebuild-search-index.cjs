const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const { openDatabase, DEFAULT_DB_PATH } = require("../db");

const root = path.resolve(__dirname, "..");
const dataDir = process.env.ZHUA_DATA_DIR ? path.resolve(process.env.ZHUA_DATA_DIR) : path.dirname(DEFAULT_DB_PATH);
const gitRoot = process.env.ZHUA_GIT_DIR ? path.resolve(process.env.ZHUA_GIT_DIR) : path.join(dataDir, "git");
const SEARCH_CODE_FILE_LIMIT = envPositiveInt("ZHUA_SEARCH_CODE_FILE_LIMIT", 160);
const SEARCH_CODE_BYTES_LIMIT = envPositiveInt("ZHUA_SEARCH_CODE_BYTES_LIMIT", 180_000);
const SEARCH_CODE_BRANCH_LIMIT = envPositiveInt("ZHUA_SEARCH_CODE_BRANCH_LIMIT", 8);
const SEARCH_CODE_BODY_LIMIT = envPositiveInt("ZHUA_SEARCH_CODE_BODY_LIMIT", SEARCH_CODE_BYTES_LIMIT);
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
  ".md",
  ".mjs",
  ".py",
  ".rs",
  ".sh",
  ".sql",
  ".ts",
  ".tsx",
  ".txt",
  ".vue",
  ".xml",
  ".yaml",
  ".yml",
]);
const SEARCH_BINARY_EXTENSIONS = new Set([
  ".7z",
  ".avi",
  ".bin",
  ".bmp",
  ".class",
  ".dll",
  ".exe",
  ".gif",
  ".ico",
  ".jpg",
  ".jpeg",
  ".mov",
  ".mp3",
  ".mp4",
  ".pdf",
  ".png",
  ".so",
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

function envPositiveInt(name, fallback) {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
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

function normalizeGitPath(value) {
  return String(value || "")
    .replace(/\\/g, "/")
    .split("/")
    .filter((part) => part && part !== "." && part !== "..")
    .join("/");
}

function repoGitPath(repo) {
  return path.join(gitRoot, repo.owner, `${repo.name}.git`);
}

function repoPublicPath(repo) {
  return `/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.name)}`;
}

function codePublicPath(repo, branch, filePath) {
  const params = new URLSearchParams({ branch, path: filePath, type: "blob" });
  return `${repoPublicPath(repo)}?${params.toString()}`;
}

function textParts(...parts) {
  return parts
    .flat()
    .filter((part) => part !== null && part !== undefined && String(part).trim())
    .map((part) => String(part).trim())
    .join("\n");
}

function repoBranches(repo) {
  const barePath = repoGitPath(repo);
  let branches = [];
  try {
    branches = runGit(["--git-dir", barePath, "for-each-ref", "--format=%(refname:short)", "refs/heads"])
      .split(/\r?\n/)
      .map((branch) => branch.trim())
      .filter(Boolean);
  } catch (error) {
    branches = [];
  }
  const current = repo.defaultBranch || "main";
  return branches.includes(current) ? [current, ...branches.filter((branch) => branch !== current)] : [current, ...branches];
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

function buildSearchDocuments(db, repo) {
  return [
    searchRepositoryDocument(repo),
    ...listSearchCodeDocuments(repo),
    ...db.listIssues({ repoId: repo.id }).map((issue) => searchIssueDocument(repo, issue)),
    ...db.listPullRequests({ repoId: repo.id }).map((pullRequest) => searchPullDocument(repo, pullRequest)),
  ];
}

function selectedRepositories(db) {
  const repoArgIndex = process.argv.indexOf("--repo");
  if (repoArgIndex === -1) return db.listRepositories();
  const value = process.argv[repoArgIndex + 1] || "";
  const [owner, name] = value.split("/");
  const repo = owner && name ? db.getRepository(owner, name) : null;
  if (!repo) {
    throw new Error(`Repository not found: ${value || "(empty)"}`);
  }
  return [repo];
}

function main() {
  const db = openDatabase(process.env.ZHUA_DB_PATH || DEFAULT_DB_PATH);
  const startedAt = Date.now();
  try {
    const isFullRebuild = process.argv.indexOf("--repo") === -1;
    const repositories = selectedRepositories(db);
    if (isFullRebuild) {
      db.transaction(() => {
        db.db.prepare("DELETE FROM search_terms").run();
        db.db.prepare("DELETE FROM search_index").run();
        db.db.prepare("DELETE FROM search_index_meta").run();
      });
    }
    const results = [];
    for (const repo of repositories) {
      const documents = buildSearchDocuments(db, repo);
      const count = db.replaceSearchDocuments(repo.id, repo.updatedAt || "", documents);
      results.push({ repository: `${repo.owner}/${repo.name}`, documents: count });
    }
    const totalDocuments = results.reduce((sum, item) => sum + item.documents, 0);
    console.log(
      JSON.stringify(
        {
          ok: true,
          repositories: results.length,
          documents: totalDocuments,
          elapsedMs: Date.now() - startedAt,
          results,
        },
        null,
        2
      )
    );
  } finally {
    db.close();
  }
}

main();
