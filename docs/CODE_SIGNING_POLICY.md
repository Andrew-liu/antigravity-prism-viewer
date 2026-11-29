# Release Integrity & Distribution Policy / 发版完整性与分发策略

> **Zero-Binary Script Distribution (ADR-008)**
>
> Starting with **Antigravity Prism Viewer `v2.0.0`**, native unsigned C#/Swift installer executables have been retired in favor of transparent, zero-dependency script installers (`install.ps1`, `install.sh`, and `tools/install-plugin.cjs`). All source code is publicly auditable under **GPL-3.0-only**.

---

## 1. License & Scope
- **Project**: `Andrew-liu/antigravity-prism-viewer` (**Antigravity Prism Viewer**)
- **License**: **GNU General Public License v3.0 only (`GPL-3.0-only`)** — see [`LICENSE`](../LICENSE) and [`NOTICE`](../NOTICE).
- **Zero Runtime Dependencies**: Built strictly on Node.js >= 22 built-in modules with zero external runtime `node_modules` and zero compiled binaries.

## 2. Verifying Release Integrity (`SHA256SUMS.txt`)
Every tagged GitHub Release built via [`.github/workflows/release.yml`](../.github/workflows/release.yml) publishes a `SHA256SUMS.txt` manifest covering the source tarball, `install.ps1`, and `install.sh`.

```powershell
# Windows (PowerShell)
Get-FileHash .\install.ps1 -Algorithm SHA256
```

```bash
# macOS / Linux
sha256sum -c SHA256SUMS.txt --ignore-missing
```

## 3. Privacy & Host Safety
- **Zero Telemetry / Zero Data Exfiltration**: All analytics run locally on your machine.
- **Zero Model / Harness Interference**: Never installs hooks, MCP servers, or prompt/rules injections; never modifies `app.asar` or `state.vscdb`.
- **Vulnerability Disclosure**: Report security issues privately via **GitHub Security Advisories** as described in [`.github/SECURITY.md`](../.github/SECURITY.md).
