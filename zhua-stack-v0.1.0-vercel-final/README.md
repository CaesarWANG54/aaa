# 爪栈

爪栈是一个从零开始搭建的中文开源代码托管平台原型。第一版定位是服务中国程序员与开发者：能在本地托管 Git 仓库，能展示代码、README、提交记录，能管理 Issue 和 Pull Request，并用中文界面组织协作流程。

这个版本不是 GitHub 的复制品。它保留代码托管平台的通用信息架构，例如仓库、代码、提交、Issue、用户页，但使用自己的品牌、中文文案、页面节奏和本地数据结构。

## 当前功能状态

| 模块 | 状态 | 说明 |
| --- | --- | --- |
| 首页和发现 | 已完成第一版 | 工作台、仓库入口、最近提交、Skill / Agent 审核通过榜；已清掉常用仓库、最近议题和无用介绍文字 |
| 账号 | 已完成第一版 | 本地注册、登录验证码、登录、登出、Bearer session、修改密码、撤销会话、SSH 公钥管理 |
| 人机验证和短信安全 | 已完成本地版 | 登录验证码、短信发送验证码、同手机号 / 同 IP 限频、每日手机号上限、全局预算和异常审计 |
| 仓库 | 已完成第一版 | 创建、代码浏览、README、提交记录、提交详情、分支切换、真实收藏计数、发布记录、设置页、删除 |
| 全局目录页 | v0.1.0 基础版 | 全部仓库、全部议题、全部合并请求、项目、讨论、Skill / Agent 市场和设置总入口已接入侧边导航；列表支持第一版搜索和筛选，项目支持笔记卡片，讨论区已有详情和评论 |
| 仓库扩展页 | MVP 已完成 | Releases、Insights 和 Fork 页面已接入仓库导航；当前以发布元数据、基础活跃统计和裸 Git 仓库复制为主，后续继续补资产、趋势和 fork 网络 |
| Git HTTP | 已完成第一版 | `clone` / `pull` / `push`，私有仓库访问控制，写权限校验，pre-receive 默认分支保护，post-receive 同步活动、刷新当前仓库搜索索引并触发 push webhook |
| 权限 | 已完成第一版并继续扩展 | owner、只读协作者、写协作者，协作者邀请 / 接受 / 拒绝，组织邀请 / 接受 / 拒绝，组织 / 团队管理页，团队仓库 read/write 授权，私有仓库读取控制，设置页 owner 限制，账号和仓库审计日志 |
| Skill / Agent | v0.1.0 闭环版 | 分 Skill 和 Agent 收录、详情页、创建/编辑/删除、审核后展示、纯文本评论区、真实收藏计数、`skill.json` manifest 校验、checksum、安全扫描和安装信息展示 |
| 小组 | v0.1.0 闭环版 | 用户可创建小组，队长加成员、踢人、解散；成员可退出；最多 7 人；小组成员离开后会失去小组 Skill / Agent 编辑权限 |
| 审核与运营后台 | v0.1.0 基础版 | 用户资料、头像/昵称/简介、Skill / Agent 正文、Skill / Agent 评论先入统一审核队列；后台展示状态机、拒绝原因模板、举报、下架、账号封禁、删除待审核记录和平台审计 |
| 排行榜 | MVP 已完成 | 首页和 Skill / Agent 页面展示按审核通过数量统计的用户排行榜，Skill 与 Agent 分开计算 |
| Issue | 已完成增强版第一块 | 全站列表、仓库列表、新建、详情、编辑、删除、评论、评论编辑/软删除、关闭、重开、分页、筛选、标签、负责人、模板、仓库列表批量改标签和负责人 |
| Pull Request | MVP 已完成并开始细化 | 分支对比、创建、详情、评论、评论编辑/软删除、diff、真实 Git merge、merge / squash / rebase 合并策略、冲突状态、关联 Issue、审阅、行评论、行评论编辑/软删除、行评论定位到 diff、审阅筛选、列表页审阅结论、状态提示 |
| 数据库 | 已完成第一版 | SQLite 主库、独立 schema、版本迁移、关键索引、协作者邀请表、组织 / 团队表、Issue 标签/模板表、活动流元数据、审计日志、通知、订阅、Webhook、验证码、短信限频、审核、真实收藏、Skill / Agent、小组、SSH 公钥、发布记录、备份、导出、恢复、内容清理预演 |
| 部署 | 已完成基础版 | Dockerfile、docker-compose、本地数据卷、HOST/PORT/数据目录环境变量、JSON 访问日志 |
| Webhook | MVP 已完成 | 仓库设置页管理 Webhook，支持 push 事件、secret 签名、投递记录和 owner 权限控制 |
| 运维检查 | 已完成第一版 | 语法检查、数据库层检查、API 烟测、浏览器检查 |
| 搜索 | 已完成第一版 | SQLite FTS 索引、中文辅助词表、仓库 / 代码 / Issue / PR 分区、代码内容搜索、结果高亮、搜索分页、手动重建索引命令、Git push 后单仓库索引刷新、代码索引体积控制 |
| Issue / PR 体验 | 第一块已完成 | 标签管理页、负责人选择器、Issue 编辑删除、Issue 模板、Issue / PR 评论编辑和软删除、Issue 批量改标签和负责人、PR 行评论定位、PR 审阅筛选、列表页审阅结论和状态提示 |
| 通知 | 第一阶段已完成 | 通知中心、未读角标、收件箱/归档、仓库筛选、批量已读/归档/删除、Issue/PR 订阅表、详情页订阅入口、我的订阅列表、批量取消订阅、通知类型偏好、只接收参与线程、仓库页快捷静默、评论提醒、状态变化提醒、@ 提及 |

