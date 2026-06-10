# Git HTTP clone / push 使用说明

爪栈当前使用 Git Smart HTTP。网页服务启动后，每个仓库都会有一个 HTTP 地址：

```text
http://localhost:5177/git/:owner/:repo.git
```

示例：

```powershell
git clone "http://localhost:5177/git/caesarwang54/agent-orchestrator.git"
```

## 当前产品边界

为了降低普通用户理解成本，界面已经移除手动配置复杂 Git 凭据的入口。当前页面重点保留：

```text
仓库创建
HTTP clone 地址展示
代码浏览、README、提交记录
Issue / PR / Discussions 协作流程
推送活动展示
```

push 鉴权仍属于后续简化项，不再要求用户先进入安全页维护一组复杂令牌。

## 前置条件

```powershell
npm start
```

本机需要能直接执行 `git` 命令。服务启动时会确认 `data/git/` 下的裸仓库存在，并为仓库写入 HTTP 配置、`pre-receive` hook 和 `post-receive` hook。

## Clone 和 Pull

公开仓库可以匿名 clone：

```powershell
git clone "http://localhost:5177/git/caesarwang54/agent-orchestrator.git"
```

私有仓库需要账号具备读取权限。后续会把私有仓库 Git 鉴权做成更轻量的入口，避免用户在安全页手动管理复杂凭据。

## Push

push 需要满足：

```text
账号权限：仓库 owner，或仓库写协作者
分支规则：不能直接绕过受保护默认分支
```

推荐流程：

```powershell
git clone "http://localhost:5177/git/caesarwang54/agent-orchestrator.git"
cd agent-orchestrator

git config user.name "你的名字"
git config user.email "you@example.com"

"hello" | Out-File http-push-test.txt -Encoding utf8
git add http-push-test.txt
git commit -m "test http push"
git push origin main
```

如果仓库 owner 在设置页开启了“保护默认分支”，直接 push 到默认分支会被 `pre-receive` hook 拒绝。此时应推送到功能分支，再通过 Pull Request 合并。

## Push 后同步的数据

HTTP push 后，平台会通过 `post-receive` hook 同步这些信息：

```text
repositories.updated_at       仓库更新时间
activities                    首页动态
commit_activities             最近提交活动
ref_activities                分支引用变更
search_index                  当前仓库搜索索引
repository_webhooks           匹配 push 事件的仓库 Webhook
webhook_deliveries            每次 Webhook 投递结果
```

支持记录：

```text
新建分支
普通更新
force push
删除分支
一次 push 多个分支
```

## 常见问题

401：

```text
未登录、私有仓库无读取权限，或 Git 鉴权信息不正确。
```

403：

```text
能读取仓库，但没有 push 权限，或默认分支受保护。
```

remote rejected / protected branch：

```text
默认分支已开启保护。请推送到功能分支，再通过 Pull Request 合并。
```

404：

```text
仓库不存在，或私有仓库对当前账号不可见。
```
