# Kimi Usage Statusbar

<p align="center">
  <img src="logo.png" alt="Kimi Usage Statusbar" width="160" />
</p>

在 VSCode 状态栏实时显示 Kimi Code 用量：

```
$(sparkle) KIMI · 4h 99% · 月14d 74%
```

鼠标悬停可查看 5h 滚动窗口、月度共享额度（含 Code 用量占比）、加油包余额及重置倒计时。

## 功能

- 状态栏显示 5h 滚动窗口与月度共享额度的剩余/已使用百分比（可分别隐藏）
- 状态栏使用紧凑重置倒计时，Tooltip 展示精确比例（小数点后 1 位）与详细倒计时
- Tooltip 同步展示月度共享额度中 Kimi Code 已用占比（`limit_month_code`）
- 开启加油包或有余额时，Tooltip 自动显示加油包状态与余额
- 支持自动刷新，默认 5 分钟；已配置 API Key 时点击状态栏立即刷新
- Mock 模式（需先开启 `debugMode`），无需 API Key 即可预览效果

## 配置 API Key

1. 登录 [Kimi Code Console](https://www.kimi.com/code/console)
2. 创建或复制你的 API Key
3. 在 VSCode 命令面板运行 `Kimi Usage: 设置 Kimi API Key`，粘贴 API Key

API Key 会保存在 VSCode 的机密存储中，不会写入 settings.json。

## 命令

| 命令 | 作用 |
| --- | --- |
| `Kimi Usage: 刷新 Kimi 用量` | 立即刷新一次 |
| `Kimi Usage: 设置 Kimi API Key` | 配置 API Key |
| `Kimi Usage: 打开 Kimi Code 控制台` | 在浏览器打开控制台 |
| `Kimi Usage: 打开 Kimi 用量设置` | 打开扩展设置页 |
| `Kimi Usage: 切换 Kimi Mock 模式` | 开启/关闭模拟数据 |
| `Kimi Usage: 打开 Kimi 调试输出` | 打开调试输出面板 |

## 设置项

| 设置 | 说明 |
| --- | --- |
| `kimiUsage.displayModeWindow5h` | 5h 滚动窗口显示模式：`remaining` / `used` / `hidden` |
| `kimiUsage.displayModeMonthly` | 月度共享额度显示模式：`remaining` / `used` / `hidden` |
| `kimiUsage.pollIntervalMinutes` | 自动刷新间隔（分钟，默认 5） |
| `kimiUsage.statusBarIcon` | 状态栏图标（VSCode codicon，默认 `sparkle`） |
| `kimiUsage.apiBaseUrl` | API 基础地址（国内 `https://api.kimi.com`，海外 `https://api.kimi.ai`） |
| `kimiUsage.mockMode` | Mock 模式（默认 `false`，需先开启 `debugMode`） |
| `kimiUsage.debugMode` | 调试模式（默认 `false`，输出 API 请求与响应） |

## 开发与打包

```bash
npm install
npm run compile
# 按 F5 启动扩展调试

# 打包
npm install -g @vscode/vsce
vsce package
```

## API 说明

扩展调用 `GET {apiBaseUrl}/coding/v1/usages`，通过 `Authorization: Bearer <API Key>` 获取当前用量。

优先解析新版 `usages` 字段（`limit_5h` / `limit_month_total` / `limit_month_code`）与 `booster_wallet`（加油包余额）；当 `usages.limit_5h` 缺失时回退兼容旧版 `limits`。
