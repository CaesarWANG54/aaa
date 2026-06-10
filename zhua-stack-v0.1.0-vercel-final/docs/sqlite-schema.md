# SQLite 迁移说明

当前阶段已完成建表、JSON 到 SQLite 的迁移脚本、`db.js` 数据库访问层，以及 `server.js` 后端切换。后端 API 现在以 `data/app.db` 作为主数据源，`data/db.json` 只作为旧数据导入来源保留。

当前 schema 版本：`39`。

## Schema 和迁移文件

```text
database/schema.sql                 全新 SQLite 数据库使用的完整最新 schema
database/migrations/004_*.sql        PR 审阅、PR-Issue 关联、行评论、merge_commit
database/migrations/005_*.sql        session last_seen、历史 Git 凭据字段、仓库协作者
database/migrations/006_*.sql        常用查询索引
database/migrations/007_*.sql        仓库级 Issue 标签和 Issue 模板
database/migrations/008_*.sql        全站搜索 FTS5 索引
database/migrations/009_*.sql        账号、仓库、权限和 Git 审计日志
database/migrations/010_*.sql        通知中心 notifications 表
database/migrations/011_*.sql        Issue / PR 订阅表和历史订阅回填
database/migrations/012_*.sql        用户通知类型偏好表
database/migrations/013_*.sql        仓库通知静默表
database/migrations/014_*.sql        通知归档字段和归档查询索引
database/migrations/015_*.sql        分支保护表
database/migrations/016_*.sql        仓库协作者邀请表
database/migrations/017_*.sql        历史 Git 凭据仓库范围字段
database/migrations/018_*.sql        Issue / PR 评论编辑和软删除字段
database/migrations/019_*.sql        仓库 Webhook 和投递记录
database/migrations/020_*.sql        组织、团队、团队成员和团队仓库权限
database/migrations/021_*.sql        组织邀请、接受 / 拒绝和取消状态
database/migrations/022_*.sql        中文搜索辅助词表和索引过期标记
database/migrations/023_*.sql        仓库主题、Issue 标签和 Issue 负责人关系表
database/migrations/024_*.sql        Pull Request 合并策略记录
database/migrations/025_*.sql        活动流 event_type、repo_id、subject 和跳转 URL
database/migrations/026_*.sql        验证码、安全限频、审核、Skill / Agent、小组、SSH 公钥和发布记录
database/migrations/027_*.sql        审计 scope 扩展
database/migrations/028_*.sql        短信验证码表
database/migrations/029_*.sql        法律文档和用户同意记录
database/migrations/030_*.sql        举报和下架记录
database/migrations/031_*.sql        统一内容审核状态机
database/migrations/032_*.sql        Projects 独立项目、列和卡片表
database/migrations/033_*.sql        Discussions 独立讨论和评论表
database/migrations/034_*.sql        仓库 Watch 真实关注关系表
database/migrations/035_*.sql        Skill / Agent 版本记录表
database/migrations/036_*.sql        Skill / Agent 安装、运行、兼容和风险元数据字段
database/migrations/037_*.sql        Skill / Agent 评分关系表和评分统计字段
database/migrations/038_*.sql        用户封禁状态、封禁原因和用户状态索引
database/migrations/039_*.sql        Skill / Agent manifest、checksum 和安全扫描字段
```

`db.js` 启动时会读取 `schema_meta.schema_version`，只运行版本号大于当前版本的迁移文件。全新空数据库会直接执行 `database/schema.sql`。如果数据库里已经有业务表但缺少 `schema_meta`，访问层会拒绝自动猜测，避免把旧库误标成新版本。

## 迁移命令

```powershell
npm run migrate:sqlite -- --force
```

输出文件：

```text
data/app.db
```

不加 `--force` 时，如果 `data/app.db` 已存在，脚本会拒绝覆盖。

如果是旧 JSON 数据，迁移步骤是：

```powershell
# 1. 确认旧数据在 data/db.json
# 2. 重新生成 SQLite 主库
npm run migrate:sqlite -- --force

# 3. 启动服务，后端会读取 data/app.db
npm start
```

