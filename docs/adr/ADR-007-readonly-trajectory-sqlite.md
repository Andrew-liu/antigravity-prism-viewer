# ADR-007: 混合只读轨迹解析边界（允许只读 `conversations/*.db`）

- **状态**: Accepted（2026-11-29，维护者明确批准，修正 ADR-002 局部边界）
- **背景**: `antigravity-prism-viewer` v2.0.0 融合了跨会话全屏用量大盘、`agy` CLI 历史汇总以及短间隔缓存异常检测（`cleared` / `dropped` / `missed` + `compaction` 标记）。仅依赖实时 LS RPC 无法回溯未加载的历史会话与 `antigravity-cli` 历史记录。
- **决策**:
  1. 实时上下文构成、流式速度（TPS/TTFT）与 5h/7d 配额继续优先走本机只读 LanguageServer RPC；
  2. 历史用量汇总、请求记录明细与短间隔缓存异常分析允许在专用只读模块 `src/daemon/trajectory-sqlite-reader.mjs` 中使用 Node.js 内置 `node:sqlite` 以严格只读模式（`new DatabaseSync(filePath, { readOnly: true })` + `PRAGMA query_only=ON; PRAGMA busy_timeout=1000;`）扫描 Antigravity 桌面端与 `antigravity-cli` 的 `conversations/*.db`，并在无 `node:sqlite` 或文件不可读时自动降级至 Transcript JSONL；
  3. **不可逾越红线保持永久锁定**：严禁任何写操作打开宿主 `.db`、严禁触碰 `state.vscdb`（凭据/状态库）、严禁触碰 `app.asar`、严禁向界面或日志输出用户聊天正文与敏感凭据。
- **守卫门禁**: [`test/gates/security-redteam.test.mjs`](../../test/gates/security-redteam.test.mjs) Law 7b 精确核验 `state.vscdb` 永久为 0，且仅 `src/daemon/trajectory-sqlite-reader.mjs` 允许以 `readOnly: true` + `PRAGMA query_only=ON` 只读打开 `conversations/*.db`。
