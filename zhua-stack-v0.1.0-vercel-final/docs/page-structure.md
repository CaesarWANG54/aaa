# 页面结构图

爪栈第一版采用单页应用结构，页面地址由前端路由解析，数据来自本地 Node API。

## 全局结构

```text
桌面顶部导航
  Logo
  全局搜索
  新建菜单
  通知
  当前用户

桌面左侧导航
  工作台
  全部仓库
  全部议题
  全部合并请求
  项目
  讨论
  Skill
  Agent
  小组 / 组织
  发现
  通知
  审核中心（仅管理员）
  设置

移动端导航
  顶部保留 Logo、搜索、通知、用户入口
  底部 Tab 保留工作台、发现、议题、新建、我的

主内容区
  根据路由渲染页面
```

## 当前 v0.1.0 验收口径

```text
已完成：本地代码托管、Git HTTP clone/push、SQLite、登录权限、Issue、PR、通知、审核、全局导航和核心目录页。
MVP：Projects、Discussions、Releases、Fork、Insights、Skill / Agent 市场已经有页面和基础数据流，但还不是完整生产形态。
后续深化：Projects 独立数据模型、Discussions 独立讨论模型、Release 资产和草稿、Fork 网络和上游同步、Insights 趋势分析。
```

## 路由

```text
/                         工作台首页
/explore                  发现与仓库筛选
/activity                 社区动态流，支持仓库、类型、作者和关键词筛选
/search                   全站搜索，支持仓库 / 代码 / Issue / PR 分区
/repositories             全部仓库，支持关键词、语言、公开/私有和更新时间排序
/issues                   全部议题，支持状态、类型、标签、作者、负责人和仓库筛选
/pulls                    全部合并请求，支持状态、仓库、作者、目标分支和审阅状态筛选
/projects                 项目看板，支持真实项目、默认列和笔记卡片，暂无项目时聚合 Issue / PR 形成工作流视图
/discussions              讨论区，支持仓库级讨论创建、筛选和列表，旧讨论型 Issue 作为过渡兜底
/discussions/:id          讨论详情，展示正文、评论和评论表单
/marketplace              Skill / Agent 市场总入口
/skills                   Skill 列表、搜索、审核通过榜
/skills/new               新建 Skill，提交后进入审核
/skills/:slug             Skill 详情、纯文本评论、收藏、订阅式协作
/agents                   Agent 列表、搜索、审核通过榜
/agents/new               新建 Agent，提交后进入审核
/agents/:slug             Agent 详情、纯文本评论、收藏、订阅式协作
/groups                   小组列表、创建小组、添加成员
/review                   内容安全与运营后台，管理员视角
/orgs                     组织列表、创建组织
/orgs/:slug               组织详情、成员、团队和团队仓库授权
/new                      新建仓库
/notifications            通知中心
/login                    登录
/register                 注册本地账号
/settings                 设置总入口
/settings/security        用户安全页
/settings/notifications   通知偏好和我的订阅列表
/users/:username          用户主页
/:owner/:repo             仓库代码页
/:owner/:repo?path=&type= 仓库目录或文件预览
/:owner/:repo/issues      仓库 Issue 列表与新建 Issue
/:owner/:repo/issues/:id  Issue 详情、评论、关闭、重开
/:owner/:repo/pulls       Pull Request 列表
/:owner/:repo/pulls/new   新建 Pull Request
/:owner/:repo/pulls/:id   Pull Request 详情、评论、合并
/:owner/:repo/commits     提交记录
/:owner/:repo/releases    发布记录 MVP，创建和展示 tag 对应的发布元数据
/:owner/:repo/insights    仓库洞察 MVP，展示基础活跃度、Issue、PR 和提交统计
/:owner/:repo/fork        派生仓库 MVP，把当前裸 Git 仓库复制到登录用户名下
/:owner/:repo/settings    仓库设置和协作者管理（仅 owner 可访问）
/:owner/:repo/settings/issues Issue 标签、负责人和模板管理（仅 owner 可访问）
```

## 组织页

```text
组织列表
  创建组织
  我的组织卡片
  成员数 / 团队数

组织详情
  组织成员
    发送组织邀请
    待处理 / 已处理邀请列表
    接受后写入组织成员
    设置 owner / 成员角色
    移除成员
  团队
    创建团队
    添加团队成员
    授权仓库 read / write
    移除团队成员或仓库授权
  权限概览
    团队授权影响私有仓库读取和 Git HTTP push
    仓库设置仍然只允许仓库 owner 操作
```