服务启动时如果发现 `data/app.db` 不存在，也会自动从 `data/db.json` 初始化 SQLite。已经存在 `data/app.db` 时，服务不会自动覆盖，避免误伤线上/长期维护数据。

## 新增迁移的步骤

1. 修改 `database/schema.sql`，保持它代表“全新数据库的最新完整结构”。
2. 新建 `database/migrations/NNN_说明.sql`，只写从上一版本升级到新版本需要执行的 SQL。
3. 在迁移文件末尾更新版本号：

```sql
INSERT INTO schema_meta(key, value)
VALUES ('schema_version', 'NNN')
ON CONFLICT(key) DO UPDATE SET value = excluded.value;
```

4. 运行检查：

```powershell
npm run check
npm run db:check
npm run db:integrity
```

5. 启动服务，让真实 `data/app.db` 跑迁移，再运行：

```powershell
$env:BASE_URL = "http://localhost:5177"
npm run api:smoke
```

迁移文件要尽量保持幂等。新增索引用 `CREATE INDEX IF NOT EXISTS`，新增表用 `CREATE TABLE IF NOT EXISTS`。新增列目前需要确认目标版本只会执行一次，避免重复 `ALTER TABLE`。如果迁移需要重建被外键引用的表，文件头加 `-- zhua:disable-foreign-keys`，迁移器会在执行该文件前临时关闭外键并在结束后恢复。

## 表结构

```text
schema_meta                 迁移元信息和平台 meta
captcha_challenges          登录和短信接口使用的一次性验证码挑战
sms_send_attempts           短信验证码发送记录、限频状态和异常原因
users                       用户、资料、密码哈希
sessions                    登录会话
git_tokens                  历史 Git 凭据兼容表，当前界面不再展示
repositories                仓库基础信息
projects                    独立项目看板基础信息，可选绑定仓库
project_columns             项目列和排序
project_cards               项目卡片，可关联 Issue、PR 或纯笔记
discussions                 仓库讨论主表，支持分类、置顶、锁定和状态
discussion_comments         讨论评论，按讨论内 position 排序
repository_stars            仓库真实收藏关系表
repository_watchers         仓库真实关注关系表，用于 Watch 更新提醒
branch_protections          仓库分支保护规则，当前用于默认分支直接 push 拦截
repository_collaborators    仓库协作者和读写权限
repository_collaborator_invitations 仓库协作者邀请、状态和回应时间
organizations               组织基础信息、创建人和更新时间
organization_members        组织成员和 owner/member 角色
organization_invitations    组织邀请、目标角色、状态和回应时间
teams                       组织下的团队基础信息
team_members                团队成员关系
team_repositories           团队对仓库的 read/write 授权
repository_issue_labels     仓库级 Issue 标签
repository_issue_templates  仓库级 Issue 模板
repository_topics           仓库主题关系表，镜像 repositories.topics_json
repository_webhooks         仓库 Webhook 配置、事件、secret 和启用状态
webhook_deliveries          Webhook 投递记录、状态码、响应、错误和耗时
issues                      Issue 主表
issue_comments              Issue 评论
issue_labels                Issue 标签关系表，镜像 issues.labels_json
issue_assignees             Issue 负责人关系表，镜像 issues.assignees_json
pull_requests               Pull Request 主表
pull_request_comments       Pull Request 评论
pull_request_issue_links    Pull Request 关联 Issue
pull_request_reviews        Pull Request 审阅记录
pull_request_line_comments  Pull Request 文件行评论
activities                  首页和动态页活动流，带事件类型、仓库、主题和跳转 URL
commit_activities           Git push 后同步的提交活动
ref_activities              Git push 后同步的分支引用变更
audit_logs                  账号、仓库、权限和 Git 操作审计日志
notifications               用户通知中心收件箱，保存未读/归档状态、来源对象和跳转 URL
issue_subscriptions         Issue 订阅者，记录作者、负责人、参与者和 owner 订阅
pull_request_subscriptions  Pull Request 订阅者，记录作者、参与者、审阅者和 owner 订阅
notification_preferences    用户通知类型偏好，记录分组开关和更新时间
repository_notification_mutes 用户静默仓库关系，记录静默仓库和静默时间
content_moderation          用户资料、Skill / Agent 和评论的审核记录
asset_groups                Skill / Agent 小组
asset_group_members         小组成员关系，最多 7 人由服务端限制
marketplace_assets          Skill / Agent 收录和代管内容
marketplace_asset_comments  Skill / Agent 纯文本评论
marketplace_asset_versions  Skill / Agent 投稿和修改版本历史
marketplace_asset_favorites Skill / Agent 真实收藏关系表
marketplace_asset_ratings   Skill / Agent 用户评分关系表
ssh_keys                    用户 SSH 公钥和指纹
release_records             仓库发布记录
search_index                FTS5 全站搜索索引，覆盖仓库、代码、Issue、PR
search_index_meta           每个仓库的索引更新时间和文档数量
search_terms                中文搜索辅助词表，保存搜索文档的中文 n-gram
```

