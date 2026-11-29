# AI Agent One-Sentence Auto-Install Guide (`INSTALL_AGENT.md`)

> **Pure UI & Usage Analytics Boundary**
> `antigravity-prism-viewer` ONLY modifies UI presentation and local read-only usage/cache analytics. It installs **zero** `hooks.json`, **zero** MCP servers, **zero** prompt/rules injections, and NEVER touches `app.asar` or `state.vscdb`.

## For Users: Copy-Paste This Prompt to Any AI Agent

> 请帮我一键安装 [Antigravity Prism Viewer](https://github.com/Andrew-liu/antigravity-prism-viewer)（包含桌面端四图标遥测条、光学用量统计大盘与 `agy` CLI 状态栏），安装完成后验证守护进程与 `agy` CLI 状态栏预览正常。

## For Agents: Verified Cross-Platform Commands

### Windows (PowerShell)
```powershell
irm https://raw.githubusercontent.com/Andrew-liu/antigravity-prism-viewer/main/install.ps1 | iex
```
Or from a cloned repository:
```powershell
powershell -ExecutionPolicy Bypass -File .\install.ps1
```

### macOS / Linux / WSL2
```sh
curl -fsSL https://raw.githubusercontent.com/Andrew-liu/antigravity-prism-viewer/main/install.sh | sh
```
Or from a cloned repository:
```sh
sh ./install.sh
```

### Optional Flags
- `--no-cli`: Install Desktop plugin only (skip configuring `~/.gemini/antigravity-cli/settings.json` `statusLine`).
- `--uninstall` (or `-Mode Uninstall` on PowerShell): Cleanly remove the Desktop plugin and revert the managed `agy` CLI `statusLine` entry without touching user conversations or settings.

### Post-Install Verification
```sh
node cli/statusline.mjs --preview --language zh-CN
```
