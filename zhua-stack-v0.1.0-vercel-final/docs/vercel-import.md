# Vercel 导入部署说明

爪栈是一个 Node/CommonJS 应用，本地运行时由 `server.js` 启动；部署到 Vercel 时由 `api/index.js` 导出同一个请求处理函数。当前配置用于“能在 Vercel 打开并演示主要页面”，不是长期生产托管方案。

## 文件结构要求

GitHub 仓库根目录必须直接包含这些文件和目录：

```text
package.json
package-lock.json
vercel.json
api/index.js
server.js
db.js
public/
database/
tools/
```

如果 GitHub 仓库结构是这样：

```text
some-repo/
  zhua-stack/
    package.json
    vercel.json
```

那么在 Vercel 导入时，需要把 `Root Directory` 设为 `zhua-stack`。如果根目录选错，Vercel 找不到 `vercel.json` 或 `api/index.js`，常见表现就是部署成功但访问 404。

## Vercel 配置

当前 `vercel.json` 的关键点：

```json
{
  "installCommand": "npm install",
  "buildCommand": "echo no-build-step",
  "functions": {
    "api/index.js": {
      "maxDuration": 30
    }
  },
  "rewrites": [
    {
      "source": "/(.*)",
      "destination": "/api"
    }
  ]
}
```

注意这里的目标是 `/api`，不是 `/api/index.js`。Vercel 会把 `api/index.js` 映射成 `/api` 这个函数路由；把页面重写到 `/api/index.js` 很容易造成 404。

## 导入步骤

1. 把桌面上传目录里的内容上传到 GitHub 仓库根目录。
2. 登录 Vercel。
3. 点击 `Add New...` -> `Project`。
4. 选择对应 GitHub 仓库。
5. Framework Preset 选择 `Other`。
6. Root Directory 保持仓库根目录；如果项目在子目录，就选择那个子目录。
7. Install Command 使用 `npm install`。
8. Build Command 使用 `echo no-build-step`。
9. Output Directory 留空。
10. Node.js 使用 `24.x`。

`package.json` 已经声明：

```json
{
  "engines": {
    "node": "24.x"
  }
}
```

## 环境变量

建议在 Vercel Project Settings -> Environment Variables 中配置：

```text
ZHUA_SESSION_SECRET=一段长随机字符串
ZHUA_CSRF_SECRET=另一段长随机字符串
ZHUA_ACCESS_LOG=0
ZHUA_PRODUCTION_READY=1
```

临时演示时可以不配置 `ZHUA_DATA_DIR`，`api/index.js` 会默认把运行数据放在 `/tmp/zhua-stack-data`。

## 不要上传的文件

上传 GitHub 前，确认仓库里不要包含：

```text
node_modules/
data/
logs/
artifacts/
visual-audit/
public/uploads/
.vercel/
*.log
browser-*.png
visual-*.png
*.zip
```

这些文件和目录已经写入 `.gitignore` 与 `.vercelignore`。如果 GitHub 页面上能看到它们，说明上传目录选错或曾经手动提交过运行产物。

## 部署后自检

部署完成后检查：

```text
/                  能打开，并跳到登录页
/login             能打开登录页
/register          能打开注册页
/api/bootstrap     返回 JSON
/explore           未登录时跳回 /login?redirect=/explore
```

如果仍然 404，优先检查：

```text
GitHub 仓库根目录是否直接包含 vercel.json。
Vercel Root Directory 是否选对。
vercel.json 的 rewrites.destination 是否为 /api。
Vercel 项目是否重新部署了最新提交。
```

如果页面 500，优先检查：

```text
Node.js 是否为 24.x。
部署日志里是否提示 node:sqlite 不可用。
是否误上传了旧版 package-lock.json。
是否存在只读文件系统写入错误。
```

## 重要限制

Vercel Serverless 没有适合长期保存 SQLite、裸 Git 仓库和上传文件的持久磁盘。当前部署方式适合：

```text
演示 UI。
演示注册、登录和基础页面。
临时体验 Issue / PR / Skill / Agent 流程。
```

不适合直接承载：

```text
长期代码托管。
真实 Git HTTP push 生产数据。
长期保存 SQLite 数据库。
长期保存用户头像和附件。
可靠运行 Git hook、Webhook、后台任务。
```

要做真正可用的线上代码托管平台，建议改用：

```text
Docker Compose + VPS
带持久卷的 PaaS
云数据库 + 对象存储 + 独立 Git 存储服务
```
