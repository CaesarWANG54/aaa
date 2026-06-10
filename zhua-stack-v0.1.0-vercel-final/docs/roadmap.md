# 开发路线图

爪栈当前目标是先把“本地可运行的代码托管平台”做扎实，再逐步补协作、搜索、权限和运维能力。

## 已完成

```text
本地 Node HTTP 服务
中文单页应用
猫抓 Logo 和中文视觉风格
本地账号注册、登录、登出
用户安全页：改密码、session、SSH 公钥
账号与仓库关键操作审计日志
仓库创建、浏览、设置、删除
公开 / 私有仓库
仓库协作者：只读 / 写权限
协作者邀请流程：owner 邀请，受邀用户接受 / 拒绝，接受后写入协作者
组织 / 团队管理页：组织成员、团队成员、团队仓库 read/write 授权、Git HTTP 权限链
组织邀请流程：owner 邀请，受邀用户接受 / 拒绝，接受后写入组织成员
更简单的 Git 推送鉴权：避免让普通用户手动维护复杂令牌
分支保护和推送审计：继续完善默认分支保护、推送记录和冲突提示
session 清理策略可配置：TTL、闲置清理、last seen 写回间隔、单用户和全局上限
Git HTTP clone / pull / push
pre-receive hook 默认分支保护
post-receive hook 同步提交活动和引用变更
裸 Git 仓库列表和结构修复命令
分支切换查看代码、README、提交记录
文件内容语法高亮
Markdown README 渲染
目录面包屑、文件大小、最后提交信息
提交详情和 diff
Issue 列表、详情、新建、评论、关闭、重开
Issue 分页和筛选
Issue 标签管理页
Issue 负责人选择器
Issue 编辑、删除
Issue 模板
Issue / PR 评论编辑和软删除
Issue 批量改标签和负责人
Pull Request MVP：创建、详情、评论、状态、diff
真实 Git merge
PR 合并策略：merge / squash / rebase
PR 关联 Issue、审阅、文件行评论
PR 审阅筛选和状态提示
PR 审阅结论汇总到列表页
PR 评论定位到 diff 行内
SQLite 主库、schema 版本迁移、关键索引
数据库备份、导出、恢复命令
数据库备份保留策略
数据库完整性检查命令
仓库主题、Issue 标签和 Issue 负责人关系表
Dockerfile 和 docker-compose 本地部署
HOST / 数据目录环境变量
JSON 访问日志
可选 JSON 日志落盘和 error 日志
日志状态、轮转和保留清理命令
反向代理和 HTTPS 示例
生产安全清单
API 烟测和浏览器检查
全站搜索索引
仓库、代码、Issue、PR 分区结果
搜索结果高亮
搜索 API 分页
代码内容搜索
搜索索引手动重建命令
Git push 后单仓库索引刷新
代码索引文件数、大小、分支数和跳过路径控制
中文搜索辅助词表和连续短语命中
仓库 Webhook MVP：push 事件、secret 签名、投递记录和设置页管理
通知中心、Issue / PR 订阅、@ 提及、评论提醒和通知类型偏好
仓库静默、通知归档、仓库筛选和批量处理
项目动态流：独立动态页、权限过滤、Git / Issue / PR / 仓库 / 协作者事件
```

## 近期优先级

1. v0.1.0 收稳

```text
同步 README 和页面结构文档
补 Release / Fork 权限负向测试
补新增目录页和仓库扩展页浏览器检查
每轮继续运行 npm run check、npm run api:smoke、npm run browser:check
```

2. GitHub 核心目录页做实

```text
全部仓库、全部议题、全部合并请求逐步改成后端分页查询
Projects 从聚合视图升级为独立项目、列、卡片和排序数据模型
Discussions 从讨论型 Issue 升级为独立讨论模型
Releases 补编辑、删除、草稿、预发布、资产和变更说明
Fork 补 parent/upstream 关系、同步状态和从 fork 发起 PR
Insights 补贡献者、提交趋势、语言占比和协作效率指标
```

3. 权限和审计

```text
普通用户越权测试矩阵
细粒度组织角色和权限可视化
更细的操作审计筛选
Release、Fork、Project、Discussion 等新增能力的权限边界
```

4. 数据库和运维

```text
恢复界面
数据导入导出更标准化
SQLite 和 data/git 的一致性备份策略
生产健康检查、日志保留和依赖漏洞检查
```

5. 通知和社区

```text
贡献者统计
关注用户
仓库发布版本订阅
讨论区订阅和通知偏好
```

6. 部署生产化

```text
更完整的观测指标和告警
CI 发布流程
版本发布前自动备份和回滚说明
```

## 中期方向

```text
组织 / 团队权限可视化和细粒度角色
仓库贡献者统计
CI 状态展示
SSH Git 托管
更细的分支保护规则
更完整的 PR review 工作流
代码行级评论聚合
```

## 暂不做

```text
多租户计费
OAuth 第三方登录
邮件系统
大规模代码搜索集群
```

这些可以等本地原型稳定后再设计，避免现在过早把系统拖复杂。

## 迭代原则

- 先保证代码托管核心能力，再做社区扩展。
- 每次加数据结构都配套 schema 和 migration。
- 每次加权限功能都补 API 烟测。
- 每次加页面都跑浏览器检查。
- 文档跟着功能同步，不把使用说明留到最后。