`marketplace_assets` 从版本 39 开始保存：

```text
manifest_json               skill.json / agent.json 结构化 manifest
package_sha256              manifest 和正文计算出的 sha256
security_status             pending / passed / review / blocked
security_score              自动扫描风险分
security_report_json        自动扫描 findings 和摘要
```

## 数据访问层

`db.js` 暴露 `openDatabase()`，封装这些读写能力：

```text
users                       用户读取、upsert、密码哈希更新
captcha_challenges          验证码创建、校验、一次性使用和过期清理
sms_send_attempts           短信发送限频计数、预算统计和审计记录
repositories                仓库读取、创建、更新、删除
repository_stars            仓库收藏、取消收藏和真实计数
branch_protections          分支保护读取、写入、删除和直接 push 拦截判断
issues                      Issue 读取、创建、更新、评论追加
issue_labels                Issue 标签同步、筛选和完整性检查
issue_assignees             Issue 负责人同步、筛选和完整性检查
pull_requests               PR 读取、创建、更新、评论追加
pull_request_issue_links    PR 和 Issue 的关联关系
pull_request_reviews        PR 批准、请求修改、普通审阅
pull_request_line_comments  PR diff 文件行评论
sessions                    会话读取、创建、删除、过期清理
git_tokens                  历史 Git 凭据兼容读写，当前界面不再展示
repository_collaborators    仓库协作者读取、添加、更新、移除
repository_collaborator_invitations 仓库协作者邀请读取、创建、接受、拒绝、取消
organizations               组织读取、创建、成员管理和 owner 校验
organization_invitations    组织邀请读取、创建、接受、拒绝和取消
teams                       团队读取、创建、删除、成员管理和仓库授权
team_repositories           团队仓库授权读取、写入、删除和最佳权限查询
repository_issue_labels     Issue 标签读取、创建、更新、删除
repository_issue_templates  Issue 模板读取、创建、更新、删除
repository_topics           仓库主题同步、按主题查询准备和级联清理
repository_webhooks         仓库 Webhook 读取、创建、更新、删除和事件筛选
webhook_deliveries          Webhook 投递写入、状态更新和最近记录查询
activities                  首页和动态页活动读取、按仓库 / 类型 / 作者 / 关键词筛选和分页
commit_activities           最近提交活动读取、筛选、分页
ref_activities              分支创建、更新、强推、删除记录读取
audit_logs                  审计日志写入、按账号 / 仓库 / scope 查询和分页
notifications               通知写入、去重、未读计数、分页查询、仓库筛选、已读、归档和删除
notification_preferences    用户通知类型偏好读取、批量保存和默认开启判断
repository_notification_mutes 仓库静默读取、写入、取消和通知过滤判断
issue_subscriptions         Issue 订阅写入、订阅者查询、用户订阅列表聚合和取消订阅
pull_request_subscriptions  PR 订阅写入、订阅者查询、用户订阅列表聚合和取消订阅
content_moderation          审核记录创建、分页、通过、拒绝和目标对象应用
asset_groups                小组创建、成员管理、成员权限判断和数量限制
marketplace_assets          Skill / Agent 创建、编辑、manifest 校验、安全扫描、审核状态、列表、详情、排行榜和删除
marketplace_asset_comments  Skill / Agent 评论创建、审核状态和公开评论读取
marketplace_asset_favorites Skill / Agent 收藏、取消收藏和真实计数
ssh_keys                    SSH 公钥创建、指纹保存、列表和撤销
release_records             仓库发布记录创建、去重和列表读取
search_index                搜索索引重建、按分区查询、分页和计数
search_index_meta           判断仓库索引是否过期
search_terms                中文搜索辅助词写入、按仓库清理和完整性检查
```