## v0.1.0 验收边界

v0.1.0 的验收目标是“本地可运行的中文代码托管平台雏形”，不是完整生产级 GitHub 替代品。当前版本应满足：

- 未登录用户不能访问业务页面，登录、注册、权限拦截和普通用户越权请求可被服务端拦截。
- 仓库可以本地创建、浏览、设置、删除，并支持 HTTP clone / pull / push。
- Issue、Pull Request、评论、通知、审核、搜索和活动流有可跑通的第一版闭环。
- Releases、Fork、Insights、Projects、Discussions 和 Skill / Agent 市场有页面和基础数据流，但仍按 MVP 处理。
- 每轮修改后至少运行 `npm run check`、`npm run api:smoke` 和 `npm run browser:check`，再进入下一阶段。

## 快速启动

在 `gothub-cn` 目录运行：

```powershell
npm install
npm start
```

默认地址：

```text
http://localhost:5177
```

第一次启动时会自动生成：

```text
data/app.db
data/git/
```

`data/app.db` 保存用户、仓库、协作者、Issue、Pull Request、会话等协作数据。`data/git/` 保存本地裸 Git 仓库。`data/db.json` 只作为旧数据迁移来源保留；如果 `data/app.db` 不存在，服务启动时会先从 `data/db.json` 迁移到 SQLite。

## 默认账号

本地原型启动后会给种子用户补默认密码：

```text
用户名：caesarwang54
密码：zhua123456

用户名：linhai
密码：zhua123456
```

也可以通过环境变量改默认密码：

```powershell
$env:ZHUA_DEFAULT_PASSWORD = "your-password"
npm start
```

## 本轮新增使用说明

- 登录页会显示本地 SVG 图形验证码，提交登录时必须带 `captchaId` 和答案。
- 短信验证码接口是本地 dry-run 原型：服务端会执行同手机号、同 IP、每日手机号上限和全局预算检查，并把异常写入审计日志。
- 用户头像、昵称、简介、Skill / Agent 正文和评论都先进入审核队列；审核通过后才会展示到公开页面。
- 内容安全与运营后台位于 `/review`，平台维护者可以处理审核、举报、下架、账号封禁和平台审计，并查看统一状态说明和拒绝原因模板。
- Skill / Agent 评论区只接受纯文本，不允许图片链接或图片 Markdown。
- 仓库收藏和 Skill / Agent 收藏都按数据库关系表真实计数，不再使用假数据。
- 小组最多 7 人，队长可以添加成员；小组成员可以编辑小组名下创建的 Skill / Agent。

## 文档入口

- [页面结构图](docs/page-structure.md)
- [Git HTTP clone / push 使用说明](docs/git-http.md)
- [SQLite 迁移说明](docs/sqlite-schema.md)
- [权限矩阵](docs/permissions-matrix.md)
- [Skill / Agent 标准](docs/skill-agent-standard.md)
- [内容安全与审核流程](docs/content-safety-review.md)
- [Skill / Agent 安装规划](docs/install-workflow.md)
- [维护、备份与清理](docs/maintenance-cleanup.md)
- [本地部署文档](docs/local-deploy.md)
- [Vercel 导入部署说明](docs/vercel-import.md)
- [反向代理和 HTTPS 示例](docs/reverse-proxy.md)
- [生产安全清单](docs/security-checklist.md)
- [运营、审核与技术维护方案](docs/operations-and-moderation.md)
- [通知和社区规划](docs/community-notifications.md)
- [生产化部署清单](docs/production-readiness.md)
- [开发路线图](docs/roadmap.md)

