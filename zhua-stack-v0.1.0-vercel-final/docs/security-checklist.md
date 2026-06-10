# 生产安全清单

## 反滥用补充

```text
确认 ZHUA_ABUSE_* 限频保持开启，登录、注册、验证码、短信、资料修改、Skill/Agent、Issue 和 PR 评论都会按 IP + 用户/手机号限速
确认 security.rate_limited 会写入结构化日志和 audit_logs，方便人工排查攻击来源
确认头像地址只允许 http(s) 或 /assets/ 站内资源，拒绝 data:、javascript:、file: 和带账号密码的 URL
确认 Skill / Agent 正文和评论拒绝图片 Markdown、图片 URL、HTML img 和 data:image
确认 Skill / Agent 字段限制生效：名称 120 字符、短链接 64 字符、简介 300 字符、正文 8000 字符、评论 2000 字符，超长请求必须返回 400
确认评论与资料会拦截明显链接堆叠、重复字符刷屏和典型广告关键词过量内容
确认当前没有开放图片上传接口，不能把平台当图床；未来新增上传前必须补 MIME 校验、体积限制、鉴黄/违规扫描、存储配额和审核
确认当前没有 AI 聊天接口，不存在提示词泄露面；未来新增 AI 能力前必须补系统提示隔离、敏感词和越权工具调用检查
确认 /review 审核入口和删除/拒绝能力可用，出问题时维护者可以下架 Skill、Agent、评论或拒绝用户资料
确认短信接入真实供应商后继续保留图形验证码、手机号/IP/每日/全局预算限频，并接入外部报警渠道
```

## 上线前

```text
设置强密码或替换种子账号默认密码
确认 data/、data/git/、data/backups/ 不进 Git
确认 Docker volume 持久化 data/
确认 HTTPS 由反向代理提供
确认 /git/* 支持大请求体和长超时
确认 ZHUA_ACCESS_LOG 不记录 token 和请求体
确认 ZHUA_LOG_FILE / ZHUA_ERROR_LOG_FILE 不放在公开目录
确认 logs:status 能看到预期日志文件，logs:rotate / logs:prune 保留策略已演练
确认 Webhook URL 策略、超时和出站访问限制符合生产环境要求
确认组织 owner、团队成员和团队仓库授权符合最小权限
确认登录验证码没有被前端绕过，失败登录会刷新验证码并写入审计
生产环境设置 NODE_ENV=production，避免测试请求头返回验证码调试题面
确认短信接口启用手机号、IP、每日手机号、全局预算限频；接入真实短信供应商前不要关闭 dry-run 保护
确认头像、昵称、简介、Skill、Agent 和评论都先经过审核，通过前不进入公开页面
确认 Skill / Agent 评论只允许纯文本，不接受图片 Markdown、图片 URL 或 HTML 注入
确认仓库、Skill 和 Agent 收藏数来自关系表计数，不使用前端或种子假数据
确认 API 烟测、浏览器检查、db:integrity 都通过
```

## 运行中

```text
定期执行 db:backup 或外部备份计划
使用 db:prune-backups 控制普通备份数量
同时备份 data/app.db 和 data/git/
定期查看 audit_logs 里的 Git、权限和账号操作
定期查看 audit_logs 里的验证码失败、短信限频、审核通过 / 拒绝和 SSH 公钥撤销记录
定期复查 content_moderation 队列，避免待审核用户内容长期堆积
定期复查 sms_send_attempts，关注同 IP、同手机号和全局预算异常
定期查看 error 日志里的 api.unhandled_error、process.unhandled_rejection 和 process.uncaught_exception
定期执行 logs:rotate 或交给容器 / 系统日志采集器轮转
清理长期不用的历史 Git 凭据记录
撤销长期不用或来源不明的 SSH 公钥
清理异常或过多的登录 session
```

## 出问题时

```text
先停止写入流量，再做恢复
恢复前复制当前 data/app.db 和 data/git/
恢复 SQLite 后运行 npm run db:integrity
确认裸 Git 仓库和数据库仓库记录一致
恢复后重新运行 npm run search:rebuild
```