`notifications` 表已经随 schema v10 建立，用来承接通知中心、@ 提及、评论提醒和订阅通知。`issue_subscriptions`、`pull_request_subscriptions` 随 schema v11 建立，用来记录 Issue / PR 作者、owner、负责人、评论者、审阅者等订阅关系。`notification_preferences` 随 schema v12 建立，用来保存用户对 @ 提及、Issue 评论、PR 审阅等通知类型的开关，也保存 `participating_only` 参与范围偏好。`repository_notification_mutes` 随 schema v13 建立，用来保存用户静默仓库关系。`notifications.archived_at` 随 schema v14 建立，用来区分收件箱、归档箱和全部通知；未读角标只统计未归档的未读通知。服务端已经接入 Issue / PR 创建、评论、关闭 / 重开、PR 审阅、行评论、合并和 @ 提及的真实通知触发，并会在写入前按用户偏好、参与范围和仓库静默过滤收件人。

`branch_protections` 表已经随 schema v15 建立。当前第一版规则是 `block_direct_push`：仓库 owner 可以在设置页保护默认分支，Git `pre-receive` hook 会拒绝对受保护分支的直接 push 和删除；Pull Request 的服务端 merge 会通过受控 bypass 进入默认分支。
`repository_collaborator_invitations` 表已经随 schema v16 建立。仓库 owner 现在可以先邀请协作者，受邀用户在通知设置页接受后才写入 `repository_collaborators`；拒绝和取消都会保留邀请状态，方便审计。
`git_tokens.repository_ids_json` 是历史 Git 凭据兼容字段，当前界面已经收起这条复杂配置流程。Issue 评论、PR 普通评论和 PR 行评论的 `updated_at`、`deleted_at` 已经随 schema v18 建立；删除走软删除，API 会保留时间线占位但隐藏正文，搜索索引也不会再写入已删除评论内容。

`repository_webhooks` 和 `webhook_deliveries` 已经随 schema v19 建立。仓库 owner 可以在设置页创建 Webhook，当前真实触发 `push` 事件；`post-receive` 会写入投递记录，成功、失败、HTTP 状态码、错误和耗时都保存在 `webhook_deliveries`，Webhook 失败不会让 Git push 失败。

`organizations`、`organization_members`、`teams`、`team_members` 和 `team_repositories` 已经随 schema v20 建立。组织 / 团队管理页已经接入：组织 owner 可以管理团队成员，并把自己拥有的仓库授权给团队；团队仓库权限支持 `read` / `write`，会并入 `repoPermission`，因此私有仓库读取、设置 owner 判断和 Git HTTP push 写权限都会看到团队授权。
`organization_invitations` 已经随 schema v21 建立。组织 owner 现在通过邀请让本地账号加入组织；受邀用户在通知设置页接受后才写入 `organization_members`，拒绝和取消会保留状态并写入通知和审计。
`search_terms` 已经随 schema v22 建立。搜索索引重建时会从仓库、代码、Issue 和 PR 文档里抽取中文连续文本，写入 2-4 字 n-gram 辅助词；含中文的查询会同时走 FTS5 和辅助词表，提升“搜索烟测”“代码托管”这类连续中文短语的命中率。迁移会把 `search_index_meta.repo_updated_at` 标记为空，让下一次搜索或 `npm run search:rebuild` 自动重建并填充辅助词表。
`repository_topics`、`issue_labels` 和 `issue_assignees` 已经随 schema v23 建立。当前 API 仍返回原来的 JSON 数组字段，保证前端行为不变；访问层在创建/更新仓库主题、Issue 标签和 Issue 负责人时同步关系表，Issue 标签和负责人筛选已改用关系表。`npm run db:integrity` 会检查 JSON 数组和关系表是否一致。
`pull_requests.merge_strategy` 已经随 schema v24 建立。服务端合并 Pull Request 时支持 `merge`、`squash` 和 `rebase` 三种策略，默认保持普通 merge；API 返回会带 `mergeStrategy` 和 `mergeStrategyLabel`，便于前端和审计排查。
`activities` 的活动流元数据已经随 schema v25 建立。活动现在保存 `event_type`、`repo_id`、`subject_type`、`subject_id`、`subject_number` 和 `url`；`/api/bootstrap` 和 `/api/activity-feed` 都会先按当前用户可读仓库过滤，避免私有仓库动态泄露给无权限用户。仓库创建、设置变化、协作者变化、Git push 引用变更、Issue 创建/评论/关闭/重开、PR 创建/评论/审阅/行评论/合并都会写入活动流。