## 常用检查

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
$env:PW_EXE = "你的 Chromium、Chrome 或 Edge 可执行文件路径"
npm run browser:check
```

数据库维护：

```powershell
npm run db:backup
npm run db:backup -- --keep 20
npm run db:export
npm run db:list-backups
npm run db:prune-backups -- --keep 20
npm run db:restore -- data/backups/app-你的备份.db
```

Git 裸仓库维护：

```powershell
npm run git:list
npm run git:repair -- --dry-run
npm run git:repair
```

`git:repair` 会补齐数据库中存在但磁盘缺失的裸仓库、HTTP push 配置和 Git hooks；它不会伪造丢失的提交历史。若默认分支也丢失，应优先从 `data/git/` 备份恢复真实仓库。

重建搜索索引：

```powershell
npm run search:rebuild
npm run search:rebuild -- --repo caesarwang54/agent-orchestrator
```

内容清理：

```powershell
npm run content:cleanup:plan
npm run content:cleanup:apply
npm run marketplace:backfill
```

`content:cleanup:plan` 会先输出目标清单和 JSON 报告；确认只命中测试账号、测试仓库、过期验证码、测试凭据、孤儿上传或孤儿动态后再执行 `apply`。执行前建议先运行 `npm run db:backup` 和 `npm run db:export`。

`marketplace:backfill` 用于把旧 Skill / Agent 补齐 `manifest_json`、`package_sha256` 和安全扫描字段，不改变正文和审核状态。

控制代码索引体积：

```powershell
$env:ZHUA_SEARCH_CODE_FILE_LIMIT = "160"
$env:ZHUA_SEARCH_CODE_BYTES_LIMIT = "180000"
$env:ZHUA_SEARCH_CODE_BRANCH_LIMIT = "8"
$env:ZHUA_SEARCH_CODE_BODY_LIMIT = "180000"
$env:ZHUA_SEARCH_TERM_LIMIT = "400"
$env:ZHUA_SEARCH_SKIP_PATHS = "/tmp/,/fixtures/"
npm run search:rebuild
```

Webhook 投递超时：

```powershell
$env:ZHUA_WEBHOOK_TIMEOUT_MS = "5000"
npm start
```

## Git HTTP 快速示例

仓库页会显示 HTTP clone 地址：

```powershell
git clone "http://localhost:5177/git/caesarwang54/agent-orchestrator.git"
```

push 鉴权入口已从界面收起，当前建议先使用本地仓库展示、clone 和页面协作流程：

```powershell
git clone "http://localhost:5177/git/caesarwang54/agent-orchestrator.git"
cd agent-orchestrator
git config user.name "你的名字"
git config user.email "you@example.com"
"hello" | Out-File http-push-test.txt -Encoding utf8
git add http-push-test.txt
git commit -m "test http push"
git push origin main
```

权限规则见 [Git HTTP clone / push 使用说明](docs/git-http.md)。后续会把推送鉴权做成更简单的产品流程。

## Docker 快速示例

```powershell
docker compose up --build
```

Compose 会把 `./data` 挂载到容器内 `/app/data`，默认只绑定本机 `127.0.0.1:5177`。

## 目录

```text
gothub-cn/
  server.js                 本地 HTTP 服务、API、本地 Git 操作
  db.js                     SQLite 访问层，后端 API 的主数据入口
  database/
    schema.sql              全新 SQLite 数据库的完整 schema
    migrations/             递增版本迁移 SQL
  public/
    index.html              前端入口
    app.js                  单页应用路由与页面逻辑
    styles.css              中文界面样式
    assets/paw-logo.jpg     猫抓 Logo
  docs/
    page-structure.md       页面结构说明
    git-http.md             Git HTTP clone / push 使用说明
    sqlite-schema.md        SQLite 表结构和迁移说明
    local-deploy.md         本地部署文档
    reverse-proxy.md        反向代理和 HTTPS 示例
    security-checklist.md   生产安全清单
    operations-and-moderation.md 运营、审核与技术维护方案
    community-notifications.md 通知和社区规划
    production-readiness.md 生产化部署清单
    roadmap.md              开发路线图
  tools/
    api-smoke.cjs           API 烟测
    browser-check.cjs       浏览器检查
    check-integrity.cjs     SQLite、Git 裸仓库和搜索索引完整性检查
    db-maintenance.cjs      SQLite 备份、导出、恢复和备份保留工具
    log-maintenance.cjs     本地日志状态、轮转和保留清理工具
    git-maintenance.cjs     本地裸 Git 仓库列表和结构修复工具
    rebuild-search-index.cjs 手动重建全站或单仓库搜索索引
    git-pre-receive.cjs     Git push 前检查分支保护
    git-post-receive.cjs    Git push 后同步活动
    migrate-json-to-sqlite.cjs
  Dockerfile
  docker-compose.yml
  data/                     首次启动后生成，本地数据
```

## 后续方向

下一阶段优先继续打磨权限和 Git 核心，例如细粒度组织角色、更简单的推送鉴权和更完整的分支保护规则。完整路线见 [开发路线图](docs/roadmap.md)。
