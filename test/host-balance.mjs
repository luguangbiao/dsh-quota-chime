/**
 * Host-half integration test for the quota-chime plugin.
 *
 * It loads index.js, applies it against a fake context whose web server captures
 * the registered route, then drives that route handler directly. The balance
 * assertions hit the real DeepSeek endpoint; the usage ledger is exercised with
 * a fake live session store and one persisted session artifact on disk.
 */
import fs from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { zstdCompressSync } from 'node:zlib';

const moduleUrl = new URL('../index.js', import.meta.url);
const mod = await import(moduleUrl);

if (!Array.isArray(mod.inject) || !mod.inject.includes('webServer')) {
  throw new Error('inject list must require webServer');
}

const now = Date.now();

/** Events the ledger understands. */
const headerEvent = (seq, timeMs, model = 'deepseek-flash') => ({
  seq,
  time: timeMs,
  type: 'request/header',
  data: { header: { config: { provider: 'deepseek-official', model } } },
});
const usageEvent = (seq, timeMs, inputTokens, outputTokens, cacheReadTokens = 0) => ({
  seq,
  time: timeMs,
  type: 'assistant/message',
  data: { turn: 1, step: 1, message: {}, stream: [], usage: { inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens: 0 } },
});
const seedMarker = (seq, timeMs) => ({ seq, time: timeMs, type: 'session/end-seed', data: {} });
const compactionEvent = (seq, timeMs, inputTokens, outputTokens, cacheReadTokens) => ({
  seq,
  time: timeMs,
  type: 'compaction/summary',
  data: { model: 'deepseek-flash', usage: { inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens: 0 } },
});
const webCall = (seq, timeMs, name) => ({ seq, time: timeMs, type: 'tool/call', data: { name, callId: `call_${seq}`, arguments: '{}' } });

const liveEvents = [
  headerEvent(0, now - 3000),
  usageEvent(1, now - 2000, 1000, 100, 5000),
  compactionEvent(2, now - 1500, 4000, 500, 1000),
  webCall(3, now - 1200, 'web_search'),
  webCall(4, now - 1100, 'web_search'),
  webCall(5, now - 1000, 'web_fetch'),
  webCall(6, now - 900, 'web_fetch'),
];
const seededEvents = [
  headerEvent(0, now - 6000),
  usageEvent(1, now - 5000, 999, 99), // inherited from the fork parent: must not be billed twice
  seedMarker(2, now - 4000),
  usageEvent(3, now - 2000, 2000, 200),
];

function fakeSession(id, events, seeded = false, inheritedEventCount = 0) {
  return {
    id,
    header: { isSeeded: seeded },
    inheritedEventCount,
    snapshotEvents(fromSeq = 0) {
      return events.filter((event) => event.seq >= fromSeq);
    },
  };
}

// One persisted session artifact, closed today.
const sessionsRoot = await mkdtemp(join(tmpdir(), 'quota-chime-'));
const coldDir = join(sessionsRoot, 'project', 'session-cold');
await mkdir(coldDir, { recursive: true });
const coldLines = [
  JSON.stringify({ type: 'session', version: 4, id: 'session-cold', createdAt: now - 3600000, isSeeded: false, delegationDepth: 0 }),
  JSON.stringify(headerEvent(0, now - 3000)),
  JSON.stringify(usageEvent(1, now - 2000, 3000, 300, 100)),
];
await writeFile(join(coldDir, 'session.v4.jsonl.zstd'), zstdCompressSync(Buffer.from(coldLines.join('\n') + '\n')));

