const fs = require("fs");
const path = require("path");
const { DEFAULT_DB_PATH } = require("../db");

const root = path.resolve(__dirname, "..");
const dataDir = process.env.ZHUA_DATA_DIR ? path.resolve(process.env.ZHUA_DATA_DIR) : path.dirname(DEFAULT_DB_PATH);
const defaultLogDir = process.env.ZHUA_LOG_DIR ? path.resolve(process.env.ZHUA_LOG_DIR) : path.join(dataDir, "logs");

function usage() {
  console.log(`Usage:
  node tools/log-maintenance.cjs status [--dir logs] [--file app.log]
  node tools/log-maintenance.cjs rotate [--max-mb 20] [--keep 10] [--force] [--dir logs] [--file app.log]
  node tools/log-maintenance.cjs prune [--keep 10] [--dir logs] [--file app.log]`);
}

function positiveNumber(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : fallback;
}

function positiveInt(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.floor(number) : fallback;
}

function parseArgs(argv) {
  const positionals = [];
  const options = { files: [] };
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];
    if (value === "--max-mb") {
      options.maxMb = positiveNumber(argv[index + 1], null);
      index += 1;
    } else if (value === "--keep") {
      options.keep = positiveInt(argv[index + 1], null);
      index += 1;
    } else if (value === "--dir") {
      options.dir = path.resolve(argv[index + 1] || "");
      index += 1;
    } else if (value === "--file") {
      options.files.push(path.resolve(argv[index + 1] || ""));
      index += 1;
    } else if (value === "--force") {
      options.force = true;
    } else {
      positionals.push(value);
    }
  }
  return { positionals, options };
}

function timestamp() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

function unique(values) {
  return [...new Set(values.filter(Boolean).map((value) => path.resolve(value)))];
}

function configuredLogFiles() {
  return unique([
    process.env.ZHUA_LOG_FILE,
    process.env.ZHUA_ERROR_LOG_FILE,
    path.join(defaultLogDir, "app.log"),
    path.join(defaultLogDir, "error.log"),
    path.join(root, "server.out.log"),
    path.join(root, "server.err.log"),
  ]);
}

function filesInDir(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".log"))
    .map((entry) => path.join(dir, entry.name));
}

function targetFiles(options = {}) {
  if (options.files?.length) return unique(options.files);
  const dir = options.dir || defaultLogDir;
  return unique([...configuredLogFiles(), ...filesInDir(dir)]).filter((filePath) => fs.existsSync(filePath));
}

function statFile(filePath) {
  const stat = fs.statSync(filePath);
  return {
    file: filePath,
    bytes: stat.size,
    modifiedAt: stat.mtime.toISOString(),
  };
}

function rotatedFilesFor(filePath) {
  const dir = path.dirname(filePath);
  const prefix = `${path.basename(filePath)}.`;
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.startsWith(prefix))
    .map((entry) => {
      const fullPath = path.join(dir, entry.name);
      const stat = fs.statSync(fullPath);
      return { file: fullPath, bytes: stat.size, modifiedAt: stat.mtime.toISOString() };
    })
    .sort((left, right) => right.modifiedAt.localeCompare(left.modifiedAt));
}

function status(options = {}) {
  const files = targetFiles(options).map((filePath) => ({
    ...statFile(filePath),
    rotated: rotatedFilesFor(filePath).length,
  }));
  console.log(JSON.stringify({ ok: true, action: "status", logDir: options.dir || defaultLogDir, files }, null, 2));
}

function prune(options = {}) {
  const keep = positiveInt(options.keep, positiveInt(process.env.ZHUA_LOG_KEEP, 10));
  const removed = [];
  for (const filePath of targetFiles(options)) {
    for (const rotated of rotatedFilesFor(filePath).slice(keep)) {
      fs.unlinkSync(rotated.file);
      removed.push(rotated);
    }
  }
  const result = { ok: true, action: "prune", keep, removed };
  if (!options.quiet) console.log(JSON.stringify(result, null, 2));
  return result;
}

function rotate(options = {}) {
  const maxMb = positiveNumber(options.maxMb, positiveNumber(process.env.ZHUA_LOG_ROTATE_MB, 20));
  const maxBytes = Math.floor(maxMb * 1024 * 1024);
  const rotated = [];
  const skipped = [];
  const errors = [];
  for (const filePath of targetFiles(options)) {
    const stat = statFile(filePath);
    if (!options.force && stat.bytes < maxBytes) {
      skipped.push({ ...stat, reason: "below_threshold", maxBytes });
      continue;
    }
    const target = `${filePath}.${timestamp()}`;
    try {
      fs.renameSync(filePath, target);
      fs.closeSync(fs.openSync(filePath, "a"));
      rotated.push({ source: filePath, target, bytes: stat.bytes });
    } catch (error) {
      errors.push({ file: filePath, error: error.message });
    }
  }
  const pruned = prune({ ...options, quiet: true });
  const ok = errors.length === 0;
  console.log(JSON.stringify({ ok, action: "rotate", maxMb, rotated, skipped, errors, pruned }, null, 2));
  if (!ok) process.exitCode = 1;
}

const { positionals, options } = parseArgs(process.argv.slice(2));
const command = positionals[0] || "status";

try {
  if (command === "status") {
    status(options);
  } else if (command === "rotate") {
    rotate(options);
  } else if (command === "prune") {
    prune(options);
  } else {
    usage();
    process.exitCode = 1;
  }
} catch (error) {
  console.error(error.stack || error.message);
  process.exitCode = 1;
}
