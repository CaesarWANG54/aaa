# 本地部署文档

这份文档面向本机运行和开发调试。爪栈当前是本地原型，不包含生产环境反向代理、TLS、邮件通知和多机部署。

## 环境要求

```text
Node.js：需要支持 node:sqlite，推荐使用当前新版 Node
Git：必须能在命令行执行 git
浏览器检查：需要本机 Chrome、Edge 或 Chromium
```

安装依赖：

```powershell
npm install
```

## 启动

```powershell
npm start
```

默认地址：

```text
http://localhost:5177
```

修改端口：

```powershell
$env:PORT = "5180"
npm start
```

修改监听地址和数据目录：

```powershell
$env:HOST = "127.0.0.1"
$env:ZHUA_DATA_DIR = "D:\\zhua-data"
$env:ZHUA_GIT_DIR = "D:\\zhua-data\\git"
$env:ZHUA_DB_PATH = "D:\\zhua-data\\app.db"
npm start
```

修改种子用户默认密码：

```powershell
$env:ZHUA_DEFAULT_PASSWORD = "your-password"
npm start
```

调整登录 session 清理策略：
```powershell
$env:ZHUA_SESSION_TTL_DAYS = "7"
$env:ZHUA_SESSION_IDLE_DAYS = "3"
$env:ZHUA_SESSION_TOUCH_MINUTES = "5"
$env:ZHUA_SESSION_MAX_PER_USER = "20"
$env:ZHUA_SESSION_MAX_TOTAL = "500"
npm start
```

调整日志：

```powershell
$env:ZHUA_LOG_LEVEL = "info"
$env:ZHUA_ACCESS_LOG = "1"
$env:ZHUA_LOG_FILE = "data/logs/app.log"
$env:ZHUA_ERROR_LOG_FILE = "data/logs/error.log"
npm start
```

日志检查和轮转：
```powershell
npm run logs:status
npm run logs:rotate -- --max-mb 20 --keep 10
npm run logs:prune -- --keep 10
```

## 首次启动生成的数据

```text
data/app.db      SQLite 主库
data/git/        本地裸 Git 仓库
data/db.json     旧 JSON 数据迁移来源
data/trash/      删除仓库时的临时回收位置
```

如果 `data/app.db` 不存在，服务会先从 `data/db.json` 迁移到 SQLite。已经存在 `data/app.db` 时不会自动覆盖。

## 默认账号

```text
用户名：caesarwang54
密码：zhua123456

用户名：linhai
密码：zhua123456
```

也可以在 `/register` 注册本地账号。

## 检查命令

语法检查：

```powershell
npm run check
```

数据库访问层检查：

```powershell
npm run db:check
```

数据库完整性检查：

```powershell
npm run db:integrity
```

API 烟测：

```powershell
$env:BASE_URL = "http://localhost:5177"
npm run api:smoke
```

浏览器检查：

```powershell
$env:BASE_URL = "http://localhost:5177"
$env:PW_EXE = "你的 Chrome 或 Edge 可执行文件路径"
npm run browser:check
```

浏览器检查会生成：

```text
browser-home.png
browser-repo.png
```

## 数据库维护

备份：

```powershell
npm run db:backup
npm run db:backup -- --keep 20
```

导出 JSON：

```powershell
npm run db:export
```

查看备份：

```powershell
npm run db:list-backups
npm run db:prune-backups -- --keep 20
```

恢复：

```powershell
npm run db:restore -- data/backups/app-你的备份.db
```

恢复会先给当前数据库做一份 `before-restore-*` 备份，再覆盖 `data/app.db`。

## 常见维护动作

检查和修复本地裸 Git 仓库结构：

```powershell
npm run git:list
npm run git:repair -- --dry-run
npm run git:repair
```

`git:repair` 只修复裸仓库目录、HEAD、HTTP push 配置和 pre/post-receive hook。它不会恢复丢失的提交历史；如果仓库历史缺失，应把 `data/git/` 和 `data/app.db` 作为一组从备份中恢复。

重建旧 JSON 数据：

```powershell
npm run migrate:sqlite -- --force
```

重建搜索索引：

```powershell
npm run search:rebuild
npm run search:rebuild -- --repo caesarwang54/agent-orchestrator
```

调整代码搜索索引体积：

```powershell
$env:ZHUA_SEARCH_CODE_FILE_LIMIT = "160"
$env:ZHUA_SEARCH_CODE_BYTES_LIMIT = "180000"
$env:ZHUA_SEARCH_CODE_BRANCH_LIMIT = "8"
$env:ZHUA_SEARCH_CODE_BODY_LIMIT = "180000"
$env:ZHUA_SEARCH_TERM_LIMIT = "400"
$env:ZHUA_SEARCH_SKIP_PATHS = "/tmp/,/fixtures/"
npm run search:rebuild
```

确认 Git HTTP 是否可用：

```powershell
git clone "http://localhost:5177/git/caesarwang54/agent-orchestrator.git"
```

确认服务是否在监听：

```powershell
Get-NetTCPConnection -LocalPort 5177
```

Docker 本地启动：

```powershell
docker compose up --build
```

Compose 默认把当前目录的 `data/` 挂载到容器内 `/app/data`，并只绑定 `127.0.0.1:5177`。

## 目录说明

```text
server.js                       HTTP 服务、API、Git Smart HTTP 转发
db.js                           SQLite 访问层
database/schema.sql             最新完整 schema
database/migrations/            递增迁移
Dockerfile                      本地容器镜像
docker-compose.yml              本地 Docker 启动配置
tools/migrate-json-to-sqlite.cjs JSON 到 SQLite 迁移
tools/db-maintenance.cjs         备份、导出、恢复和备份保留
tools/git-maintenance.cjs        裸 Git 仓库列表和结构修复
tools/check-integrity.cjs        SQLite、Git 裸仓库和搜索索引完整性检查
tools/rebuild-search-index.cjs   手动重建全站或单仓库搜索索引
tools/api-smoke.cjs              API 烟测
tools/browser-check.cjs          浏览器检查
tools/git-pre-receive.cjs        Git push 前分支保护检查
tools/git-post-receive.cjs       Git push 后活动同步
public/                         前端页面、样式和 Logo
docs/                           项目文档
data/                           本地运行数据
```
