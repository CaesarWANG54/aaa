const crypto = require("crypto");
const { openDatabase, DEFAULT_DB_PATH } = require("../db");

const permissionSet = new Set(["file.read", "file.write", "network", "shell", "browser", "clipboard", "secrets"]);
const compatibilitySet = new Set(["openclaw", "codex", "mcp", "node", "python", "browser", "windows", "macos", "linux"]);
const dangerPatterns = [
  { pattern: /\brm\s+-rf\b/i, finding: "包含 rm -rf 删除命令", score: 42 },
  { pattern: /\bdel\s+\/s\s+\/q\b/i, finding: "包含 Windows 递归删除命令", score: 38 },
  { pattern: /\b(curl|wget)\b[\s\S]{0,80}\|\s*(sh|bash|powershell|pwsh)/i, finding: "包含下载后直接执行脚本的模式", score: 45 },
  { pattern: /\b(eval|Function)\s*\(/i, finding: "包含动态执行代码模式", score: 30 },
  { pattern: /\b(process\.env|env:|\.env)\b[\s\S]{0,120}\b(fetch|curl|upload|post)\b/i, finding: "可能读取并上传环境变量", score: 45 },
];

function slugName(value, fallback) {
  const normalized = String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return normalized.length >= 3 ? normalized : fallback;
}

function parseCompatibility(value) {
  const source = String(value || "").toLowerCase();
  const matches = [...compatibilitySet].filter((item) => source.includes(item));
  if (source.includes("node.js")) matches.push("node");
  return [...new Set(matches)].slice(0, 6);
}

function manifestForAsset(asset) {
  return {
    name: slugName(asset.slug, `${asset.type || "skill"}-${asset.id}`),
    displayName: String(asset.title || asset.slug || "未命名资产").slice(0, 80),
    version: "0.1.0",
    type: asset.type === "agent" ? "agent" : "skill",
    summary: String(asset.summary || asset.title || "爪栈 Skill / Agent 资产").slice(0, 240),
    entry: "README.md",
    permissions: [],
    compatibility: parseCompatibility(asset.compatibility).length ? parseCompatibility(asset.compatibility) : ["codex"],
    license: "MIT",
  };
}

function normalizeManifest(asset) {
  let manifest = {};
  try {
    manifest = JSON.parse(asset.manifest_json || "{}") || {};
  } catch (error) {
    manifest = {};
  }
  const fallback = manifestForAsset(asset);
  const permissions = Array.isArray(manifest.permissions) ? manifest.permissions.filter((item) => permissionSet.has(String(item))) : fallback.permissions;
  const compatibility = Array.isArray(manifest.compatibility)
    ? manifest.compatibility.filter((item) => compatibilitySet.has(String(item)))
    : fallback.compatibility;
  return {
    ...fallback,
    ...manifest,
    name: slugName(manifest.name || fallback.name, fallback.name),
    type: asset.type === "agent" ? "agent" : "skill",
    permissions,
    compatibility: compatibility.length ? compatibility : fallback.compatibility,
    entry: String(manifest.entry || fallback.entry).replace(/^\/+/, "") || fallback.entry,
  };
}

function checksum(manifest, body) {
  return crypto.createHash("sha256").update(`${JSON.stringify(manifest)}\n${body || ""}`).digest("hex");
}

function scan(asset, manifest) {
  const findings = [];
  let score = 0;
  const source = [asset.title, asset.summary, asset.body, asset.install_text, asset.run_example, JSON.stringify(manifest)].join("\n");
  for (const rule of dangerPatterns) {
    if (rule.pattern.test(source)) {
      findings.push(rule.finding);
      score += rule.score;
    }
  }
  for (const permission of manifest.permissions || []) {
    if (permission === "shell") {
      findings.push("声明 shell 执行权限");
      score += 18;
    } else if (permission === "secrets") {
      findings.push("声明密钥读取权限");
      score += 25;
    } else if (permission === "file.write") {
      findings.push("声明文件写入权限");
      score += 10;
    } else if (permission === "network") {
      findings.push("声明网络访问权限");
      score += 8;
    }
  }
  score = Math.min(100, score);
  const status = score >= 70 ? "blocked" : score >= 25 ? "review" : "passed";
  return {
    status,
    score,
    report: {
      source: "backfill",
      scannedAt: new Date().toISOString(),
      findings,
      summary: findings.length ? "回填扫描发现需要关注的风险项。" : "回填扫描未发现明显高风险模式。",
    },
  };
}

function needsBackfill(asset) {
  const manifestBlank = !asset.manifest_json || asset.manifest_json === "{}";
  return manifestBlank || !asset.package_sha256 || !asset.security_status || asset.security_status === "pending";
}

const db = openDatabase(process.env.ZHUA_DB_PATH || DEFAULT_DB_PATH);
try {
  const assets = db.db.prepare("SELECT * FROM marketplace_assets ORDER BY created_at").all();
  let updated = 0;
  db.transaction(() => {
    const statement = db.db.prepare(
      `UPDATE marketplace_assets
       SET manifest_json = ?, package_sha256 = ?, security_status = ?, security_score = ?, security_report_json = ?
       WHERE id = ?`
    );
    for (const asset of assets) {
      if (!needsBackfill(asset)) continue;
      const manifest = normalizeManifest(asset);
      const result = scan(asset, manifest);
      statement.run(
        JSON.stringify(manifest),
        checksum(manifest, asset.body || ""),
        result.status,
        result.score,
        JSON.stringify(result.report),
        asset.id
      );
      updated += 1;
    }
  });
  console.log(JSON.stringify({ ok: true, scanned: assets.length, updated }, null, 2));
} finally {
  db.close();
}
