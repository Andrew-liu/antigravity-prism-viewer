# ADR-009: 退役宿主 UI 汉化通道（Ch4 `hostI18n` / Ch4.5 `swarmI18n`）

- **状态**：已采纳（经维护者明示批准）
- **背景**：Antigravity 官方客户端现已原生内置中文界面支持。继续在插件侧维护近 680 KB 的宿主 DOM 翻译词典（`vendor/host-i18n/*`）、OOPIF Swarm 子帧汉化管理器（`src/daemon/swarm-session-manager.mjs`）以及隔离世界外部汉化礼让/压制逻辑，不仅带来冗余注入开销与维护负担，还会与官方原生中文文案产生冲突。
- **决策**：
  1. 彻底退役并删除 Channel 4（`hostI18n`）与 Channel 4.5（`swarmI18n`），移除 `vendor/host-i18n/`、`src/channels/builders-i18n.cjs`、`src/daemon/swarm-session-manager.mjs` 以及 `hostLocalization` 配置项与设置页开关。
  2. 将上述 7 个退役文件加入 `src/platform/install-manifest.cjs` 的 `DEFAULT_OBSOLETE_PATHS`，确保旧版本升级时自动清理磁盘残留；在 `ui-runtime.js`、`ch1-templates.cjs` 与 `teardown.cjs` 中保留对历史 `__agPrismHostI18n` / `data-ag-prism-host-i18n` 残留的一键卸载清理。
  3. **保留插件自身三语能力（ADR-008）**：保留 `i18n-core.js` / `i18n-locales.js` 与 `language`（`auto / zh-CN / zh-TW / en`）用于插件自绘 UI（设置面板、统计大盘、底部四图标悬浮卡），并保留 `ui-runtime.js` / `effort-slider` 对官方原生中文界面的只读 DOM 兼容识别。
  4. 同步更新 `test/gates/bundle-budget.test.mjs` 移除已退役的 `hostI18n`/`swarmI18n` 强制注册断言，并从 `test/gates/architecture-fitness.test.mjs` 的 `LEGACY_MONOLITH_RATCHET` 移除对应 2 条已删文件记录（只收紧不放宽）。
- **守护门禁**：[`test/gates/bundle-budget.test.mjs`](../../test/gates/bundle-budget.test.mjs)、[`test/gates/architecture-fitness.test.mjs`](../../test/gates/architecture-fitness.test.mjs)、[`test/gates/i18n-and-version-sync.test.mjs`](../../test/gates/i18n-and-version-sync.test.mjs)
