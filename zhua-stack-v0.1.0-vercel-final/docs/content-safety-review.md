# 内容安全与审核流程

爪栈采用统一审核中心，不为每个模块单独堆一套审核逻辑。用户资料、Skill、Agent、评论、举报和下架都进入同一套状态机、审计日志和后台处理流程。

## 审核对象

```text
用户昵称
用户头像
用户简介
Skill 投稿
Agent 投稿
Skill / Agent 修改版本
Skill / Agent 评论
举报内容
公开仓库描述和展示内容
外链、二维码、联系方式、图片
```

## 状态机

| 状态 | 说明 |
| --- | --- |
| `draft` | 草稿，仅作者可见。 |
| `pending` | 待审核。 |
| `approved` | 已通过，可公开展示。 |
| `rejected` | 未通过，作者可见拒绝原因。 |
| `hidden` | 已隐藏，通常由管理员临时处理。 |
| `takedown` | 因投诉、版权或违法风险下架。 |
| `archived` | 历史版本归档。 |

## 三层安全审核

```text
第一层：自动预审
  校验空值、长度、格式、manifest 字段、危险命令、危险链接、敏感权限和图片格式。

第二层：社区反馈
  用户可以举报内容、用户、评论和仓库；举报进入后台队列。

第三层：人工复核
  管理员可通过、拒绝、隐藏、下架、删除待审核记录或封禁账号。
```

## 自动扫描

Skill / Agent 当前会扫描：

```text
危险 shell 命令
下载脚本后直接执行
eval / Function 动态执行
读取或上传环境变量
访问敏感路径
混淆内容和执行组合
高风险权限组合
```

扫描结果写入：

```text
marketplace_assets.security_status
marketplace_assets.security_score
marketplace_assets.security_report_json
```

## 审核后台

审核中心 `/review` 只允许管理员访问。后台应展示：

```text
待审核列表
内容详情
状态说明
拒绝原因模板
举报记录
下架记录
账号封禁
平台审计
```

管理员动作必须写入审计日志。普通用户即使手写 API 请求，也不能通过审核、隐藏、下架或删除他人内容。

## 评论策略

v0.1.0 的 Skill / Agent 评论只接受纯文本：

```text
不允许图片 Markdown。
不允许直接展示图片链接。
评论先进入审核，通过后才公开。
作者可以删除自己的评论。
管理员可以删除任意评论。
```

## 验收方式

```powershell
npm run api:smoke
npm run db:integrity
```

验收时至少覆盖：

```text
普通用户不能访问 /api/admin/*。
普通用户不能审核、隐藏、下架或删除他人内容。
管理员可以删除待审核记录并写入审计日志。
删除 Skill / Agent 评论后公开列表不再显示。
危险 Skill / Agent manifest 会进入 review 或 blocked。
```
