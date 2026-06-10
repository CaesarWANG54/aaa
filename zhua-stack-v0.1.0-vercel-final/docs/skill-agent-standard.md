# Skill / Agent 标准

Skill / Agent 是爪栈区别于传统代码托管平台的核心内容资产。v0.1.0 要求每个资产都有可审核、可安装、可追踪的 manifest。

## 必填字段

提交 Skill / Agent 时必须提供 `skill.json` 或 `agent.json` 风格的 JSON。前端统一称为 `skill.json`，服务端按 `type` 判断。

```json
{
  "name": "repo-maintenance-helper",
  "displayName": "仓库维护助手",
  "version": "0.1.0",
  "type": "skill",
  "summary": "帮助维护本地仓库、检查提交和整理发布说明。",
  "entry": "README.md",
  "permissions": ["file.read"],
  "compatibility": ["codex", "node", "windows"],
  "license": "MIT"
}
```

字段要求：

| 字段 | 规则 |
| --- | --- |
| `name` | 小写字母、数字和短横线，长度 3-80。 |
| `displayName` | 中文或英文展示名，长度 2-80。 |
| `version` | SemVer，例如 `0.1.0`。 |
| `type` | 只能是 `skill` 或 `agent`。 |
| `summary` | 10-240 字，说明用途。 |
| `entry` | 相对路径，不能是绝对路径或 `..`。 |
| `permissions` | 显式声明权限，可以为空数组。 |
| `compatibility` | 至少一个运行环境。 |
| `license` | 开源协议，例如 MIT、Apache-2.0、MulanPSL-2.0。 |

## 权限枚举

```text
file.read       读取工作区文件
file.write      写入工作区文件
network         访问网络
shell           执行 shell 命令
browser         操作浏览器
clipboard       读写剪贴板
secrets         读取密钥或敏感配置
```

高风险权限会提高安全分。`shell`、`secrets`、`file.write` 和 `network` 同时出现时必须进入人工复核。

## 兼容环境

```text
openclaw
codex
mcp
node
python
browser
windows
macos
linux
```

## 安装信息

每个公开资产详情页展示：

```text
安装命令
运行示例
兼容环境
包校验值 packageSha256
安全扫描状态
风险说明
```

如果用户没有填写安装命令，服务端会按 manifest 名称生成：

```powershell
skill install repo-maintenance-helper
```

## 安全状态

| 状态 | 含义 |
| --- | --- |
| `pending` | 待扫描或待审核。 |
| `passed` | 自动扫描未发现明显风险。 |
| `review` | 有可解释风险，需要人工复核。 |
| `blocked` | 命中危险模式，应拒绝或要求修改。 |

服务端会计算 `securityScore`，并把 findings 保存到 `securityReport`。详情页会展示风险摘要，审核员可以结合报告处理。

## 版本策略

Skill / Agent 修改不直接覆盖历史记录。每次创建和更新都会写入版本表，形成可追溯记录。后续正式版本应继续扩展：

```text
提交新版本 -> 自动扫描 -> 待审核 -> 通过后成为当前公开版本
拒绝版本 -> 作者看到原因 -> 修改后重新提交
下架版本 -> 保留历史和审计记录
```

## 验收方式

```powershell
npm run marketplace:backfill
npm run api:smoke
npm run db:integrity
```

烟测必须确认：

```text
manifest 字段被保存。
packageSha256 为 64 位 sha256。
securityStatus 是 passed / review / blocked。
危险内容会提高分数或进入拦截状态。
作者、当前小组成员、队长和管理员权限正确。
退出小组后不能继续编辑小组资产。
```
