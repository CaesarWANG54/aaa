# 维护、备份与清理

爪栈本地版也按“先备份、再变更、再验收”的节奏维护。任何清理脚本都必须先支持预演。

## 固定发布流程

```text
开发
  本地跑通功能，保留测试数据。

检查
  npm run check
  npm run db:check
  npm run db:integrity
  npm run api:smoke
  npm run browser:check

备份
  npm run db:backup
  npm run db:export
  归档 public/uploads、logs 和旧 data/db.json。

发布
  更新版本号和 CHANGELOG。
  失败时恢复上一个 SQLite 备份。
```

## 数据备份

```powershell
npm run db:backup
npm run db:export
```

文件资源备份示例：

```powershell
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$backupDir = "data\backups"
New-Item -ItemType Directory -Force -Path $backupDir | Out-Null
Compress-Archive -Path public\uploads,logs,data\db.json -DestinationPath "$backupDir\content-files-$stamp.zip" -Force
```

## 内容清理

先预演：

```powershell
npm run content:cleanup:plan
```

确认目标只包含测试数据后执行：

```powershell
npm run content:cleanup:apply
```

清理范围：

```text
浏览器验收、debug、probe、smoke 测试账号。
测试账号创建的仓库和裸 Git 仓库。
测试 Skill / Agent、小组和待审核记录。
过期验证码、短信验证码和测试会话。
测试头像和孤儿上传文件。
已撤销的烟测历史 Git 凭据。
已撤销的烟测 SSH key。
测试短信发送尝试。
已删除仓库残留的动态流。
对应仓库的搜索索引。
```

脚本会在 `artifacts/cleanup/` 写入 JSON 报告。

## 搜索索引维护

全量重建：

```powershell
npm run search:rebuild
```

单仓库重建：

```powershell
npm run search:rebuild -- --repo owner/repo
```

全量重建会先清空旧索引，再按当前仓库重建，避免删除仓库后残留搜索文档。

## Skill / Agent 回填

旧数据升级到 schema 39 后，如果历史 Skill / Agent 还没有 manifest、checksum 或安全扫描结果，运行：

```powershell
npm run marketplace:backfill
```

回填会生成保守的 manifest：

```text
name 使用 slug
version 使用 0.1.0
entry 使用 README.md
permissions 默认空数组
compatibility 默认 codex
license 默认 MIT
```

回填不会改变正文、作者、归属和审核状态。

## 完整性检查

```powershell
npm run db:integrity
```

必须关注：

```text
foreign_key_check
git.bare_repos_exist
git.no_orphan_bare_repos
search.no_orphan_documents
search.no_orphan_terms_by_repo
```

## 审计保留原则

`audit_logs` 默认不由内容清理脚本删除。即使测试账号被清掉，审计日志仍可保留用于回溯。生产化后应增加按时间归档和导出策略，而不是直接硬删。