const routes = new Map();
const fakeCredentials = {
  async resolve(ref) {
    if (ref !== 'DEEPSEEK_API_KEY') return undefined;
    const value = process.env.DEEPSEEK_API_KEY;
    return value ? { value, source: 'env' } : undefined;
  },
};
const fakeSessions = {
  list: () => [fakeSession('live-1', liveEvents), fakeSession('live-fork', seededEvents, true, 3)],
};
let rejectionUndefined = true;
const ctx = {
  effect: (fn) => fn(),
  get(name) {
    if (name === 'credentials') return fakeCredentials;
    if (name === 'sessions') return fakeSessions;
    if (name === 'webApp') return { getAdvertisedUrl: () => 'http://192.168.3.9:3080/' };
    return undefined;
  },
  webServer: {
    register(route) {
      routes.set(route.path, route);
      return () => {};
    },
  },
};
// Cordis exposes services as Context properties, not only through ctx.get().
Object.defineProperty(ctx, 'connection', {
  get() {
    return {
      requestRejection: () => (rejectionUndefined ? undefined : 401),
      authenticatedUrl: (baseUrl) => `${baseUrl}?token=test-token`,
    };
  },
});

mod.apply(ctx, { apiKeyEnv: 'DEEPSEEK_API_KEY', cacheMs: 15000, timeoutMs: 10000, sessionsRoot });
const balanceRoute = routes.get('/quota-chime/balance');
const phoneRoute = routes.get('/quota-chime/phone');
if (!balanceRoute || balanceRoute.kind !== 'exact') throw new Error('balance route not registered');
if (!phoneRoute || phoneRoute.kind !== 'exact') throw new Error('phone route not registered');

function run(request) {
  const result = { headers: {}, body: '' };
  const res = {
    statusCode: 200,
    setHeader(name, value) {
      result.headers[name] = value;
    },
    end(body) {
      result.body = body ?? '';
    },
  };
  const path = new URL(String(request.url), 'http://localhost').pathname;
  const route = routes.get(path);
  if (route === undefined) return Promise.reject(new Error(`no route for ${path}`));
  return route.handler(request, res).then(() => ({ ...result, statusCode: res.statusCode }));
}

const get = (url = '/quota-chime/balance') => run({ method: 'GET', url, headers: {} });

// 1. Authenticated GET returns the live balance; the first ledger pass reports pending.
rejectionUndefined = true;
const first = await get();
if (first.statusCode !== 200) throw new Error(`expected 200, got ${first.statusCode}`);
if (first.headers['content-type'] !== 'application/json; charset=utf-8') throw new Error('unexpected content type');
if (first.headers['cache-control'] !== 'no-store') throw new Error('unexpected cache header');
const payload = JSON.parse(first.body);
if (payload.ok !== true) throw new Error(`balance query failed: ${payload.message}`);
if (!Array.isArray(payload.wallets) || payload.wallets.length === 0) throw new Error('no wallet returned');
const wallet = payload.wallets[0];
if (typeof wallet.total !== 'string' || !Number.isFinite(Number(wallet.total))) {
  throw new Error(`unexpected wallet total: ${JSON.stringify(wallet)}`);
}
if (typeof wallet.currency !== 'string') throw new Error('missing currency');
if (!payload.key || !payload.key.masked || payload.key.masked.includes(process.env.DEEPSEEK_API_KEY.slice(-8))) {
  throw new Error('the masked key leaks the credential');
}
if (payload.key.masked.includes(process.env.DEEPSEEK_API_KEY)) throw new Error('the masked key equals the credential');
if (typeof payload.fetchedAt !== 'number') throw new Error('missing fetchedAt');
if (typeof payload.serverNow !== 'number') throw new Error('missing serverNow');
if (payload.todayUsage === undefined || payload.todayUsage.pending !== true) {
  throw new Error('the first ledger pass should report pending');
}

