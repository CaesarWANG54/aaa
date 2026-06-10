# Vercel 导入部署

这份仓库已经按 Vercel 导入做了最小准备：

```text
api/index.js       Vercel Serverless Function 入口
vercel.json        把所有页面路由重写到 /api
.vercelignore      排除本地数据库、日志、截图和上传文件
.env.example       环境变量样例
```

## GitHub 上传要求

请把本文件所在目录作为 GitHub 仓库根目录上传。仓库根目录必须能直接看到：

```text
package.json
vercel.json
api/
public/
server.js
db.js
```

如果你把项目放在 GitHub 仓库的子文件夹里，导入 Vercel 时必须把 `Root Directory` 设为这个子文件夹，否则 Vercel 会找不到入口并显示 404。

不要上传这些本地运行产物：

```text
node_modules/
data/
logs/
artifacts/
visual-audit/
public/uploads/
browser-*.png
visual-*.png
server-*.log
```

这些已经写进 `.gitignore` 和 `.vercelignore`。

## Vercel 官网导入

```text
Framework Preset: Other
Install Command: npm install
Build Command: echo no-build-step
Output Directory: 留空
Node.js: 24.x
```

`vercel.json` 已经把所有请求重写到 `/api`，不要手动改成 `/api/index.js`，否则部分路由会在 Vercel 上变成 404。

## 建议环境变量

```text
ZHUA_SESSION_SECRET=一段长随机字符串
ZHUA_CSRF_SECRET=另一段长随机字符串
ZHUA_ACCESS_LOG=0
ZHUA_PRODUCTION_READY=1
```

如果只是临时演示，可以不配置 `ZHUA_DATA_DIR`，`api/index.js` 会默认使用 `/tmp/zhua-stack-data`。

详细说明见：

```text
docs/vercel-import.md
```

注意：Vercel Serverless 适合演示页面和临时流程，不适合长期保存 SQLite、裸 Git 仓库、Git push 数据和上传文件。真正上线代码托管平台时，优先使用 Docker/VPS/带持久卷的服务。
