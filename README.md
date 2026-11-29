<div align="center">
  <img src="assets/logo.svg" width="84" height="84" alt="Antigravity Prism Viewer Logo" />
  <h1>Antigravity Prism Viewer</h1>
  <p><strong>Google Antigravity（Desktop + <code>agy</code> CLI）纯光学界面与本地只读用量洞察插件</strong></p>
  <p>四套光学配色 · 底部四图标浅/深对照自由换色 · 全屏用量统计大盘 · 右侧四视图 · 请求记录与缓存异常诊断 · <code>agy</code> CLI 状态栏</p>
  <p>
    <img src="https://img.shields.io/badge/Version-2.0.0-2563eb?style=flat-square" alt="Version 2.0.0" />
    <img src="https://img.shields.io/badge/Node.js-%3E%3D22.13-16a34a?style=flat-square" alt="Node.js >= 22.13" />
    <img src="https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux%20%7C%20agy%20CLI-1e293b?style=flat-square" alt="Platform" />
    <a href="./LICENSE"><img src="https://img.shields.io/badge/License-GPL--3.0-0f172a?style=flat-square" alt="GPL-3.0" /></a>
  </p>
  <p><strong>简体中文</strong> | <a href="./README.en.md">English</a></p>
  <p>
    <a href="#界面预览">界面预览</a> |
    <a href="#核心功能">核心功能</a> |
    <a href="#一键安装与卸载">一键安装与卸载</a> |
    <a href="#agy-cli-状态栏">agy CLI 状态栏</a> |
    <a href="#许可与致谢">许可与致谢</a>
  </p>
</div>

<p align="center">
  <img src="assets/screenshots/dashboard-overview.png" width="100%" alt="Antigravity Prism Viewer 全屏光学用量统计大盘" />
</p>

> 仅修改 UI 展示与本地只读统计/缓存诊断，不施加任何模型或 Harness 约束：**0** `hooks.json`、**0** MCP Server、**0** 提示词/规则注入、**0** `app.asar` 补丁、**0** `state.vscdb` 写入。独立开源项目，与 Google LLC 无隶属关系。

---

## 界面预览

<table>
  <tr>
    <th width="50%">底部四图标状态条（Token · 缓存 · 上下文 · 5h 额度）</th>
    <th width="50%">四项浅/深模式对照自由换色</th>
  </tr>
  <tr>
    <td>
      <img src="assets/screenshots/bottom-bar.png" width="100%" alt="底部四图标状态条" />
      <p>固定顺序实时显示 Token 速率、缓存命中率、上下文占用与 5 小时额度，支持悬停详情卡与多档自适应密度。</p>
    </td>
    <td>
      <img src="assets/screenshots/color-customizer.png" width="100%" alt="四项浅深对照自由换色" />
      <p>独立自定义浅色与深色模式下的四项配色，内置浅/深对照预览与 4 套主题预设，与设置页双向实时同步。</p>
    </td>
  </tr>
  <tr>
    <th>请求记录与缓存异常诊断</th>
    <th>右侧常驻统计侧栏（4 视图）</th>
  </tr>
  <tr>
    <td>
      <img src="assets/screenshots/dashboard-requests.png" width="100%" alt="请求记录与缓存异常诊断" />
      <p>合并 Desktop 与 <code>agy</code> CLI 本地记录，逐请求展示耗时/命中率/报错并自动标记缓存清零、骤降、未命中与压缩。</p>
    </td>
    <td>
      <img src="assets/screenshots/sidebar-views.png" width="100%" alt="右侧常驻统计侧栏" />
      <p>对话旁快速切换「当前会话 / 全局洞察 / 活动趋势 / 模型用量」，实时拆解系统提示词、工具与消息上下文占比。</p>
    </td>
  </tr>
  <tr>
    <th>四套深浅光学配色</th>
    <th>桌面像素伙伴</th>
  </tr>
  <tr>
    <td>
      <img src="assets/screenshots/palettes.webp" width="100%" alt="四套深浅光学配色" />
      <p>深空黑曜、暖炭玄岩、白昼冷晶、暖白画册四套配色，支持随系统明暗自动切换。</p>
    </td>
    <td>
      <img src="assets/screenshots/companions.webp" width="100%" alt="桌面像素伙伴" />
      <p>输入框上方的轻量化像素伙伴，空闲自动休眠至 0fps，可在设置中随时关闭。</p>
    </td>
  </tr>
