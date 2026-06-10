# CHANGELOG

## v0.1.0

爪栈第一版基础版本，目标是把本地代码托管平台和中文社区原型做成可持续维护的工程底座。

### 新增

- 建立统一内容审核状态：`draft`、`pending`、`approved`、`rejected`、`hidden`、`takedown`、`archived`。
- 审核后台升级为“内容安全与运营后台”，集中展示产品运营、内容审核、技术维护三条线。
- 审核后台返回拒绝原因模板、状态说明、审核对象类型和队列统计。
- 支持审核动作写入统一状态，并保留审计日志和下架记录。
- 新增 `docs/operations-and-moderation.md`，记录发布维护、审核策略、信用等级和分阶段落地计划。
- SQLite schema 升级到 v31，并补 `031_moderation_status_taxonomy.sql` 迁移。

### 保留

- Git HTTP clone / push、账号登录注册、仓库、Issue、Pull Request、通知、搜索和本地部署能力继续保持现有 API 行为。
- Skill / Agent 和评论仍然先审后发，公开列表默认只展示已通过内容。

### 验收

- `npm run check`
- `npm run db:check`
- `npm run db:integrity`
- `npm run api:smoke`
- `npm run browser:check`