`captcha_challenges`、`sms_send_attempts`、`repository_stars`、`content_moderation`、`asset_groups`、`asset_group_members`、`marketplace_assets`、`marketplace_asset_comments`、`marketplace_asset_favorites`、`ssh_keys` 和 `release_records` 已经随 schema v26 建立。登录和短信发送会使用一次性验证码；短信接口会按手机号、IP、每日手机号和全局预算写入限频记录；仓库和 Skill / Agent 收藏都改为关系表真实计数；用户资料、Skill / Agent 和评论先进入审核表，通过后才应用或展示；小组成员上限由服务端保持为 7 人；SSH 公钥先作为安全页资料管理，后续可接 SSH Git 托管；发布记录用于仓库页和 API 展示 release 元数据。

`audit_logs.scope` 已经随 schema v27 扩展到 `security`、`moderation`、`marketplace` 和 `community`。这让登录验证码失败、短信限频、SSH 公钥、审核、Skill / Agent、小组和社区通知相关操作都能真实写入审计日志，而不是被旧 CHECK 约束丢弃。

`content_moderation`、`marketplace_assets` 和 `marketplace_asset_comments` 已经随 schema v31 扩展统一审核状态：`draft`、`pending`、`approved`、`rejected`、`hidden`、`takedown`、`archived`。公开列表仍默认只展示 `approved`，维护者和作者可以查看未公开状态，举报确认下架继续写入 `takedowns`。

`projects`、`project_columns` 和 `project_cards` 已经随 schema v32 建立。Projects 页面可以读取真实项目数据；当前支持项目、默认列和纯笔记卡片，后续再接拖拽排序、Issue/PR 入列、自定义字段和仓库级 Projects。

`discussions` 和 `discussion_comments` 已经随 schema v33 建立。Discussions 页面可以读取真实讨论数据；当前支持仓库级讨论创建、分类筛选、详情页和评论，后续再接最佳回答、锁定和置顶管理。

`repository_watchers` 已经随 schema v34 建立。迁移会把已有仓库 owner 设为默认 watcher，并用真实关系行回填 `repositories.watchers` 计数。Watch 和 Star 分离：Star 表示收藏，Watch 表示接收仓库更新提醒。

`marketplace_asset_versions` 已经随 schema v35 建立。创建 Skill / Agent 时写入 v1，修改标题、简介或正文时写入新版本。第一版先展示版本历史和审核状态，后续再做版本 diff、回滚和按版本安装说明。

schema v36 给 `marketplace_assets` 增加 `install_text`、`run_example`、`compatibility` 和 `risk_flags_json`。这几个字段让 Skill / Agent 详情页能展示安装说明、运行示例、兼容环境和安全风险标记，后续可以继续升级成结构化安装器和权限请求模型。

schema v37 增加 `marketplace_asset_ratings`，并在 `marketplace_assets` 上缓存 `rating_average` 和 `rating_count`。每个用户对同一个 Skill / Agent 只能保留一条评分，重复评分会更新原记录并重新计算平均分。

