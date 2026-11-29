<div align="center">
  <img src="assets/logo.svg" width="84" height="84" alt="Antigravity Prism Viewer Logo" />
  <h1>Antigravity Prism Viewer</h1>
  <p><strong>Pure Optical UI & Local Read-Only Usage Analytics Suite for Google Antigravity (Desktop + <code>agy</code> CLI)</strong></p>
  <p>Four Optical Themes · Recolorable 4-Icon Telemetry Bar · Fullscreen Usage Dashboard · 4 Sidebar Views · Request Log & Cache Anomalies · <code>agy</code> CLI Statusline</p>
  <p>
    <img src="https://img.shields.io/badge/Version-2.0.0-2563eb?style=flat-square" alt="Version 2.0.0" />
    <img src="https://img.shields.io/badge/Node.js-%3E%3D22.13-16a34a?style=flat-square" alt="Node.js >= 22.13" />
    <img src="https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux%20%7C%20agy%20CLI-1e293b?style=flat-square" alt="Platform" />
    <a href="./LICENSE"><img src="https://img.shields.io/badge/License-GPL--3.0-0f172a?style=flat-square" alt="GPL-3.0" /></a>
  </p>
  <p><a href="./README.md">简体中文</a> | <strong>English</strong></p>
  <p>
    <a href="#visual-preview">Visual Preview</a> |
    <a href="#core-features">Core Features</a> |
    <a href="#one-click-install--uninstall">One-Click Install</a> |
    <a href="#agy-cli-statusline">agy CLI Statusline</a> |
    <a href="#license--credits">License & Credits</a>
  </p>
</div>

<p align="center">
  <img src="assets/screenshots/dashboard-overview.png" width="100%" alt="Antigravity Prism Viewer Fullscreen Optical Usage Dashboard" />
</p>

> Strictly UI presentation and local read-only usage/cache analytics — **zero** model or harness constraints: **0** `hooks.json`, **0** MCP servers, **0** prompt/rules injections, **0** `app.asar` patches, and **0** writes to `state.vscdb`. Independent open-source project, not affiliated with or endorsed by Google LLC.

---

## Visual Preview

<table>
  <tr>
    <th width="50%">4-Icon Bottom Telemetry Bar (Token · Cache · Context · 5h Quota)</th>
    <th width="50%">Side-by-Side Light & Dark 4-Icon Color Customizer</th>
  </tr>
  <tr>
    <td>
      <img src="assets/screenshots/bottom-bar.png" width="100%" alt="4-icon bottom telemetry bar" />
      <p>Fixed left-to-right telemetry strip showing token throughput, cache hit rate, context fill, and 5h quota with hover breakdown cards and adaptive density.</p>
    </td>
    <td>
      <img src="assets/screenshots/color-customizer.png" width="100%" alt="Light and dark 4-icon color customizer" />
      <p>Customize all 4 item colors independently for Light and Dark modes with side-by-side preview, 4 presets, and bidirectional sync with Prism Settings.</p>
    </td>
  </tr>
  <tr>
    <th>Request Log & Cache Anomaly Diagnostics</th>
    <th>Right-Sidebar 4-View Analytics Drawer</th>
  </tr>
  <tr>
    <td>
      <img src="assets/screenshots/dashboard-requests.png" width="100%" alt="Request log and cache anomaly diagnostics" />
      <p>Merges Desktop and <code>agy</code> CLI local records, highlighting per-request latency, hit rate, redacted errors, and cache <code>Cleared / Dropped / Missed / Compaction</code> events.</p>
    </td>
    <td>
      <img src="assets/screenshots/sidebar-views.png" width="100%" alt="Right-sidebar 4-view analytics drawer" />
      <p>Switch between Current Session (with context category breakdown), Global Insights, Daily/Weekly Activity, and Model Usage right alongside your chat.</p>
    </td>
  </tr>
  <tr>
    <th>Four Optical Themes</th>
    <th>Desktop Pixel Companions</th>
  </tr>
  <tr>
    <td>
      <img src="assets/screenshots/palettes.webp" width="100%" alt="Four dark and daylight optical themes" />
      <p>Obsidian Dark, Warm Charcoal, Daylight Crystal, and Warm Alabaster palettes with automatic system light/dark switching.</p>
    </td>
    <td>
      <img src="assets/screenshots/companions.webp" width="100%" alt="Desktop pixel companions" />
      <p>Lightweight pixel companions above the composer that idle down to 0fps and can be disabled anytime in settings.</p>
    </td>
  </tr>
</table>

---

## Core Features

- **4-Icon Telemetry Bar**: Fixed order **Token → Cache → Context → 5h Quota** with `auto / full / compact / icons / minimal` density, 250ms hover breakdown cards, and **independent Light & Dark recoloring**.
- **Fullscreen Optical Dashboard**: 5h & 7d shared quota pools, 5-slot KPI summary, 5-dimension stacked bar/line trend chart, model Avg/Peak TPS & TTFT diagnostics, and 53-week gapless heatmap.
- **Right-Sidebar 4 Views**: Current Session (including context category breakdown), Global Insights, Daily/Weekly Activity, and Model Usage.
- **Request Log & Cache Anomalies**: Strictly read-only scanning of Desktop & `agy` CLI `conversations/*.db` (`{ readOnly: true }` + `PRAGMA query_only=ON`) flagging `Cleared / Dropped / Missed / Compaction / Errors` with one-click redacted error copy.
- **`agy` CLI Statusline**: Terminal statusline in `en / zh-CN / zh-TW` showing `Token | Cache | Context | 5h & Weekly Quota`.
- **Optical Workbench**: Built-in reasoning effort slider, inline code diff cards, side-pane viewer, and trilingual UI (`en / zh-CN / zh-TW`).

---

## One-Click Install & Uninstall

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

## License & Credits

Licensed under **[GPL-3.0-only](./LICENSE)**. Full attribution notices are preserved in [NOTICE](./NOTICE) and [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).

- Upstream Fork Base: [RMvdesi/obsidian-prism](https://github.com/RMvdesi/obsidian-prism) (GPL-3.0)
- MIT-Licensed Inspirations & Ported Features:
  - [wycocoyu/agy-context-dashboard](https://github.com/wycocoyu/agy-context-dashboard) (4-icon telemetry layout, 4 sidebar views & `agy` CLI statusline)
  - [WhiteBr1ck/agy-powertools](https://github.com/WhiteBr1ck/agy-powertools) (read-only SQLite analytics, request log & cache anomaly diagnostics)
  - [superzzz123/agy-prism-suite](https://github.com/superzzz123/agy-prism-suite) (fullscreen optical dashboard layout & multi-dimensional charts)