## 首页

```text
首页
  新建仓库入口
  发现项目入口
  当前用户状态
  仓库数 / 开放 Issue / 开发者数
  仓库列表
  最近提交
  Skill 审核通过榜
  Agent 审核通过榜
```

## Skill / Agent 和小组

```text
Skill / Agent 列表页
  搜索和类型筛选
  新建入口
  审核通过后的卡片列表
  对应类型排行榜

Skill / Agent 详情页
  标题、简介、标签、作者或小组归属
  纯文本正文
  安装命令、运行示例、兼容环境
  skill.json manifest、checksum 和安全扫描摘要
  真实收藏按钮和计数
  作者 / 小组队长 / 当前小组成员 / 管理员可见编辑和删除入口
  纯文本评论区
  未审核内容不进入公开列表

新建 Skill / Agent
  选择个人或小组归属
  填写 skill.json manifest
  服务端校验名称、版本、权限、兼容环境和 entry
  服务端生成 packageSha256 和安全扫描结果
  小组内容只允许队长、当前小组成员和管理员编辑
  提交后进入审核队列

小组页
  创建小组
  队长添加成员、移除成员、解散小组
  成员主动退出小组
  最多 7 人，包括队长
  成员共享小组 Skill / Agent 编辑权限，退出后立即失去权限

审核页
  产品运营、内容审核、技术维护三条线概览
  统一审核状态、拒绝原因模板和队列统计
  支持用户资料、Skill / Agent 和评论审核
  展示举报记录、下架记录、账号封禁和审计追溯入口
  通过后公开展示，拒绝 / 隐藏 / 下架后保留处理记录
```

## 仓库页

```text
仓库页
  仓库身份区
    owner / repo
    公开或私有
    描述
    默认分支、星标、派生、开放议题数

  仓库导航
    代码
    议题
    合并请求
    提交
    Releases
    Insights
    设置（owner 视角显示）

  仓库头部操作
    Star / 取消 Star
    静默 / 取消静默通知
    Fork（复制到当前登录用户命名空间）
    举报

  代码页
    本地 clone 命令
    路径面包屑
    文件树
    文件预览
    README
    右侧项目信息
    最近提交

  提交页
    分支名
    提交列表

  Releases 页
    发布记录列表
    tag 名称
    发布标题和说明
    创建发布（owner 或有写权限用户）
    MVP 边界：暂不包含附件资产、草稿、预发布和自动生成变更日志

  Insights 页
    仓库基础统计
    Issue / PR 状态统计
    最近提交活动
    活跃度概览
    MVP 边界：暂不包含完整贡献者趋势、语言占比和协作效率分析

  Fork 页
    显示源仓库
    填写派生后的仓库名
    创建到当前用户命名空间
    复制本地裸 Git 仓库
    MVP 边界：暂不包含 fork 网络、上游同步和从 fork 发起 PR

  设置页
    基础信息表单
      仓库描述
      主题标签
      默认分支
      保护默认分支
      主要语言
      开源协议
      公开 / 私有
    HTTP clone 地址
    owner 权限说明
    协作者管理
      发送协作邀请
      待处理邀请列表
      已接受 / 已拒绝 / 已取消邀请
      当前协作者列表
      移除协作者
    Webhook 管理
      Payload URL
      Secret 签名
      事件开关
      启用 / 停用
      最近投递记录
    危险操作区
      删除仓库
      二次确认仓库名
      删除本地裸 Git 仓库
      删除关联 Issue
      删除关联 Pull Request

  Issue 配置页
    标签管理
      新增标签
      修改标签名、颜色、说明
      删除标签
    可指派负责人
      owner
      仓库协作者
    Issue 模板
      新增模板
      修改模板标题、类型、正文、默认标签、默认负责人
      删除模板
```

## 搜索页
```text
全站搜索
  搜索表单
    关键词
    范围：全部 / 仓库 / 代码 / Issue / PR
  分区计数
    全部
    仓库
    代码
    Issue
    PR
  搜索结果
    类型图标
    标题和目标链接
    匹配片段高亮
    仓库、分支、文件路径、更新时间
  分页
```

