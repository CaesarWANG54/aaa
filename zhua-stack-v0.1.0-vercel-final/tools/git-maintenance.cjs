const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const { openDatabase, DEFAULT_DB_PATH } = require("../db");

const root = path.resolve(__dirname, "..");
const dataDir = process.env.ZHUA_DATA_DIR ? path.resolve(process.env.ZHUA_DATA_DIR) : path.dirname(DEFAULT_DB_PATH);
const gitRoot = process.env.ZHUA_GIT_DIR ? path.resolve(process.env.ZHUA_GIT_DIR) : path.join(dataDir, "git");
const dbPath = process.env.ZHUA_DB_PATH || DEFAULT_DB_PATH;

function usage() {
  console.log(`Usage:
  node tools/git-maintenance.cjs list
  node tools/git-maintenance.cjs repair [--dry-run] [--force]`);
}

function safeSegment(value) {
  const text = String(value || "").trim();
  if (!/^[A-Za-z0-9._-]+$/.test(text)) {
    throw new Error(`Unsafe Git path segment: ${text || "(empty)"}`);
  }
  return text;
}

function repoGitPath(repo) {
  return path.join(gitRoot, safeSegment(repo.owner), `${safeSegment(repo.name)}.git`);
}

function ensureWithinGitRoot(filePath) {
  const resolvedRoot = path.resolve(gitRoot);
  const resolvedPath = path.resolve(filePath);
  const relative = path.relative(resolvedRoot, resolvedPath);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error(`Refusing to write outside Git root: ${resolvedPath}`);
  }
  return resolvedPath;
}

function posixPath(filePath) {
  return path.resolve(filePath).replace(/\\/g, "/");
}

function shellQuote(value) {
  return `'${String(value).replaceAll("'", "'\"'\"'")}'`;
}

function runGit(args, options = {}) {
  const result = spawnSync("git", args, {
    cwd: options.cwd || root,
    encoding: "utf8",
    windowsHide: true,
  });
  if (result.status !== 0) {
    const message = (result.stderr || result.stdout || "").trim();
    throw new Error(message || `git ${args.join(" ")} failed`);
  }
  return String(result.stdout || "").trim();
}

function writeHook(repo, barePath, hookName, scriptName) {
  const hookPath = path.join(barePath, "hooks", hookName);
  const scriptPath = path.join(root, "tools", scriptName);
  const hook = `#!/bin/sh
ZHUA_ROOT=${shellQuote(posixPath(root))} \\
ZHUA_REPO_ID=${shellQuote(repo.id)} \\
ZHUA_REPO_GIT_DIR=${shellQuote(posixPath(barePath))} \\
ZHUA_DB_PATH=${shellQuote(posixPath(dbPath))} \\
${shellQuote(posixPath(process.execPath))} ${shellQuote(posixPath(scriptPath))}
`;
  fs.writeFileSync(hookPath, hook, "utf8");
  try {
    fs.chmodSync(hookPath, 0o755);
  } catch (error) {
    // Git for Windows can still run hooks when chmod is not supported.
  }
}

function configureBareRepo(repo, barePath) {
  const branch = repo.defaultBranch || "main";
  runGit(["--git-dir", barePath, "symbolic-ref", "HEAD", `refs/heads/${branch}`]);
  runGit(["--git-dir", barePath, "config", "http.receivepack", "true"]);
  writeHook(repo, barePath, "pre-receive", "git-pre-receive.cjs");
  writeHook(repo, barePath, "post-receive", "git-post-receive.cjs");
}

function repoStatus(repo) {
  const barePath = ensureWithinGitRoot(repoGitPath(repo));
  const hasHead = fs.existsSync(path.join(barePath, "HEAD"));
  let isBare = false;
  let defaultBranchExists = false;
  if (hasHead) {
    try {
      isBare = runGit(["--git-dir", barePath, "rev-parse", "--is-bare-repository"]) === "true";
    } catch (error) {
      isBare = false;
    }
    try {
      runGit(["--git-dir", barePath, "rev-parse", "--verify", `refs/heads/${repo.defaultBranch || "main"}`]);
      defaultBranchExists = true;
    } catch (error) {
      defaultBranchExists = false;
    }
  }
  return {
    repoId: repo.id,
    repository: `${repo.owner}/${repo.name}`,
    path: barePath,
    hasHead,
    isBare,
    defaultBranch: repo.defaultBranch || "main",
    defaultBranchExists,
  };
}

function isEmptyDirectory(dir) {
  return !fs.existsSync(dir) || (fs.statSync(dir).isDirectory() && fs.readdirSync(dir).length === 0);
}

function repairBareRepo(repo, options = {}) {
  const status = repoStatus(repo);
  const result = {
    ...status,
    action: "none",
    configured: false,
    skipped: false,
    reason: "",
  };

  if (!status.hasHead) {
    if (!options.force && !isEmptyDirectory(status.path)) {
      return {
        ...result,
        action: "skipped",
        skipped: true,
        reason: "target exists but is not an empty directory; rerun with --force after inspecting it",
      };
    }
    result.action = "created";
    if (!options.dryRun) {
      fs.mkdirSync(path.dirname(status.path), { recursive: true });
      runGit(["init", "--bare", status.path]);
    }
  }

  if (options.dryRun) {
    return { ...result, configured: !options.dryRun && !result.skipped };
  }

  configureBareRepo(repo, status.path);
  const repairedStatus = repoStatus(repo);
  return {
    ...result,
    ...repairedStatus,
    configured: true,
  };
}

function parseArgs(argv) {
  return {
    dryRun: argv.includes("--dry-run"),
    force: argv.includes("--force"),
  };
}

function main() {
  const [, , command, ...rest] = process.argv;
  if (!command || command === "--help" || command === "-h") {
    usage();
    process.exit(command ? 1 : 0);
  }

  const options = parseArgs(rest);
  const db = openDatabase(dbPath);
  try {
    const repos = db.listRepositories();
    if (command === "list") {
      const repositories = repos.map(repoStatus);
      console.log(JSON.stringify({ ok: true, gitRoot, database: dbPath, repositories }, null, 2));
      return;
    }
    if (command === "repair") {
      const repaired = repos.map((repo) => repairBareRepo(repo, options));
      const failures = repaired.filter((item) => item.skipped || (!options.dryRun && (!item.hasHead || !item.isBare)));
      const planned = options.dryRun ? repaired.filter((item) => item.action !== "none") : [];
      console.log(
        JSON.stringify(
          {
            ok: failures.length === 0,
            gitRoot,
            database: dbPath,
            dryRun: options.dryRun,
            force: options.force,
            planned,
            repositories: repaired,
            failures,
          },
          null,
          2
        )
      );
      if (failures.length) process.exit(1);
      return;
    }
    usage();
    process.exit(1);
  } finally {
    db.close();
  }
}

try {
  main();
} catch (error) {
  console.error(error.stack || error.message);
  process.exit(1);
}