// 2. The cached balance is reused; the ledger becomes available after the background pass.
const second = JSON.parse((await get()).body);
if (second.fetchedAt !== payload.fetchedAt) throw new Error('cache miss inside the cache window');
await new Promise((resolve) => setTimeout(resolve, 500));
const third = JSON.parse((await get()).body);
const usage = third.todayUsage;
if (usage === undefined || usage.pending === true) throw new Error('ledger never became ready');
if (usage.sessions !== 3) throw new Error(`expected 3 contributing sessions, got ${usage.sessions}`);
const hour = new Date(now + 8 * 3600 * 1000).getUTCHours();
const bucket = usage.hours.find((entry) => entry.hour === hour && entry.model === 'deepseek-flash');
if (bucket === undefined) throw new Error(`no flash bucket for hour ${hour}: ${JSON.stringify(usage.hours)}`);
// live-1 assistant message + live-fork child message + cold message + live-1 compaction summary
if (bucket.input !== 10000) throw new Error(`expected 10000 input tokens (fork prefix excluded, compaction included), got ${bucket.input}`);
if (bucket.output !== 1100) throw new Error(`expected 1100 output tokens, got ${bucket.output}`);
if (bucket.cacheRead !== 6100) throw new Error(`expected 6100 cache-read tokens, got ${bucket.cacheRead}`);
if (bucket.requests !== 4) throw new Error(`expected 4 requests, got ${bucket.requests}`);
if (usage.search === undefined || usage.search.web_search !== 2 || usage.search.web_fetch !== 2) {
  throw new Error(`expected 2 search and 2 fetch requests, got ${JSON.stringify(usage.search)}`);
}

// 3. The phone route mints the advertised root plus the launch token.
const phone = await get('/quota-chime/phone');
if (phone.statusCode !== 200) throw new Error(`phone route status ${phone.statusCode}`);
const phoneBody = JSON.parse(phone.body);
if (phoneBody.ok !== true) throw new Error('phone route should be ok');
if (phoneBody.advertised !== 'http://192.168.3.9:3080/') throw new Error(`unexpected advertised root ${phoneBody.advertised}`);
if (!String(phoneBody.url).startsWith('http://192.168.3.9:3080/?token=test-token')) {
  throw new Error(`phone URL should carry the token: ${phoneBody.url}`);
}
rejectionUndefined = false;
const phoneFenced = await get('/quota-chime/phone');
if (phoneFenced.statusCode !== 401) throw new Error('phone route must keep the trust fence');
rejectionUndefined = true;

// 4. A forced balance refresh re-queries the upstream endpoint.
const forced = JSON.parse((await get('/quota-chime/balance?force=1')).body);
if (!(forced.fetchedAt >= second.fetchedAt)) throw new Error('forced refresh did not re-query');

// 5. The trust fence rejects before any work.
rejectionUndefined = false;
const fenced = await get();
if (fenced.statusCode !== 401 || fenced.body !== '') throw new Error(`trust fence did not answer 401: ${JSON.stringify(fenced)}`);

// 6. Only GET is served.
rejectionUndefined = true;
const post = await run({ method: 'POST', url: '/quota-chime/balance', headers: {} });
if (post.statusCode !== 405) throw new Error(`expected 405 for POST, got ${post.statusCode}`);

// 7. A missing key is reported, never a zero balance, and never hides the ledger.
const withoutKey = await (async () => {
  const saved = process.env.DEEPSEEK_API_KEY;
  delete process.env.DEEPSEEK_API_KEY;
  const missing = JSON.parse((await get('/quota-chime/balance?force=1')).body);
  process.env.DEEPSEEK_API_KEY = saved;
  return missing;
})();
if (withoutKey.ok !== false || withoutKey.code !== 'no-key') {
  throw new Error('a missing key must report no-key, not a balance');
}
if (withoutKey.todayUsage === undefined || withoutKey.todayUsage.pending === true) {
  throw new Error('the ledger should survive a balance failure');
}

await rm(sessionsRoot, { recursive: true, force: true });

console.log('host half test passed');
console.log(
  'balance:',
  payload.wallets.map((entry) => `${entry.currency} ${entry.total} (topped up ${entry.toppedUp}, granted ${entry.granted})`).join(' | '),
);
console.log('key:', payload.key.masked, 'source:', payload.key.source, '| available:', payload.isAvailable);
console.log(
  'today ledger:',
  `${usage.sessions} sessions, ${bucket.requests} requests, input ${bucket.input}, cache ${bucket.cacheRead}, output ${bucket.output}, hour ${hour}`,
);
