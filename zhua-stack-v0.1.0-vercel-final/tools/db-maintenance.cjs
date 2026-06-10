const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const { DEFAULT_DB_PATH, openDatabase } = require("../db");

const root = path.resolve(__dirname, "..");
const dataDir = process.env.ZHUA_DATA_DIR ? path.resolve(process.env.ZHUA_DATA_DIR) : path.dirname(DEFAULT_DB_PATH);
const backupDir = path.join(dataDir, "backups");
const exportDir = path.join(dataDir, "exports");

function usage() {
  console.log(`Usage:
  node tools/db-maintenance.cjs backup [output.db] [--keep N]
  node tools/db-maintenance.cjs export [output.json]
  node tools/db-maintenance.cjs restore <backup.db>
  node tools/db-maintenance.cjs prune [--keep N]
  node tools/db-maintenance.cjs list`);
}

function timestamp() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function positiveInt(value, fallback = null) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 1) return fallback;
  return Math.floor(number);
}

function parseArgs(argv) {
  const positionals = [];
  const options = {};
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];
    if (value === "--keep") {
      options.keep = positiveInt(argv[index + 1]);
      index += 1;
    } else {
      positionals.push(value);
    }
  }
  return { positionals, options };
}

function mustHaveDatabase() {
  if (!fs.existsSync(DEFAULT_DB_PATH)) {
    throw new Error(`SQLite database not found: ${DEFAULT_DB_PATH}`);
  }
}

function quoteIdentifier(identifier) {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(identifier)) {
    throw new Error(`Unsafe SQLite identifier: ${identifier}`);
  }
  return `"${identifier}"`;
}

function listBackupFiles({ prefix = "" } = {}) {
  ensureDir(backupDir);
  return fs
    .readdirSync(backupDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".db") && (!prefix || entry.name.startsWith(prefix)))
    .map((entry) => {
      const filePath = path.join(backupDir, entry.name);
      const stat = fs.statSync(filePath);
      return { file: filePath, bytes: stat.size, modifiedAt: stat.mtime.toISOString() };
    })
    .sort((left, right) => right.modifiedAt.localeCompare(left.modifiedAt));
}

function pruneBackups(options = {}) {
  const keep = positiveInt(options.keep, positiveInt(process.env.ZHUA_BACKUP_KEEP, 20));
  const files = listBackupFiles({ prefix: "app-" });
  const removed = [];
  for (const file of files.slice(keep)) {
    fs.unlinkSync(file.file);
    removed.push(file);
  }
  const result = { ok: true, action: "prune", keep, scanned: files.length, removed };
  if (!options.quiet) console.log(JSON.stringify(result, null, 2));
  return result;
}

function backupDatabase(outputPath = null, options = {}) {
  mustHaveDatabase();
  ensureDir(backupDir);
  const target = outputPath ? path.resolve(outputPath) : path.join(backupDir, `app-${timestamp()}.db`);
  ensureDir(path.dirname(target));
  fs.copyFileSync(DEFAULT_DB_PATH, target);
  const keep = positiveInt(options.keep, positiveInt(process.env.ZHUA_BACKUP_KEEP));
  const pruned = keep ? pruneBackups({ keep, quiet: true }) : null;
  console.log(JSON.stringify({ ok: true, action: "backup", source: DEFAULT_DB_PATH, target, pruned }, null, 2));
}

function exportDatabase(outputPath = null) {
  mustHaveDatabase();
  ensureDir(exportDir);
  const target = outputPath ? path.resolve(outputPath) : path.join(exportDir, `app-${timestamp()}.json`);
  ensureDir(path.dirname(target));

  const db = openDatabase(DEFAULT_DB_PATH);
  try {
    const tables = db.db
      .prepare("SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
      .all()
      .map((row) => row.name);
    const rowsByTable = {};
    for (const table of tables) {
      rowsByTable[table] = db.db.prepare(`SELECT * FROM ${quoteIdentifier(table)}`).all();
    }
    const payload = {
      exportedAt: new Date().toISOString(),
      database: DEFAULT_DB_PATH,
      schemaVersion: db.getSchemaVersion(),
      tables: rowsByTable,
    };
    fs.writeFileSync(target, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
    console.log(JSON.stringify({ ok: true, action: "export", target, tables: tables.length }, null, 2));
  } finally {
    db.close();
  }
}

function validateSqliteFile(filePath) {
  const probe = new DatabaseSync(filePath);
  try {
    const quickCheck = probe.prepare("PRAGMA quick_check").get();
    const result = Object.values(quickCheck || {})[0];
    if (result !== "ok") {
      throw new Error(`SQLite quick_check failed: ${result}`);
    }
    const hasSchemaMeta = probe
      .prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'schema_meta'")
      .get();
    if (!hasSchemaMeta) {
      throw new Error("Backup file does not contain schema_meta.");
    }
  } finally {
    probe.close();
  }
}

function restoreDatabase(sourcePath) {
  if (!sourcePath) throw new Error("restore requires a backup database path.");
  const source = path.resolve(sourcePath);
  if (!fs.existsSync(source)) throw new Error(`Backup file not found: ${source}`);
  if (source.toLowerCase() === path.resolve(DEFAULT_DB_PATH).toLowerCase()) {
    throw new Error("Restore source is the current database.");
  }

  validateSqliteFile(source);
  if (fs.existsSync(DEFAULT_DB_PATH)) {
    backupDatabase(path.join(backupDir, `before-restore-${timestamp()}.db`));
  } else {
    ensureDir(path.dirname(DEFAULT_DB_PATH));
  }
  fs.copyFileSync(source, DEFAULT_DB_PATH);
  console.log(JSON.stringify({ ok: true, action: "restore", source, target: DEFAULT_DB_PATH }, null, 2));
}

function listBackups() {
  console.log(JSON.stringify({ ok: true, backups: listBackupFiles() }, null, 2));
}

try {
  const [, , command, ...rest] = process.argv;
  const { positionals, options } = parseArgs(rest);
  const argument = positionals[0];
  if (command === "backup") {
    backupDatabase(argument, options);
  } else if (command === "export") {
    exportDatabase(argument);
  } else if (command === "restore") {
    restoreDatabase(argument);
  } else if (command === "prune") {
    pruneBackups(options);
  } else if (command === "list") {
    listBackups();
  } else {
    usage();
    process.exit(command ? 1 : 0);
  }
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
