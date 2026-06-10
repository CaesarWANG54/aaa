# 生产化部署清单

爪栈当前仍是本地原型。生产化部署需要先补齐容器、反向代理、HTTPS、日志、备份、环境变量和安全检查，不能只把 `npm start` 放到服务器上。

## 第一阶段：环境变量整理

建议统一支持：

```text
PORT                         HTTP 服务端口
HOST                         监听地址，生产建议 127.0.0.1，由反向代理对外
ZHUA_DATA_DIR                数据目录，默认 data/
ZHUA_DB_PATH                 SQLite 主库路径，默认 data/app.db
ZHUA_GIT_DIR                 裸 Git 仓库目录，默认 data/git/
ZHUA_DEFAULT_PASSWORD        种子用户默认密码，仅本地初始化使用
ZHUA_SESSION_TTL_DAYS        登录 session 有效期
ZHUA_SESSION_IDLE_DAYS       登录 session 闲置清理时间
ZHUA_SESSION_TOUCH_MINUTES   session last seen 写回间隔
ZHUA_SESSION_MAX_PER_USER    单用户 session 上限
ZHUA_SESSION_MAX_TOTAL       全局 session 上限
ZHUA_LOG_LEVEL               日志级别
ZHUA_ACCESS_LOG              访问日志开关，0 表示关闭
ZHUA_LOG_FILE                可选，所有 JSON 日志落盘路径
ZHUA_ERROR_LOG_FILE          可选，error 级别 JSON 日志单独落盘路径
ZHUA_LOG_DIR                 日志维护命令默认扫描目录，默认 data/logs/
ZHUA_LOG_ROTATE_MB           日志轮转大小阈值，默认 20
ZHUA_LOG_KEEP                每个日志文件保留的轮转文件数量，默认 10
ZHUA_SEARCH_CODE_FILE_LIMIT  单仓库最多索引多少个代码文件
ZHUA_SEARCH_CODE_BYTES_LIMIT 单个代码文件最大字节数
ZHUA_SEARCH_CODE_BRANCH_LIMIT 单仓库最多索引多少个分支
ZHUA_SEARCH_CODE_BODY_LIMIT  单个代码文件写入索引的最大字符数
ZHUA_SEARCH_SKIP_PATHS       逗号分隔的额外跳过路径片段
ZHUA_WEBHOOK_TIMEOUT_MS      Webhook 单次投递超时时间，默认 5000ms
```

安全要求：

```text
生产环境必须显式设置默认密码或禁用种子用户初始化
敏感配置不写入源码
不要把 data/app.db、data/git/、data/backups/ 提交到 Git
```

## 第二阶段：Docker 部署

当前已经提供基础文件：

```text
Dockerfile
docker-compose.yml
.dockerignore
```

容器设计：

```text
Node.js 运行服务
容器内必须安装 git
data/ 作为持久化 volume
默认只暴露内部端口，由反向代理转发
不要把 SQLite 数据库放在只读镜像层
```

建议 compose 卷：

```text
./data:/app/data
```

本地容器启动：

```powershell
docker compose up --build
```

当前 compose 只绑定 `127.0.0.1:5177`，生产环境建议继续放在反向代理后面，并把 `ZHUA_DEFAULT_PASSWORD`、session 策略和备份保留策略改成明确配置。

## 第三阶段：反向代理和 HTTPS

推荐代理：

```text
Caddy
Nginx
Traefik
```

必须覆盖：

```text
HTTPS 证书
HTTP 自动跳转 HTTPS
请求体大小限制，避免超大 push 拖垮服务
Git Smart HTTP 路径 /git/* 的超时设置
反向代理保留真实 IP，用于审计日志
```

配置示例见 [反向代理和 HTTPS 示例](reverse-proxy.md)。

注意：

```text
Git clone / push 会走长连接和较大请求体
代理超时时间不能只按普通网页请求设置
```

## 第四阶段：日志系统

最低要求：

```text
结构化请求日志
JSON 行访问日志：method、path、status、durationMs、api/git 标记
认证失败日志
Git HTTP clone / push 日志
仓库设置和权限变更日志
数据库维护命令日志
错误日志落盘或输出到容器 stdout
```

已有 `audit_logs` 适合记录业务审计。服务现在也会输出基础 JSON 访问日志，用来排查请求状态、耗时、API 和 Git 路径；设置 `ZHUA_LOG_FILE` 和 `ZHUA_ERROR_LOG_FILE` 后会额外落盘 JSON 行日志，未处理 Promise、未捕获异常和 API 未兜住的错误会写入 error 日志。

本地日志维护命令：

```powershell
npm run logs:status
npm run logs:rotate -- --max-mb 20 --keep 10
npm run logs:prune -- --keep 10
```

轮转命令默认扫描 `data/logs/`、`ZHUA_LOG_FILE`、`ZHUA_ERROR_LOG_FILE` 和本地开发用的 `server.out.log` / `server.err.log`。如果日志由容器 stdout、systemd 或云日志采集器接管，可以只保留 `logs:status` 作为本地排查命令。

## 第五阶段：备份和恢复

当前已有命令：

```powershell
npm run db:backup
npm run db:backup -- --keep 20
npm run db:export
npm run db:list-backups
npm run db:prune-backups -- --keep 20
npm run db:restore -- data/backups/app-你的备份.db
npm run db:integrity
npm run git:list
npm run git:repair -- --dry-run
```

生产化还需要：

```text
定期备份计划
备份保留策略，当前支持按 `app-*.db` 数量保留
备份前后运行完整性检查
恢复演练
data/git/ 裸仓库和 data/app.db 同步备份
恢复后运行 git:list、git:repair -- --dry-run 和 db:integrity 检查数据库与裸仓库是否一致
备份文件权限控制
```

SQLite 和裸 Git 仓库必须作为一组数据看待。只备份数据库会丢代码，只备份 Git 仓库会丢 Issue、PR、权限和审计。

## 第六阶段：生产安全清单

更细的检查项见 [生产安全清单](security-checklist.md)。

上线前必须检查：

```text
默认密码已更换
注册策略已明确
私有仓库 clone / pull / push 权限已测试
token 只保存哈希
token 支持撤销和过期
session 清理策略已配置
仓库 owner 权限已测试
危险操作需要二次确认
反向代理限制请求体大小
HTTPS 生效
数据目录权限最小化
备份目录权限最小化
日志不输出 token 明文
API 烟测通过
浏览器检查通过
数据库完整性检查通过
```

## 推荐实现顺序

1. 后端读取 `ZHUA_DATA_DIR`、`ZHUA_DB_PATH`、`ZHUA_GIT_DIR`。
2. 增加更完整的错误日志模块。
3. 增加 Dockerfile 和 `.dockerignore`。
4. 增加 docker-compose 本地部署示例。
5. 增加定期备份脚本。
6. 增加恢复界面或恢复操作文档。
7. 建立生产安全检查命令。
