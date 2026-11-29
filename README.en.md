<div align="center">
  <img src="assets/logo.svg" width="84" height="84" alt="Antigravity Prism Viewer Logo" />
  <h1>Antigravity Prism Viewer</h1>
  <p><strong>Pure Optical UI &amp; Local Read-Only Usage Analytics Suite for Google Antigravity (Desktop + <code>agy</code> CLI)</strong></p>
  <p>Thinking Beam Composer · Light/Dark Adaptive 4-Icon Telemetry Bar · Fullscreen Dashboard &amp; 52-Week Heatmap · Request &amp; Cache Anomalies · Pixel Companions · <code>agy</code> CLI Statusline</p>
  <p>
    <img src="https://img.shields.io/badge/Version-2.0.0-2563eb?style=flat-square" alt="Version 2.0.0" />
    <img src="https://img.shields.io/badge/Node.js-%3E%3D22.13-16a34a?style=flat-square" alt="Node.js >= 22.13" />
    <img src="https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux%20%7C%20agy%20CLI-1e293b?style=flat-square" alt="Platform" />
    <a href="./LICENSE"><img src="https://img.shields.io/badge/License-GPL--3.0-0f172a?style=flat-square" alt="GPL-3.0" /></a>
  </p>
  <p><a href="./README.md">简体中文</a> | <strong>English</strong></p>
  <p>
    <a href="#live-demo">Live Demo</a> |
    <a href="#dashboard--visual-preview">Dashboard &amp; Preview</a> |
    <a href="#core-features">Core Features</a> |
    <a href="#one-click-install--uninstall">One-Click Install</a> |
    <a href="#agy-cli-statusline">agy CLI Statusline</a> |
    <a href="#license--credits">License &amp; Credits</a>
  </p>
</div>

## Live Demo

<p align="center">
  <img src="assets/screenshots/prism-demo.webp" width="100%" alt="Antigravity Prism Viewer live optical UI, thinking beam composer, and dashboard demo" />
</p>
<p align="center">
  <sub>Auto-playing WebP preview · <a href="./assets/screenshots/prism.mp4">Watch full 720p 30fps HD video (prism.mp4)</a></sub>
</p>

> Strictly UI presentation and local read-only usage/cache analytics — **zero** model or harness constraints: **0** `hooks.json`, **0** MCP servers, **0** prompt/rules injections, **0** `app.asar` patches, and **0** writes to `state.vscdb`. Independent open-source project, not affiliated with or endorsed by Google LLC.

---

## Dashboard &amp; Visual Preview

<p align="center">
  <img src="assets/screenshots/dashboard-overview.png" width="100%" alt="Antigravity Prism Viewer Fullscreen Optical Usage Dashboard (Overview)" />
</p>
<p align="center">
  <sub><strong>Fullscreen Optical Usage Dashboard</strong>: merges Desktop and <code>agy</code> CLI local read-only logs into one view — 5h/7d shared quota pools, 5-slot KPI summary, 5-dimension stacked bar/line trends, and model Avg/Peak TPS diagnostics.</sub>
</p>

<table>
  <tr>
    <th width="50%">52-Week Activity Heatmap &amp; Daily/Weekly Trends</th>
    <th width="50%">Request Log &amp; Cache Anomaly Diagnostics</th>
  </tr>
  <tr>
    <td>
      <img src="assets/screenshots/dashboard-activity.png" width="100%" alt="52-week activity heatmap and 24h/7d breakdown" />
      <p>Includes Today 24h hourly bars, 7-day activity breakdown, and a gapless <strong>52-week (53-week grid) activity heatmap</strong> for long-term usage visibility.</p>
    </td>
    <td>
      <img src="assets/screenshots/dashboard-requests.png" width="100%" alt="Request log and cache anomaly diagnostics" />
      <p>Merges Desktop and <code>agy</code> CLI request streams with infinite scroll and filters, flagging cache <code>Cleared / Dropped / Missed / Compaction</code> and redacted errors.</p>
    </td>
  </tr>
  <tr>
    <th>4-Icon Bottom Telemetry Bar (Token · Cache · Context · 5h Quota)</th>
    <th>Light &amp; Dark Adaptive 4-Icon Color Settings</th>
  </tr>
  <tr>
    <td>
      <img src="assets/screenshots/bottom-bar.png" width="100%" alt="4-icon bottom telemetry bar" />
      <p>Right-aligned live pills for throughput, cache hit rate, context fill, and 5h quota with 250ms hover breakdown cards and automatic contrast sync across Light/Dark themes.</p>
    </td>
    <td>
      <img src="assets/screenshots/color-customizer.png" width="100%" alt="Light and dark 4-icon color customizer" />
      <p>Integrated inside the redesigned Settings panel with independent Light/Dark palettes, 4 presets, and instant sync whenever host light/dark mode switches.</p>
    </td>
  </tr>
  <tr>
    <th>Four Optical Themes</th>
    <th>Desktop Pixel Companions (7-Tier Totem Stack)</th>
  </tr>
  <tr>
    <td>
      <img src="assets/screenshots/palettes.webp" width="100%" alt="Four dark and daylight optical themes" />
      <p>Obsidian Dark, Warm Charcoal, Daylight Crystal, and Warm Alabaster palettes paired with an animated thinking-beam composer glow.</p>
    </td>
    <td>
      <img src="assets/screenshots/companions.webp" width="100%" alt="Desktop pixel companions" />
      <p>Lightweight pixel companions above the composer supporting pixel-snug 7-tier stacking (4 mains + 3 mini crabs), 0fps idle sleep, and one-click toggle in settings.</p>
    </td>
  </tr>
