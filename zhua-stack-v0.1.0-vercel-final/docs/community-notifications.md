# 通知和社区规划

这份文档记录通知和社区能力的拆分顺序。当前目标不是一次做完整社交系统，而是先把代码协作里最常见、最有用的提醒链路补齐。

## 第一阶段：通知中心 MVP

最小可用范围：

```text
当前用户的通知列表
未读 / 已读状态
按仓库、Issue、PR 聚合来源
点击通知跳转到对应页面
一键全部标为已读
```

建议新增表：

```text
notifications
  id
  recipient
  actor
  type
  repo_id
  subject_type
  subject_id
  subject_number
  title
  body
  url
  is_read
  created_at
  read_at
```

当前已完成 `notifications` 表、schema v10 迁移、通知读写访问层、基础通知 API、顶部未读角标、通知中心列表页和通知偏好入口。Issue / PR 订阅表已随 schema v11 接入；通知类型偏好已随 schema v12 接入；仓库静默已随 schema v13 接入；通知归档状态已随 schema v14 接入。评论、状态变化、PR 合并、审阅、行评论、仓库协作邀请、组织邀请和 @ 提及会写入真实通知，并会在写入前尊重当前用户的通知类型开关、参与范围和仓库静默设置。

第一版只保存在 SQLite，不做邮件、短信或浏览器推送。

基础 API：

```text
GET   /api/notifications
GET   /api/notifications/unread-count
POST  /api/notifications
PATCH /api/notifications/:id/read
PATCH /api/notifications/read-all
PATCH /api/notifications/bulk
GET   /api/user/notification-preferences
PATCH /api/user/notification-preferences
GET   /api/user/repository-notification-mutes
POST  /api/user/repository-notification-mutes
DELETE /api/user/repository-notification-mutes
```

`POST /api/notifications` 当前只允许登录用户给自己创建通知，用于本地验证和后续内部事件接入。后面接入评论、@ 提及和订阅时，通知写入应优先从服务端事件触发，而不是开放给任意用户互相发送。

`GET /api/notifications` 支持 `box=inbox|archived|all`、`status=all|unread|read`、`repoId`、`type`、`q` 和分页参数。`PATCH /api/notifications/bulk` 支持 `read`、`archive`、`delete` 三种动作，一次最多处理 100 条当前用户自己的通知。未读角标只统计未归档的未读通知。

## 第二阶段：Issue / PR 订阅

订阅来源：

```text
创建 Issue / PR 的作者自动订阅
评论过 Issue / PR 的用户自动订阅
被分配为负责人自动订阅
仓库 owner 默认收到本仓库关键事件
用户可以手动订阅 / 取消订阅
```

建议新增表：

```text
issue_subscriptions
  issue_id
  username
  reason
  created_at

pull_request_subscriptions
  pull_request_id
  username
  reason
  created_at
```

后续如果 Issue 和 PR 统一成 thread，也可以再合并为一张 `thread_subscriptions`。

当前已完成 `issue_subscriptions` 和 `pull_request_subscriptions` 两张表。新建 Issue / PR 时会自动订阅作者和仓库 owner；Issue 负责人、评论参与者、PR 评论 / 审阅 / 行评论参与者也会自动订阅。迁移到 v11 时会把历史作者、历史评论者、历史 PR 审阅者补进订阅表。

Issue / PR 详情页已经有手动订阅入口。用户也可以进入 `/settings/notifications` 查看自己订阅的全部 Issue / PR，按类型筛选、分页浏览，并勾选多条记录批量取消订阅。取消订阅会把订阅记录标记为 `muted`，后续自动同步不会悄悄恢复；用户再次点击订阅时才会恢复为 `manual`。

订阅 API：

```text
GET    /api/repos/:owner/:repo/issues/:number/subscription
PUT    /api/repos/:owner/:repo/issues/:number/subscription
DELETE /api/repos/:owner/:repo/issues/:number/subscription

GET    /api/repos/:owner/:repo/pulls/:number/subscription
PUT    /api/repos/:owner/:repo/pulls/:number/subscription
DELETE /api/repos/:owner/:repo/pulls/:number/subscription

GET    /api/user/subscriptions
DELETE /api/user/subscriptions
```

`/api/user/subscriptions` 支持 `type=all|issue|pull`、`page` 和 `pageSize` 查询参数；批量取消时提交 `items: [{ type, subjectId }]`，服务端会先按当前用户和仓库读取权限过滤，再更新订阅状态。

## 第三阶段：通知类型偏好

通知类型偏好是用户级设置，缺省值为开启。服务端只在真实事件通知写入前检查这些开关，历史通知不会被删除，手动创建的本地验证通知也不受影响。

当前分组：

```text
mentions          @ 提及：issue.mention、pull.mention
issue_comments    Issue 评论：issue.comment
issue_status      Issue 状态变化：issue.closed、issue.open
pull_comments     PR 评论：pull.comment、pull.line_comment
pull_reviews      PR 审阅：pull.review
pull_merges       PR 合并：pull.merged
new_threads       新建议题和 PR：issue.opened、pull.opened
```

