<div align="center">
  <img src="../assets/logo.svg" width="96" height="96" alt="Antigravity Prism Viewer Logo" />
  <h1>Antigravity Prism Viewer</h1>
  <p><strong>Google Antigravity（Desktop + <code>agy</code> CLI）纯光学界面与本地只读用量洞察插件</strong></p>
  <p>思考流光与冰霜输入框 · 底部四图标明暗自适应换色 · 全屏用量统计大盘 &amp; 53 周热力图 · 请求与缓存异常诊断 · 桌面像素伙伴 &amp; 圣诞雪橇 · <code>agy</code> CLI 状态栏</p>
  <p>
    <img src="https://img.shields.io/badge/Version-2.0.6-2563eb?style=flat-square" alt="Version 2.0.6" />
    <img src="https://img.shields.io/badge/Node.js-%3E%3D22.13-16a34a?style=flat-square" alt="Node.js >= 22.13" />
    <img src="https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux%20%7C%20agy%20CLI-1e293b?style=flat-square" alt="Platform" />
    <a href="../LICENSE"><img src="https://img.shields.io/badge/License-GPL--3.0-0f172a?style=flat-square" alt="GPL-3.0" /></a>
  </p>
  <p><a href="../README.md">English</a> | <strong>简体中文</strong></p>
  <p>
    <a href="#商业宣传片">商业宣传片</a> |
    <a href="#统计大盘与界面预览">统计大盘与界面预览</a> |
    <a href="#核心功能">核心功能</a> |
    <a href="#一键安装与卸载">一键安装与卸载</a> |
    <a href="#agy-cli-状态栏">agy CLI 状态栏</a> |
    <a href="#许可与致谢">许可与致谢</a>
  </p>
</div>

## 商业宣传片

<p align="center">
  <img src="../assets/screenshots/prism-demo.webp" width="100%" alt="Antigravity Prism Viewer v2.0.5 双极昼夜商业宣传片" />
</p>
<p align="center">
  <sub>动态预览（WebP 自动循环） · <a href="../assets/screenshots/prism.mp4">观看完整 720p 原画商业宣传片 · 配 Gemini Lyria 配乐与 Foley (prism.mp4)</a></sub>
</p>

> 仅修改 UI 展示与本地只读统计/缓存诊断，不施加任何模型或 Harness 约束：**0** `hooks.json`、**0** MCP Server、**0** 提示词/规则注入、**0** `app.asar` 补丁、**0** `state.vscdb` 写入。独立开源项目，与 Google LLC 无隶属关系。

---

## 统计大盘与界面预览

> 以下全部画面均为 **Antigravity + Prism Viewer v2.0.5 真实窗口最新实拍**（零概念渲染图）。

<table>
  <tr>
    <th width="50%">全屏光学用量统计大盘（全局洞察）</th>
    <th width="50%">53 周活跃热力图 &amp; 每日/每周活动统计</th>
  </tr>
  <tr>
    <td>
      <img src="../assets/screenshots/dashboard-overview.png" width="100%" alt="Antigravity Prism Viewer 全屏光学用量统计大盘（全局洞察）实拍" />
      <p>聚合 Desktop 与 <code>agy</code> CLI 本地只读记录，一屏掌握 5h/7d 共享额度池、5 格 KPI、5 维堆叠柱/折线趋势与模型均速/峰值 TPS 诊断。</p>
    </td>
    <td>
      <img src="../assets/screenshots/dashboard-activity.png" width="100%" alt="53 周活跃热力图与每日每周活动分布实拍" />
      <p>内置今日 24 小时活跃柱图、近 7 天分布与完整 <strong>53 周无缝活跃热力图</strong>，长期编码与推理节奏一目了然。</p>
    </td>
  </tr>
  <tr>
    <th>请求记录与缓存异常诊断</th>
    <th>底部四图标状态条 &amp; 5h/7d 配额悬停卡</th>
  </tr>
  <tr>
    <td>
      <img src="../assets/screenshots/dashboard-requests.png" width="100%" alt="请求记录与缓存异常诊断实拍" />
      <p>合并 Desktop 与 <code>agy</code> CLI 本地请求流水，支持无限滚动与按类型检索，自动标记缓存清零、骤降、未命中、压缩与报错。</p>
    </td>
    <td>
      <img src="../assets/screenshots/bottom-bar.png" width="100%" alt="底部四图标状态条与五小时及周配额悬停卡实拍" />
      <p>实时展示速率、缓存命中率、上下文占用与 5 小时额度；悬停展开 <strong>5h + 7 天周配额</strong> 与上下文详情卡，一键直达全屏统计大盘。</p>
    </td>
  </tr>
  <tr>
    <th>四项指标浅/深色对照自由换色</th>
    <th>四套深浅光学主题（实机切换预览）</th>
  </tr>
  <tr>
    <td>
      <img src="../assets/screenshots/color-customizer.png" width="100%" alt="四项自由换色（浅/深色对照）弹窗实拍" />
      <p>支持分别定制浅色与深色模式下的四项配色，内置 <code>PRISM / OCEAN / AMBER / MONO</code> 四套预设并随系统明暗切换瞬时同步。</p>
    </td>
    <td>
      <img src="../assets/screenshots/palettes.webp" width="100%" alt="四套深浅光学主题实机切换动态对比" />
      <p>真实窗口依次呈现 <strong>深空黑曜、暖炭玄岩、白昼冷晶、暖白画册</strong> 四套光学配色，浮层毛玻璃与底部四图标对比度自动联动。</p>
    </td>
  </tr>
  <tr>
    <th>桌面像素伙伴 &amp; 圣诞驯鹿雪橇（实拍动图）</th>
    <th>分区设置面板 &amp; 一键场景预设</th>
  </tr>
  <tr>
    <td>
      <img src="../assets/screenshots/companions.webp" width="100%" alt="桌面像素伙伴与圣诞驯鹿雪橇实拍动图" />
      <p>输入框屋顶实时呈现像素伙伴（4 主宠 + 3 迷你蟹，支持 7 层叠叠乐）、<strong>圣诞老人驯鹿雪橇 + 倒计时木牌 + 全屏飘雪</strong>与官方冰霜特效，空闲自动休眠至 0fps。</p>
    </td>
    <td>
      <img src="../assets/screenshots/settings-panel.png" width="100%" alt="Antigravity Prism Viewer 分区设置面板实拍" />
      <p>按「外观 / 交互 / 实用模块 / 配置与关于」清晰分区，支持 <strong>完整光效 / 专注编码 / 静默省电</strong> 一键切换，所有按需通道关闭即 0 内存开销。</p>
    </td>
  </tr>