</table>

---

## Core Features

- **Fullscreen Optical Dashboard &amp; 52-Week Heatmap**: Launch directly from any bottom telemetry hover card across 5 tabs (**Overview / Current Session / Daily &amp; Weekly Activity / Model Usage / Requests &amp; Cache Anomalies**) featuring 5h/7d shared quota pools, 5-slot KPIs, 5-dimension stacked bar/line trends, model Avg/Peak TPS &amp; TTFT diagnostics, 24h/7d distributions, and a **52-week (53-week grid) gapless heatmap**.
- **Request Log &amp; Cache Anomalies**: Strictly read-only scanning of Desktop &amp; `agy` CLI `conversations/*.db` (`{ readOnly: true }` + `PRAGMA query_only=ON`) with infinite scrolling, search/type filtering, automatic `Cleared / Dropped / Missed / Compaction / Errors` detection, and one-click redacted error copy.
- **Light/Dark Adaptive 4-Icon Telemetry Bar**: Fixed order **Token → Cache → Context → 5h Quota** with `auto / full / compact / icons / minimal` density, 250ms hover breakdown cards (including current-session context category split), and instant contrast/color sync on Light/Dark switches.
- **Thinking Beam &amp; Optical Workbench**: Animated thinking-state composer beam glow, reasoning effort crystal slider, inline code diff cards, side-pane viewer, categorized Settings panel, and trilingual UI (`en / zh-CN / zh-TW`).
- **300Hz Hot-Path Performance**: Zero runtime npm dependencies, on-demand multi-channel injection, unified DOM event bus, and GPU-composited animations with full frosted-glass fidelity.
- **`agy` CLI Statusline**: Terminal statusline in `en / zh-CN / zh-TW` showing `Token | Cache | Context | 5h &amp; Weekly Quota`.

---

## One-Click Install &amp; Uninstall

> Requires **Node.js >= 22.13** (Node 24 LTS recommended for built-in `node:sqlite`). Zero runtime npm dependencies and zero unsigned binaries.

### Windows (PowerShell)

```powershell
# Remote one-click install
irm https://raw.githubusercontent.com/Andrew-liu/antigravity-prism-viewer/main/install.ps1 | iex

# Local clone install / full uninstall
.\install.ps1
.\install.ps1 -Mode Uninstall --purge-data
```

### macOS / Linux / WSL2

```bash
# Remote one-click install
curl -fsSL https://raw.githubusercontent.com/Andrew-liu/antigravity-prism-viewer/main/install.sh | sh

# Local clone install / full uninstall
sh ./install.sh
sh ./install.sh --uninstall --purge-data
```

### One-Sentence AI Agent Install

Tell Antigravity / Claude Code / Codex:

> Read and follow `docs/INSTALL_AGENT.md` to install Antigravity Prism Viewer for me.

See [docs/INSTALL_AGENT.md](./docs/INSTALL_AGENT.md).

### Direct Node CLI (Optional)

```bash
node tools/install-plugin.cjs --install            # Install Desktop plugin + agy CLI statusline
node tools/install-plugin.cjs --install --no-cli   # Install Desktop plugin only
node tools/install-plugin.cjs --status             # Inspect install & daemon status
node tools/install-plugin.cjs --uninstall          # Clean uninstall (reverts shortcuts & CLI statusLine)
```

---

## `agy` CLI Statusline

The installer updates ONLY the `statusLine` entry in `~/.gemini/antigravity-cli/settings.json` (never touching hooks, rules, or MCP servers). Uninstalling removes only the managed entry and preserves custom user statuslines.

```bash
# Preview terminal statusline (en / zh-CN / zh-TW)
node cli/statusline.mjs --preview --language en
```

---

## License &amp; Credits

Licensed under **[GPL-3.0-only](./LICENSE)**. Full attribution notices are preserved in [NOTICE](./NOTICE) and [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).

- Upstream Fork Base: [RMvdesi/obsidian-prism](https://github.com/RMvdesi/obsidian-prism) (GPL-3.0)
- MIT-Licensed Inspirations &amp; Ported Features:
  - [wycocoyu/agy-context-dashboard](https://github.com/wycocoyu/agy-context-dashboard) (4-icon telemetry interaction &amp; `agy` CLI statusline)
  - [WhiteBr1ck/agy-powertools](https://github.com/WhiteBr1ck/agy-powertools) (thinking-beam composer glow, read-only SQLite analytics, request log &amp; cache anomaly diagnostics)
  - [superzzz123/agy-prism-suite](https://github.com/superzzz123/agy-prism-suite) (fullscreen optical dashboard layout, 52-week heatmap &amp; multi-dimensional charts)
