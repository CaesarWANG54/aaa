# Skill / Agent 安装规划

v0.1.0 先完成安装信息展示和校验值保存，后续再扩展为真正的一键安装。

## 当前能力

```text
详情页展示安装命令。
详情页展示运行示例。
详情页展示兼容环境。
详情页展示 packageSha256。
服务端保存 manifest、checksum 和安全扫描结果。
审核通过后才进入公开市场。
```

## 推荐的一键安装流程

```text
用户点击安装
  -> 检查登录状态
  -> 读取 manifest
  -> 展示权限确认
  -> 下载或复制资产包
  -> 校验 packageSha256
  -> 写入本地安装目录
  -> 记录安装日志
  -> 提供卸载入口
```

## 安装前确认

一键安装前必须让用户看到：

```text
资产名称、版本和作者。
权限列表。
兼容环境。
安全状态和风险提示。
校验值。
安装位置。
是否需要运行 shell、联网或读取密钥。
```

## 后续数据结构建议

```text
marketplace_installs
  id
  username
  asset_id
  version
  installed_at
  install_path
  package_sha256
  status

marketplace_install_logs
  id
  install_id
  level
  message
  created_at
```

## 最小验收

```text
没有 manifest 的资产不能发布。
没有 checksum 的资产不能显示为可安装。
blocked 状态不能安装。
review 状态需要额外确认或等待人工审核。
安装日志不能包含 token、密码、环境变量值。
```