</table>

---

## 核心功能

- **全屏光学用量统计大盘 &amp; 53 周热力图**：从底部四图标悬停卡一键进入全屏大盘，涵盖 **全局洞察 / 当前会话 / 每日与每周活动 / 模型用量 / 请求与缓存异常** 5 大视图；包含 5h/7d 共享配额池、5 格 KPI、5 维堆叠柱/折线趋势、模型均速/峰值 TPS 与 TTFT 诊断表、今日 24h 与近 7 天活动分布，以及 **53 周无缝活跃热力图**。
- **请求记录与缓存异常诊断**：只读解析 Desktop 与 `agy` CLI 的 `conversations/*.db`（`{ readOnly: true }` + `PRAGMA query_only=ON`），支持无限滚动分页、搜索过滤，自动识别 `Cleared / Dropped / Missed / Compaction / Errors` 并支持报错脱敏一键复制。
- **底部四图标状态条（明暗自适应）**：固定顺序 **Token → 缓存 → 上下文 → 5h 额度**；支持 `auto / full / compact / icons / minimal` 自适应密度、250ms 悬停详情卡（含 5h + 7d 共享额度池与当前会话上下文拆解），浅/深两套自定义配色随宿主日夜切换自动同步，无对比度错乱。
- **思考流光、冰霜特效与圣诞像素雪橇**：内置思考中底部输入框动态流光边框、还原官方输入框冰霜雪脊特效、可独立开关的像素驯鹿拉雪橇 + 圣诞倒计时木牌 + 全屏飘雪（Channel 18）、推理等级晶柱滑块、代码行内 Diff、侧栏大文件检视、分区重构设置面板，以及简体中文 / 繁體中文 / English 三语界面。
- **300Hz 热路径性能优化**：零外部 npm 依赖、按需多通道注入、统一 DOM 事件总线与 WebGL2/OffscreenCanvas 减负，默认保留毛玻璃与丝滑 GPU 合成动画。
- **`agy` CLI 状态栏**：终端底部实时展示 `Token | 缓存 | 上下文 | 5h &amp; 周额度`，支持简体中文 / 繁體中文 / English 三语。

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

详见 [docs/INSTALL_AGENT.md](./INSTALL_AGENT.md)。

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

本项目采用 **[GPL-3.0-only](../LICENSE)** 开源协议，完整版权与衍生声明见 [NOTICE](../NOTICE) 与 [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md)。

- 上游 Fork 基础：[RMvdesi/obsidian-prism](https://github.com/RMvdesi/obsidian-prism)（GPL-3.0）
- 功能融合与设计参考（MIT）：
  - [wycocoyu/agy-context-dashboard](https://github.com/wycocoyu/agy-context-dashboard)（底部四图标交互与 `agy` CLI 状态栏）
  - [WhiteBr1ck/agy-powertools](https://github.com/WhiteBr1ck/agy-powertools)（思考中输入框流光特效、本地只读 SQLite 解析、请求记录与缓存异常诊断）
  - [superzzz123/agy-prism-suite](https://github.com/superzzz123/agy-prism-suite)（全屏光学统计大盘视觉、53 周热力图与多维图表布局）
  - [Rehat98/Antigravity-Christmas](https://github.com/Rehat98/Antigravity-Christmas)（圣诞像素驯鹿雪橇、倒计时木牌与全屏飘雪特效）
