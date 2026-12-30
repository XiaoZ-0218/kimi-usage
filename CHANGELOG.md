# Changelog

## [Unreleased]

## [0.10.0] - 2026-12-30

### Changed
- 适配 Kimi Code 新版 `/coding/v1/usages` 响应（取消周限额、改为月度共享额度池）：
  - 优先解析新版 `usages.limit_5h` / `usages.limit_month_total` / `usages.limit_month_code`（`used_ratio` 比例），5h 缺失时回退兼容旧版 `limits`，不再读取已失效的旧版 `usage` 字段。
  - 状态栏与 Tooltip 从「本周额度」更新为「月度共享额度」（状态栏前缀 `月<倒计时>`，如 `月14d 74%`）。
  - Tooltip 卡片对齐官网样式（已使用视角，自适应深浅色主题）：上方展示「总使用量」圆角分段 SVG 进度条（`Kimi` / `Code` 分段留白 + 对应圆角方块图例），下方展示「Code 用量限额 · 5 小时用量」，倒计时格式为 `14d 19h 27min后重置`。
  - 配置项 `kimiUsage.displayModeWeekly` / `kimiUsage.mockWeeklyRemaining` 重命名为 `kimiUsage.displayModeMonthly` / `kimiUsage.mockMonthlyRemaining`（默认 `74`）。
  - 补充海外 API 地址说明（`https://api.kimi.ai`），并同步更新 `welcome.ts`、`README.md` 与 `AGENTS.md`。

### Added
- 解析并支持展示 `booster_wallet` 加油包状态与余额（仅在已开启或余额大于 0 时于 Tooltip 中展示）。

### Fixed
- 修复 `statusBar.ts` 中 `renderCard` 硬编码引用 `window5h.label` 的问题，并清理未使用的 `pctText` / `formatResetTime` 函数。
- 对 `apiBaseUrl` 自动去除末尾多余斜杠，避免拼接出 `//coding/v1/usages`。

## [0.9.1] - 2026-07-28

### Changed
- 状态栏点击行为调整：已配置 API Key 时点击状态栏从「打开设置页」改为「立即刷新用量」；未配置时仍为点击设置 API Key。
- tooltip 布局调整：实时并发信息移至分隔线上方，底部新增「点击状态栏立即刷新」备注。

### Removed
- 移除 tooltip 内所有可点击按钮（刷新 / 设置 API Key / 打开控制台的 command 链接）。

## [0.9.0] - 2026-07-27

### Changed
- 状态栏文本改为紧凑倒计时替代固定前缀：
  - `5h <百分比>` → `<倒计时> <百分比>`（如 `3h 80%` / `45m 80%`）
  - `本周 <百分比>` → `周<倒计时> <百分比>`（如 `周3d 60%` / `周5h 60%` / `周30m 60%`）
  - 倒计时始终只显示最大粒度的单一单位，避免状态栏过于拥挤；tooltip 仍展示详细倒计时（如 `2d 5h 12m 后重置`）。

### Removed
- 彻底移除赠送额度相关代码与配置（该字段已不再使用）：
  - 删除 `UsageSnapshot` 中的 `bonusRemaining` / `bonusLimit` 字段。
  - 删除配置项 `kimiUsage.displayModeBonus` 与 `kimiUsage.mockBonusRemaining`。
  - 状态栏文本与 tooltip 不再渲染赠送额度卡片。
  - 旧 `settings.json` 中的 `*Bonus*` 配置将被忽略，请手动清理。

### Changed
- 状态栏文本改为动态拼接：当某项被设为 `hidden` 时自动跳过该项及其前后的 `·` 分隔符；颜色/背景色在原项隐藏时回退到另一可见项。
- **完全迁移**：彻底移除赠送额度旧配置项 `kimiUsage.displayModeMonthly` 与 `kimiUsage.mockMonthlyRemaining`，代码 fallback 也已删除。
  - 仅使用 `kimiUsage.displayModeBonus` 与 `kimiUsage.mockBonusRemaining`。
  - 用户旧 settings.json 中的 `*Monthly*` 配置将被忽略，请手动改名为 `*Bonus*`（VSCode 会保留未知 key）。