</table>

---

## 核心功能

- **底部四图标状态条**：固定顺序 **Token → 缓存 → 上下文 → 五小时额度**；支持 `auto / full / compact / icons / minimal` 密度、250ms 悬停详情卡及**浅/深模式独立四项换色**。
- **全屏光学用量大盘**：5 小时 / 7 天共享配额池、5 格 KPI 总览、5 维堆叠柱/折线趋势图、模型均速/峰值 TPS 与 TTFT 诊断表、53 周无缝活跃热力图。
- **右侧常驻 4 视图**：当前会话（含上下文分类拆解）、全局洞察、每日/每周活动、模型用量。
- **请求记录与缓存异常**：只读解析 Desktop 与 `agy` CLI 的 `conversations/*.db`（`{ readOnly: true }` + `PRAGMA query_only=ON`），自动识别 `Cleared / Dropped / Missed / Compaction / Errors` 并支持报错脱敏一键复制。
- **`agy` CLI 状态栏**：终端底部实时展示 `Token | 缓存 | 上下文 | 5h & 周额度`，支持简体中文 / 繁體中文 / English 三语。
- **原生光学工作台**：内置推理等级滑块、代码行内 Diff、侧栏大文件检视与简体中文 / 繁體中文 / English 三语界面。

---

## 一键安装与卸载

> 环境要求：**Node.js >= 22.13**（推荐 Node 24 LTS，内置 `node:sqlite`），零外部运行期依赖、零未签名二进制。

### Windows（PowerShell）

```powershell
# 远端一键安装
irm https://raw.githubusercontent.com/Andrew-liu/antigravity-prism-viewer/main/install.ps1 | iex

# 本地仓库一键安装 / 彻底卸载
.\install.ps1
.\install.ps1 -Mode Uninstall --purge-data
```

### macOS / Linux / WSL2

```bash
# 远端一键安装
curl -fsSL https://raw.githubusercontent.com/Andrew-liu/antigravity-prism-viewer/main/install.sh | sh

# 本地仓库一键安装 / 彻底卸载
sh ./install.sh
sh ./install.sh --uninstall --purge-data
```

### AI Agent 一句话自动安装

直接对 Antigravity / Claude Code / Codex 说：

> 请阅读并按 `docs/INSTALL_AGENT.md` 为我安装 Antigravity Prism Viewer。

详见 [docs/INSTALL_AGENT.md](./docs/INSTALL_AGENT.md)。

### 手动命令（可选）

```bash
node tools/install-plugin.cjs --install            # 安装桌面端插件 + agy CLI 状态栏
node tools/install-plugin.cjs --install --no-cli   # 仅安装桌面端插件
node tools/install-plugin.cjs --status             # 查看安装与守护进程状态
node tools/install-plugin.cjs --uninstall          # 卸载并还原快捷方式与 CLI 状态栏
```

---

## `agy` CLI 状态栏

安装脚本会自动写入 `~/.gemini/antigravity-cli/settings.json` 中的 `statusLine`（不触碰任何其他配置、hooks 或 MCP）。卸载时仅移除受管条目，不影响用户自定义状态栏。

```bash
# 预览终端状态栏效果（支持 zh-CN / zh-TW / en）
node cli/statusline.mjs --preview --language zh-CN
```

---

## 许可与致谢

本项目采用 **[GPL-3.0-only](./LICENSE)** 开源协议，完整版权与衍生声明见 [NOTICE](./NOTICE) 与 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)。

- 上游 Fork 基础：[RMvdesi/obsidian-prism](https://github.com/RMvdesi/obsidian-prism)（GPL-3.0）
- 功能融合与设计参考（MIT）：
  - [wycocoyu/agy-context-dashboard](https://github.com/wycocoyu/agy-context-dashboard)（底部四图标交互、四视图与 `agy` CLI 状态栏）
  - [WhiteBr1ck/agy-powertools](https://github.com/WhiteBr1ck/agy-powertools)（本地只读 SQLite 解析、请求记录与缓存异常诊断）
  - [superzzz123/agy-prism-suite](https://github.com/superzzz123/agy-prism-suite)（全屏光学大盘视觉与多维图表布局）
