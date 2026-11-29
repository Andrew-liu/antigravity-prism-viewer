## Summary / 变更概述
- 

## Verification Checklist / 自检清单
- [ ] `npm run test:gates`、`npm run version:check` 与 `node scripts/run-tests.mjs --all` 全部通过（`0 fail`）
- [ ] Channel 1 全 3 语种（+`auto`）体积 `< 390,000 B`、`telemetry-strip.js` `< 31,000 B`、`style.css` 0 `:has()` 且纯 ASCII
- [ ] 坚守纯 UI 与本地只读统计边界（0 `hooks.json`、0 MCP、0 规则注入、0 `app.asar` / `state.vscdb` 写入）
- [ ] 新测试已按模块域命名且根目录无新增散落文件
- [ ] 完整保留 `GPL-3.0-only` 协议、`NOTICE` 与 `THIRD_PARTY_NOTICES.md` 致谢链