- **统一 Mock 与调试系列配置项格式**：所有 mock/debug 配置项统一加粗大标题（`**Mock 模式 · xxx**` / `**调试模式**`）风格，并统一追加「需先开启 `#kimiUsage.debugMode#` 才生效」提示。
  - `debugMode` 新增 `tags: ["experimental"]`，与 mock 系列对齐。
- 重命名赠送额度相关配置项，统一为"赠送"语义。
  - `kimiUsage.displayModeMonthly` → `kimiUsage.displayModeBonus`。
  - `kimiUsage.mockMonthlyRemaining` → `kimiUsage.mockBonusRemaining`。
- 精简设置页布局：常用显示/网络设置保持在上半部分，Mock 与调试相关设置整体下移并标记为实验性。
  - 所有配置项添加 `order` 字段，按 `显示模式 → 状态栏/轮询/API → Mock → 调试` 的顺序排列。
  - `mockMode` 与所有 `mock*` 系列设置新增 `tags: ["experimental"]` 并改为 `markdownDescription`，明确标注「需先开启 `kimiUsage.debugMode` 才生效」。
  - `debugMode` 描述同步更新，提示可使用「Kimi Usage: 打开 Kimi 调试输出」命令查看日志。

## [0.8.5] - 2026-07-23

### Fixed
- 修复「打开 Kimi 用量设置」命令无法跳转到设置页的问题（扩展 ID 格式错误）

## [0.8.4] - 2026-07-23

### Changed
- 调整扩展商店分类：`Other + Visualization` → `AI + Data Science + Other`，更贴合 Kimi AI 工具和用量监控的实际定位。

## [0.8.3] - 2026-07-23

### Changed
- 全面更换扩展品牌视觉：采用月兔 + 新月设计作为统一 Logo / Icon。
  - `icon.png`：128×128 透明底月兔图标，用于扩展市场、欢迎页与面板。
  - `logo.png`：512×512 透明底品牌图（月兔 + Kimi 字标），用于 README。
  - `icon-source.png`：512×512 高清图标源文件。
- 所有品牌图统一为透明底、正方形构图、10% 留白，去除大块黑底与多余边距。
- 欢迎页头部图标适配透明底（72px、`object-fit: contain`），随编辑器主题底色自然融合。
- README 顶部展示品牌 Logo。

### Added
- 新增 `scripts/process_icons.py`，可从设计源图一键重新生成统一风格的 icon / logo。

### Test

- 再次测试自动发布release，并自动发布vscode

## [0.8.2] - 2026-07-23

### Changed
- 全面更换扩展品牌视觉：采用月兔 + 新月设计作为统一 Logo / Icon。
  - `icon.png`：128×128 透明底月兔图标，用于扩展市场、欢迎页与面板。
  - `logo.png`：512×512 透明底品牌图（月兔 + Kimi 字标），用于 README。
  - `icon-source.png`：512×512 高清图标源文件。
- 所有品牌图统一为透明底、正方形构图、10% 留白，去除大块黑底与多余边距。
- 欢迎页头部图标适配透明底（72px、`object-fit: contain`），随编辑器主题底色自然融合。
- README 顶部展示品牌 Logo。

### Added
- 新增 `scripts/process_icons.py`，可从设计源图一键重新生成统一风格的 icon / logo。

### Test

- 测试自动发布release，并自动发布vscode

## [0.8.1] - 2026-07-23

### Changed
- 全面更换扩展品牌视觉：采用月兔 + 新月设计作为统一 Logo / Icon。
  - `icon.png`：128×128 透明底月兔图标，用于扩展市场、欢迎页与面板。
  - `logo.png`：512×512 透明底品牌图（月兔 + Kimi 字标），用于 README。
  - `icon-source.png`：512×512 高清图标源文件。
- 所有品牌图统一为透明底、正方形构图、10% 留白，去除大块黑底与多余边距。
- 欢迎页头部图标适配透明底（72px、`object-fit: contain`），随编辑器主题底色自然融合。
- README 顶部展示品牌 Logo。

