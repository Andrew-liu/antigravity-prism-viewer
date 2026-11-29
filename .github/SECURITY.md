# Security Policy / 安全策略

## Defense-in-Depth Security & Zero-Harness Boundary / 纵深安全与零干预边界

**Antigravity Prism Viewer** operates strictly as a pure optical UI and local read-only analytics layer with fail-closed security boundaries across all 10 on-demand channels and script installers:

1. **Zero Model & Harness Interference (零模型与 Harness 干预)**:
   - Installs **0** `hooks.json`, **0** MCP servers/tools, and **0** prompt or `rules` injections into Antigravity Desktop or `agy` CLI.
2. **Strict CDP Domain Allowlist (只读 CDP 永久白名单)**:
   - DevTools Protocol calls are permanently restricted to `Page.*`, `Runtime.*`, `Target.*`, and `Browser.close` (enforced by `test/gates/security-redteam.test.mjs`).
3. **Host Core & Read-Only Trajectory SQLite Isolation (宿主本体与只读轨迹库隔离，ADR-007)**:
   - **Never modifies `app.asar`** or Antigravity host executables, and **never opens `state.vscdb`**.
   - Local usage & cache-anomaly analytics open `conversations/*.db` exclusively inside `src/daemon/trajectory-sqlite-reader.mjs` with `{ readOnly: true }` and `PRAGMA query_only=ON; PRAGMA busy_timeout=1000;`, executing strictly `SELECT` queries with zero writes or DDL.
4. **Loopback-Only Local HTTP, CSRF & DNS Rebinding Defense (本地回环与 CSRF/DNS 重绑定防护)**:
   - Every local HTTP server (`workbench/server.cjs`, `omni-server.mjs`) explicitly binds to `127.0.0.1` and enforces `Host` allowlisting plus `Origin` / `Sec-Fetch-Site` validation.
5. **Outbound SSRF Guard & `0o600` Privacy Hygiene (出网 SSRF 防护与最小权限脱敏)**:
   - Update checks validate target URLs and resolved IPs against private/loopback/reserved ranges against SSRF via `src/security/net-guard.mjs`.
   - Daemon logs, caches, and CLI settings use `0o600` permissions on POSIX and redact home paths (`<USER_HOME>`), tokens, and secret patterns before returning diagnostics to the UI.
6. **Zero Runtime `innerHTML` & Zero AV-Redline Script Install (零 `innerHTML` 与零杀软红线安装，ADR-008)**:
   - All runtime DOM/SVG elements use `createElement` / `createElementNS` / `textContent` (0 `innerHTML` writes).
   - Cross-platform `install.ps1` and `install.sh` contain zero unsigned executables and zero AV-triggering script patterns, with `SHA256SUMS.txt` verification documented in [`docs/CODE_SIGNING_POLICY.md`](../docs/CODE_SIGNING_POLICY.md).

## Reporting a Vulnerability / 漏洞披露渠道

Please report security issues privately via **GitHub Security Advisories** (`Security` tab -> `Report a vulnerability`) on `Andrew-liu/antigravity-prism-viewer` rather than opening a public issue.
