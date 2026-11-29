# ADR-008: 纯 UI 与统计定位、三语一等公民及跨平台脚本一键安装

- **状态**: Accepted（2026-11-29，维护者明确批准）
- **背景**: 衍生仓库 `antigravity-prism-viewer` v2.0.0 聚焦于光学 UI 美化与多维用量/缓存统计，明确不引入影响模型推理或 Harness 的约束，同时消除 9 语种词典膨胀与 C#/Swift 原生安装器的多端配置漂移。
- **决策**:
  1. **纯 UI 与统计边界**：移除思考转译（Ch5）、新建会话 Studio 首页（Ch12）、Beta 内容（Ch3 Chat 模式、Ch7 壁纸、Ch11 提示词续写、Beta 更新通道）、3D 元素周期表（Ch8）与右键 `/btw` 快捷指令（Ch16）；严禁引入 `hooks.json`、MCP 工具注入或 `rules/AGENTS.md` 干预；
  2. **三语一等公民**：全仓精简为 `zh-CN` / `zh-TW` / `en` 三语（`en` 严格 0 汉字，历史 `yue` 自动迁移至 `zh-CN`），同步精简 `i18n-core.js`、`i18n-locales.js`、Omni 检视台与宿主本地化词库；
  3. **零编译一键安装 + `agy` CLI**：移除 `installer/`（C#/Swift 原生安装器与 Watcher）及 `scripts/build-{installer,macos,linux,common}.mjs`，统一改用零依赖跨平台脚本 `install.ps1` / `install.sh` + `tools/install-plugin.cjs` + `docs/INSTALL_AGENT.md`，一站式安装桌面插件与 `cli/statusline.mjs`（`agy` CLI 官方状态栏）。
- **守卫门禁**: [`test/gates/i18n-and-version-sync.test.mjs`](../../test/gates/i18n-and-version-sync.test.mjs)、[`test/gates/bundle-budget.test.mjs`](../../test/gates/bundle-budget.test.mjs)、[`test/gates/security-redteam.test.mjs`](../../test/gates/security-redteam.test.mjs) 与 [`test/gates/repo-hygiene.test.mjs`](../../test/gates/repo-hygiene.test.mjs) 同步对齐新基线。