### Added
- 新增 `scripts/process_icons.py`，可从设计源图一键重新生成统一风格的 icon / logo。

### Test

- 测试release自动发布vscode


## [0.8.0] - 2026-07-23

### Changed
- 全面更换扩展品牌视觉：采用月兔 + 新月设计作为统一 Logo / Icon。
  - `icon.png`：128×128 透明底月兔图标，用于扩展市场、欢迎页与面板。
  - `logo.png`：512×512 透明底品牌图（月兔 + Kimi 字标），用于 README。
  - `icon-source.png`：512×512 高清图标源文件。
- 所有品牌图统一为透明底、正方形构图、10% 留白，去除大块黑底与多余边距。
- 欢迎页头部图标适配透明底（72px、`object-fit: contain`），随编辑器主题底色自然融合。
- README 顶部展示品牌 Logo。

### Added
- 新增 `scripts/process_icons.py`，可从设计源图一键重新生成统一风格的 icon / logo。

## [0.7.0] - 2026-07-10

### Removed
- 删除局域网用量看板功能。
  - 移除 `src/dashboard.ts` 与 `src/dashboardServer.ts`。
  - 移除命令 `kimiUsage.openDashboard`、`kimiUsage.startDashboard`、`kimiUsage.stopDashboard`。
  - 移除配置项 `kimiUsage.dashboardPort` 与 `kimiUsage.dashboardAutoStart`。
  - 状态栏 tooltip 不再显示看板相关快捷入口。

## [0.6.0] - 2026-07-03

### Added
- 支持分别设置每个额度显示剩余量或已使用量百分比。
  - 新增配置项 `kimiUsage.displayModeWindow5h`、`kimiUsage.displayModeWeekly`、`kimiUsage.displayModeMonthly`。
  - 状态栏百分比、tooltip 文字、局域网看板进度条与颜色均会同步切换。
- 局域网看板现在会根据显示模式动态渲染进度条颜色：已使用百分比越高越红，剩余百分比越低越红。

### Changed
- 局域网用量看板默认关闭（`kimiUsage.dashboardAutoStart` 默认值改为 `false`）。
- 统一显示模式配置项前缀，使 VSCode 设置界面按字母排序时三个模式选项聚合在一起。
- 优化赠送额度相关文案。

### Fixed
- 修复多窗口或多进程同时启动看板时的 `EADDRINUSE` 端口冲突问题：启动前自动探测空闲端口并切换。
- 避免当前实例看板已在运行时重复启动。

## [0.5.0] - 2026-06-24

### Added
- 新增局域网用量看板，同一局域网内的手机/浏览器可通过 HTTP 访问实时用量。
- 新增 `kimiUsage.openDashboard`、`kimiUsage.startDashboard`、`kimiUsage.stopDashboard` 命令。
- 新增配置项 `kimiUsage.dashboardPort`（默认 6789）与 `kimiUsage.dashboardAutoStart`（默认 true）。
- 状态栏 tooltip 增加「打开局域网看板」快捷入口。

## [0.4.1] - 2026-06-18

### Changed
- 状态栏并发显示简化为纯数值，并发数 ≤ 1 时状态栏隐藏该信息。

### Fixed
- tooltip 中仍保留并发数显示，避免悬停时信息缺失。

## [0.4.0] - 2026-06-17

### Added
- 状态栏点击现在打开 Kimi 用量设置页面，行为与其他扩展一致。
- 新增 `kimiUsage.openSettings` 命令，可在命令面板快速打开设置。
- 在状态栏文本和 tooltip 中显示 API 返回的实时并发数量（`parallel.details` 长度 / `parallel.limit` 上限）。

## [0.3.0] - 2026-06-16

### Added
- 新增安装欢迎页面，首次安装自动弹出，包含快速开始、功能概览、配置说明和安全提示。
- 注册 `kimiUsage.showWelcome` 命令，支持命令面板手动打开欢迎页。

## [0.2.0] - 2026-06-15

### Added
- 添加扩展图标。
- 补充 `repository` 字段与 `CHANGELOG.md`。

### Fixed
- 修正默认状态栏图标：`sparkle` → `sparkles`。
