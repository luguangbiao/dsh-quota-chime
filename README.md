# dsh-quota-chime（显示名：额度）

Local Harness Web bundle: DeepSeek API key remaining credit in a left-sidebar panel,
plus a completion chime when a conversation finishes.

- Left sidebar entry (`sidebar.panellist`, id `quota-chime`) whose label carries the live
  figures — `余额：65（1.8）` (remaining balance, then today's spend in parentheses, trailing
  zeros trimmed) — with a warning dot when the
  remaining credit is below `¥2` or the last query failed. The label is refreshed by
  re-registering a throwaway locale namespace, which makes the sidebar re-read its label
  thunks without touching the registration or remounting the icon.
- Centre page (`main`, key `quota-chime`): billing window (peak / off-peak with a live
  countdown, Beijing clock, today's schedule), total / topped-up / granted balance per
  wallet, today's estimated spend, masked key metadata, auto refresh every 30s, manual refresh.
- Today's spend comes from this Host's session logs: live sessions are read from their
  in-memory event logs, finished ones from their persisted `session.v*.jsonl.zstd`
  artifacts, and fork-inherited prefixes are excluded so a fork never bills its parent
  twice. Compaction summary calls (`compaction/summary` events, billed like any model
  call) are included with their own route, and Search / Fetch requests are reported as
  counts so the browser adds the official ¥5 per 1000 successful calls. The Host reports
  per-hour token buckets; the browser prices them with the same peak / off-peak schedule
  and the official per-model price list.
- Billing-window rule follows the official pricing page: peak = Beijing time Monday–Friday
  09:00–12:00 and 14:00–18:00, statutory holidays excluded; everything else is off-peak at
  half the peak price. The 2026 State Council holiday list is built in; other years are
  flagged as uncovered and judged by weekday only.
- Phone access card: the Host mints `GET /quota-chime/phone` from
  `ctx.connection.authenticatedUrl(ctx.webApp.getAdvertisedUrl())`, so the panel shows the
  Web UI root with its launch token — open it once on a phone on the same Wi-Fi and the
  30-day browser cookie keeps it signed in. The card offers a copy button and lives only in
  the authenticated panel; the token is never added to the balance payload.
- Invisible `shell.overlay` entry plays two short notes when any non-subagent session goes
  from running to idle. Toggle and volume live in the panel and persist in `localStorage`.
  Browsers need one click on the page before audio can start.

Host half (`index.js`) registers one authenticated JSON route used by the browser half:

```
GET /quota-chime/balance        → { ok, wallets:[{currency,total,toppedUp,granted}], key:{masked,source}, ... }
GET /quota-chime/balance?force=1
```

The API key is resolved through `ctx.credentials.resolve(config.apiKeyEnv)` (falling back to
the launch environment) and never reaches the browser. The same response carries
`todayUsage` (hour/model token buckets for the current Beijing day).

Row config (`cordis.patch.yml`): `apiKeyEnv`, `baseUrl`, `cacheMs`, `timeoutMs`,
`sessionsRoot` (defaults to `$DSH_HOME/sessions`).

## Local checks

```bash
node test/client-smoke.mjs     # renders the panel/icon headlessly, drives the chime transition cases
node test/host-balance.mjs     # drives the real route handler against api.deepseek.com (needs DEEPSEEK_API_KEY)
```

## 安装

DSH 插件管理器（`plugin_manager`）支持 Git 地址、本地目录和 tarball：

```text
# 其他机器：从 GitHub 装
install_bundle target = git+https://github.com/luguangbiao/dsh-quota-chime.git

# 本机：直接指向本目录
install_bundle target = <本仓库目录>

# 或下载 tarball 后指向 .tgz
```

也可以走插件市场索引（无需 clone）：

1. 插件 → 发现 → 添加索引源；
2. 粘贴 `https://raw.githubusercontent.com/luguangbiao/dsh-quota-chime/main/index.json`；
3. 在发现页安装「额度」。

安装后确保该 profile 能解析 `DEEPSEEK_API_KEY`（环境变量，或 Models 设置里保存的凭据）。
插件不绑定账号：换 key 只需换该凭据。测试过的 DSH 版本：0.2.2-rc.1 ~ 0.2.2-rc.5。

> 说明：「今日消耗」读取本机 `$DSH_HOME/sessions` 的会话日志来估算 token 费用
> （可通过 `sessionsRoot` 配置修改），数据只在本机计算，不上传任何服务器。
> 侧栏余额每 30 秒轮询一次 DeepSeek 余额接口（该接口不计费）。