## Issue 页

```text
全站 Issue
  筛选栏
    关键词
    状态
    类型
  Issue 列表
    状态
    标题
    仓库
    编号
    作者
    更新时间
    标签
    评论数

仓库 Issue
  继承仓库标题和仓库导航
  筛选栏
  批量处理
    选择 Issue
    设置标签
    设置负责人
  当前仓库 Issue 列表
  新建 Issue 表单

Issue 详情
  标题和编号
  状态
  正文
  编辑 Issue
    标题
    状态
    类型
    正文
    标签
    负责人
  删除 Issue
  评论时间线
    评论编辑 / 删除
    已删除评论占位
  添加评论
  关闭或重开
  侧栏元数据
```

## Pull Request 页

```text
仓库 Pull Request
  继承仓库标题和仓库导航
  PR 列表
    标题
    编号
    作者
    来源分支 -> 目标分支
    可合并 / 有冲突 / 已合并
    审阅结论汇总：已批准 / 请求修改 / 审阅评论
    评论数

新建 Pull Request
  目标分支
  来源分支
  标题
  说明

Pull Request 详情
  标题和编号
  合并状态
  分支对比
    领先提交数
    落后提交数
    提交列表
    文件变更列表
    diff 内联行评论
    行评论列表定位到 diff 行
    行评论编辑 / 删除
  评论时间线
    评论编辑 / 删除
    已删除评论占位
  添加评论
  owner 合并按钮
  审阅筛选
    全部
    批准
    请求修改
    评论
  状态提示
    可合并
    有冲突
    已合并
```

## 用户页

```text
用户页
  头像
  昵称和用户名
  简介
  身份、位置、加入时间
  关注数据
  仓库统计
  星标统计
  Issue 统计
  该用户的仓库
  最近参与的 Issue
```

## 登录与权限

```text
登录页
  用户名
  密码
  默认本地账号提示

用户安全页
  修改密码
  管理 SSH 公钥
    选择只读 / 读写
    选择全部仓库 / 指定仓库范围
  查看和撤销登录会话
  查看和撤销登录会话

权限规则
  未登录
    可浏览公开仓库
    可 clone/pull 公开仓库
    不可创建仓库
    不可提交 Issue 或评论
    不可 push

  仓库 owner
    可创建自己名下仓库
    可读取自己的私有仓库
    可 push 自己的仓库
    可保护默认分支，禁止直接 push 到默认分支
    可关闭或重开自己仓库的 Issue
    可合并自己仓库的 Pull Request
    可访问仓库设置并修改默认分支、公开 / 私有状态
    可在输入完整仓库名后删除自己的仓库

  非 owner 登录用户
    可浏览公开仓库
    可提交公开仓库 Issue 和评论
    可创建和评论公开仓库 Pull Request
    不可 push 他人仓库
    不可合并他人仓库 Pull Request
    不可访问他人仓库设置
    不可删除他人仓库
    不可读取他人私有仓库
```

## 通知和订阅

```text
通知中心
  收件箱 / 归档 / 全部
  未读 / 已读筛选
  通知搜索
  仓库筛选
  通知列表
  标记单条已读
  批量标为已读
  批量归档
  批量删除
  一键全部已读
  通知偏好入口

通知偏好
  通知类型
    只接收我参与过的线程
    @ 提及
    Issue 评论
    Issue 状态变化
    PR 评论
    PR 审阅
    PR 合并
    新建议题和 PR
  静默仓库
    选择可读仓库
    静默仓库
    已静默仓库列表
    取消静默
  仓库协作邀请
    待处理邀请列表
    接受邀请
    拒绝邀请
  我的订阅列表
  全部 / Issue / PR 筛选
  订阅对象标题、仓库、编号、状态和订阅来源
  单条取消订阅
  勾选多条后批量取消订阅
  分页
```

## 与 GitHub 的差异

- 品牌使用猫抓 Logo 和中文产品名“爪栈”
- 中文工作台语言优先，不直接照搬英文栏目文案
- Issue 类型默认面向中文社区：缺陷、需求、文档、讨论、安全
- 第一版强调本地运行和本地数据，而不是云端平台
- 首页更像开发者工作台，而不是营销落地页