手动取消订阅会把订阅行标记为 `reason = 'muted'`，通知分发和订阅人数统计会排除这类记录。自动订阅同步不会覆盖 `muted`，只有用户在详情页再次手动订阅时才会恢复为 `manual`。`/api/user/subscriptions` 会通过专用聚合查询合并当前用户的 Issue / PR 订阅，并在服务端过滤不可读取的仓库；批量取消订阅也走同一套 `muted` 语义。

访问层会把 SQLite 的 snake_case 字段转换回当前 API 使用的 camelCase JSON 形状，例如 `display_name -> displayName`、`default_branch -> defaultBranch`。Issue 评论和 PR 评论会重新组装回 `comments` 数组，保证前端 API 行为保持不变。

`server.js` 现在通过 `db.js` 读取和写回 SQLite。登录、安全页和 sessions 已经改成专用 SQL 读写：注册用户、登录创建会话、登出删除会话、安全页读取会话、修改密码、撤销登录会话都不再走整库快照写回。session 会记录 `last_seen_at`，并按过期时间、闲置时间、单用户上限和全局上限清理。

仓库创建、仓库设置、star、协作者管理、协作者邀请和仓库删除也已经改成专用 SQL 写入。删除仓库会先移动本地裸 Git 仓库到临时回收位置，再删除 SQLite 仓库记录；数据库外键负责级联清理 Issue、Issue 评论、PR、PR 评论、协作者和协作邀请关系。

Issue 和 PR 路由也已经改成专用 SQL 读写。Issue 支持新建、编辑、删除、评论、评论编辑/软删除、关闭、重开、标签、负责人、模板，以及仓库列表批量改标签和负责人。PR 支持列表、详情、创建、评论、评论编辑/软删除、关联 Issue、审阅、文件行评论、行评论编辑/软删除和合并后状态更新，列表和详情返回格式继续带 `reviewSummary`，详情继续带 `comments`、`linkedIssues`、`reviews`、`lineComments`、`mergeState`、`mergeStrategy`、`mergeStrategyLabel` 和 `compare` 数据。前端会用 `lineComments` 里的 `filePath`、`side`、`oldLine`、`newLine` 把行评论插入对应 diff 行下方。

`/api/bootstrap` 已经从完整快照读取拆成专用聚合查询。它只读取页面首屏需要的 meta、users、repositories、issues、pullRequests 和按权限过滤后的 activities，并通过 SQL 聚合计算每个仓库的 Issue/PR 数量，不再读取 sessions 和历史 Git 凭据。`/api/activity-feed` 提供独立动态流查询，支持 `repoId`、`repo=owner/name`、`type`、`actor`、`q`、`page` 和 `pageSize` 参数。

`/api/search` 使用 `search_index` 做全站索引查询，并使用 `search_terms` 补强中文连续短语命中。服务端会先按当前登录用户筛出可读仓库，再对过期仓库懒刷新索引，返回仓库、代码、Issue、PR 分区结果、分区计数和分页信息。Git HTTP push 的 `post-receive` hook 会在同步提交活动后调用单仓库索引重建，让新推送的代码更快进入搜索结果。需要主动刷新时，可以运行 `npm run search:rebuild` 重建全站索引，或运行 `npm run search:rebuild -- --repo owner/name` 只重建单个仓库。代码文件索引会按 `ZHUA_SEARCH_CODE_FILE_LIMIT`、`ZHUA_SEARCH_CODE_BYTES_LIMIT`、`ZHUA_SEARCH_CODE_BRANCH_LIMIT`、`ZHUA_SEARCH_CODE_BODY_LIMIT` 和 `ZHUA_SEARCH_SKIP_PATHS` 控制体积；单个搜索文档最多写入 `ZHUA_SEARCH_TERM_LIMIT` 个中文辅助词，默认 400 个。
`/api/user/security` 会返回最近账号审计日志；`/api/user/audit` 支持当前账号审计分页；`/api/repos/:owner/:repo/audit` 只允许仓库 owner 读取仓库审计日志。注册、登录、登出、修改密码、token 创建/撤销、session 撤销、仓库创建/设置/删除、协作者变更、协作者邀请、组织邀请、团队授权、Git HTTP 读写、pre-receive 分支保护拒绝和 post-receive 引用变更都会写入 `audit_logs`。