偏好 API：

```text
GET   /api/user/notification-preferences
PATCH /api/user/notification-preferences
```

`PATCH` 请求体使用 `preferences` 对象，例如：

```json
{
  "preferences": {
    "issue_comments": true,
    "pull_reviews": false
  }
}
```

同一个接口也支持 `participatingOnly`。开启后，订阅通知只保留用户创建、负责、评论、审阅或手动订阅过的 Issue / PR；仓库 owner 仅因为 owner 身份自动订阅的线程会被过滤。`@ 提及` 仍然尊重 @ 提及类型开关，不会被参与范围过滤。

仓库静默 API：

```text
POST   /api/user/repository-notification-mutes
DELETE /api/user/repository-notification-mutes
```

请求体可以传 `repoId`，也可以传 `owner` 和 `repo`。静默仓库会覆盖该仓库内所有真实 Issue / PR 通知，包括 @ 提及；取消静默后恢复正常。

仓库详情页也提供快捷静默 / 取消静默按钮，和 `/settings/notifications` 的静默仓库列表共用同一组 API 与数据。

## 第四阶段：@ 提及

识别范围：

```text
Issue 正文
Issue 评论
PR 正文
PR 评论
PR review
PR 行评论
```

基本规则：

```text
只识别 @username
被提及用户必须存在
私有仓库里，只有能读取该仓库的人才会收到通知
同一条评论里重复提及同一人只生成一条通知
不要给评论作者自己发提及通知
```

建议新增工具函数：

```text
extractMentions(text)
notifyMentionedUsers(context)
```

当前已在服务端接入 `@username` 识别。被提及用户必须存在，并且必须能读取对应仓库；重复提及、提及自己、无权限用户都不会收到通知。

## 第五阶段：评论提醒

触发事件：

```text
Issue 新评论
Issue 状态关闭 / 重开
Issue 标题、正文、标签、负责人变化
PR 新评论
PR review
PR 行评论
PR 合并、关闭、冲突状态变化
```

通知去重策略：

```text
同一事件不重复写入
作者本人不收到自己的操作提醒
同时满足订阅和 @ 提及时，优先显示 @ 提及类型
```

当前已接入这些真实事件：

```text
Issue 创建
Issue 新评论
Issue 关闭 / 重开
Issue 正文 @ 提及
Issue 评论 @ 提及
PR 创建
PR 新评论
PR review
PR 行评论
PR 合并
PR 正文 / 评论 / review / 行评论 @ 提及
```

## 第六阶段：项目动态流增强

已完成第一版。`activities` 继续作为首页和 `/activity` 动态页的数据源，schema v25 为活动补上 `event_type`、`repo_id`、主题对象和跳转 URL。`/api/bootstrap` 和 `/api/activity-feed` 都会按当前用户可读仓库过滤，避免私有仓库动态泄露。

```text
Git push 引用变更、分支创建 / 删除 / force push
Issue 创建 / 评论 / 关闭 / 重开
PR 创建 / 评论 / review / 行评论 / 合并
仓库创建 / 设置变化
协作者邀请 / 添加 / 移除
```

建议方向：

```text
activities 继续作为首页动态源
audit_logs 继续作为安全和权限审计源
notifications 作为个人收件箱
三者分工保持清楚，不互相替代
```

## 推荐实现顺序

1. 建表和迁移：`notifications`。已完成。
2. 后端通知读写函数：统一处理收件人、权限、去重、跳转 URL。已完成。
3. 通知中心 API：列表、未读数量、标为已读、全部已读、批量已读 / 归档 / 删除、仓库筛选。已完成。
4. 前端通知中心：顶部入口、收件箱 / 归档 / 全部、通知列表、未读状态、批量工具条。已完成。
5. 建表和迁移：Issue / PR 订阅表。已完成。
6. 接入 Issue / PR 评论和状态变更。已完成。
7. 接入 @ 提及。已完成。
8. 详情页手动订阅 / 取消订阅入口。已完成。
9. 通知偏好 / 我的订阅列表和批量取消订阅。已完成。
10. 通知类型偏好。已完成。
11. 静默仓库和只接收参与过的线程。已完成。
12. 仓库页快捷静默、通知归档和批量通知处理。已完成。
13. 增强首页和仓库动态流。已完成。

## 验证清单

```text
公开仓库评论会通知订阅者
私有仓库不会通知无权限用户
@ 不存在用户不会生成通知
@ 自己不会生成通知
重复 @ 同一用户只生成一条通知
标为已读后未读计数减少
我的订阅列表只显示当前用户可读取仓库里的 Issue / PR
批量取消订阅后详情页订阅状态同步为未订阅
关闭某个通知类型后，后续真实事件不会再写入该类通知
静默仓库后，该仓库的新评论、状态变化、审阅和 @ 提及不会写入通知
开启只接收参与过的线程后，owner 自动订阅但未参与的线程不会写入通知
通知中心可以按仓库筛选，批量标为已读、归档和删除
归档通知不再计入未读角标，仍可在归档箱查看
删除仓库时相关通知不产生坏链接，或保留快照文本
```