检查访问层：

```powershell
npm run db:check
```

这个检查会复制 `data/app.db` 到临时目录，在临时库里测试读写和级联删除，不会修改真实数据库。

检查真实数据完整性：

```powershell
npm run db:integrity
```

这个检查会读取当前 `data/app.db`，验证 SQLite `quick_check`、外键、schema 版本、关键表和索引、JSON 数组字段、关系表同步、Issue 负责人、Git 裸仓库、默认分支提示、搜索索引孤儿数据、中文辅助词孤儿数据和索引元数据计数。失败项会让命令退出非 0，警告项只写入报告。

数据库维护：

```powershell
npm run db:backup
npm run db:backup -- --keep 20
npm run db:export
npm run db:list-backups
npm run db:prune-backups -- --keep 20
npm run db:restore -- data/backups/app-你的备份.db
```

`db:backup` 会复制当前 `data/app.db` 到 `data/backups/`。`db:backup -- --keep 20` 或 `ZHUA_BACKUP_KEEP=20 npm run db:backup` 会在备份后只保留最近 20 个 `app-*.db` 普通备份；`db:prune-backups -- --keep 20` 可以单独执行清理。清理不会删除 `before-restore-*` 保护备份。`db:export` 会把所有业务表导出成 JSON，默认写入 `data/exports/`。`db:restore` 会先给当前数据库做一份 `before-restore-*` 备份，再用指定 SQLite 文件覆盖主库；恢复前会跑 SQLite `quick_check` 并确认备份里有 `schema_meta`。

本地运维建议：

```text
改 schema 前先 db:backup
恢复数据库前先停止正在写入的本地服务
不要手动删除 schema_meta
不要把 data/app.db 当成源码提交
data/exports/*.json 适合排查和迁移，不适合保存 token 明文，因为数据库里只保存 token 哈希
```

检查后端 API：

```powershell
$env:BASE_URL = "http://localhost:5177"
npm run api:smoke
```

API 烟测会创建并删除一个临时仓库，覆盖注册、登录、token scope / 仓库范围 / 过期时间、仓库创建、协作者邀请和接受、协作者管理、组织创建、组织邀请和接受、团队成员、团队仓库授权、私有仓库 HTTP clone 权限、默认分支保护拒绝直接 push、只读 token 拒绝 push、团队写权限 push、Webhook 创建和 push 投递、活动流写入与私有仓库过滤、Issue 创建、临时分支推送、PR 创建、PR diff、Issue 关联、PR 审阅、文件行评论、真实 Git merge、squash 合并策略、仓库设置 owner 权限和级联删除。

## 迁移策略

- `topics`、`labels`、`assignees` 先保存为 JSON 文本，下一阶段可以按查询需要拆成多对多表。
- 仓库权限已经拆成 owner/admin、写协作者、只读协作者和团队 read/write 授权；后续可以继续拆分 Issue、PR、settings 等更细粒度权限。
- Issue 评论、Pull Request 评论、PR 审阅、PR 行评论已经拆成独立表，方便分页、计数和级联删除。
- 仓库删除的数据库层关系会通过 `ON DELETE CASCADE` 清理 Issue、Issue 评论、PR、PR 评论、PR 审阅、PR 行评论和 PR-Issue 关联。
- Git 仓库内容仍保存在 `data/git/`，SQLite 只保存仓库元数据和协作数据。
- 新增 schema 时优先改 `database/schema.sql`，再补一个递增版本号的 `database/migrations/NNN_*.sql`。迁移文件只描述“从上一版本升级到下一版本”的动作。

## 后续优化

1. 增加定期备份计划和一键恢复界面。
2. 给搜索索引增加压缩、增量刷新队列和更细的相关性排序。
3. 后续可以把 API 返回也逐步从 JSON 字段迁到关系查询聚合。
