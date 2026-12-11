/**
 * Host half of the `@local/dsh-quota-chime` bundle.
 *
 * It owns one authenticated JSON route — `GET /quota-chime/balance` — with two
 * independent facts:
 *
 *  - the remaining credit of the DeepSeek API key, resolved through the
 *    credentials service (falling back to the launch environment) and asked
 *    from the official balance endpoint. The key never leaves this process.
 *  - today's token ledger, summed from this Host's session logs (live sessions
 *    from memory, finished ones from their on-disk JSONL.zstd artifacts) so the
 *    browser half can price it with the current peak / off-peak schedule.
 *
 * The browser half (./client.js) renders both in a left-sidebar panel and plays
 * a completion chime when a conversation finishes.
 */

import { createReadStream } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { createZstdDecompress } from 'node:zlib';

/** Credential reference resolved by default; the row config may rename it. */
const DEFAULT_API_KEY_ENV = 'DEEPSEEK_API_KEY';
/** Official API origin, whose `/user/balance` endpoint reports remaining credit. */
const DEFAULT_BASE_URL = 'https://api.deepseek.com';
/** Route the browser half fetches; kept in sync with client.js. */
const BALANCE_PATH = '/quota-chime/balance';
/** Route that mints one phone-openable URL for the advertised Web UI root. */
const PHONE_PATH = '/quota-chime/phone';
/** Successful balance payloads are reused this long so a panel and its icon share one request. */
const DEFAULT_CACHE_MS = 15000;
/** Deadline for one upstream balance request. */
const DEFAULT_TIMEOUT_MS = 10000;
/** Beijing is UTC+8 without DST; the same fixed offset the browser half uses. */
const PRICING_OFFSET_MS = 8 * 60 * 60 * 1000;
/** A day is this many milliseconds. */
const DAY_MS = 24 * 60 * 60 * 1000;
/** Session JSONL artifact name, current and historical generations. */
const SESSION_LOG_NAME = /^session(\.v\d+)?\.jsonl\.zstd$/;

/** Cordis function-plugin requirements: the route carrier, its trust fence, and secrets. */
export const inject = ['webServer', 'connection', 'credentials'];

/** JSON response with no-store caching: balances and ledgers are live facts. */
function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(payload));
}

/** The composed connection service, read without a hard type import. */
function connectionOf(ctx) {
  return Reflect.get(ctx, 'connection');
}

/** Human-readable text for an unknown thrown value. */
function messageOf(error) {
  if (error instanceof Error) return error.message;
  return String(error);
}

/** Show a key's shape without publishing it: `sk-abc12…wxyz`. */
function maskKey(value) {
  const text = String(value);
  if (text.length <= 10) return `${text.slice(0, 2)}…`;
  return `${text.slice(0, 7)}…${text.slice(-4)}`;
}

/** Read a positive integer from raw config, falling back to a default. */
function positiveInteger(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.floor(number) : fallback;
}

/** Normalize one upstream wallet into the browser's plain-JSON shape. */
function walletOf(info) {
  const record = info && typeof info === 'object' ? info : {};
  return {
    currency: typeof record.currency === 'string' && record.currency ? record.currency : 'CNY',
    total: String(record.total_balance ?? '0'),
    toppedUp: String(record.topped_up_balance ?? '0'),
    granted: String(record.granted_balance ?? '0'),
  };
}

/** The Beijing calendar day containing one instant, as a half-open epoch range. */
function beijingDayWindow(nowMs) {
  const shifted = new Date(nowMs + PRICING_OFFSET_MS);
  const start = Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate()) - PRICING_OFFSET_MS;
  return { start, end: start + DAY_MS };
}

/** Beijing hour-of-day of one instant. */
function beijingHour(ms) {
  return new Date(ms + PRICING_OFFSET_MS).getUTCHours();
}

/** A non-negative integer from a token-count field. */
function tokenCount(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.floor(number) : 0;
}

/** The harness home, where persisted sessions live by default. */
function defaultSessionsRoot() {
  const home = process.env.DSH_HOME;
  return join(home !== undefined && home !== '' ? home : join(homedir(), '.dsh'), 'sessions');
}

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx - plugin context.
 * @param {object} [config] - row config: `apiKeyEnv`, `baseUrl`, `cacheMs`, `timeoutMs`, `sessionsRoot`.
 */
export function apply(ctx, config) {
  const options = config && typeof config === 'object' ? config : {};
  const apiKeyEnv =
    typeof options.apiKeyEnv === 'string' && options.apiKeyEnv.trim() !== ''
      ? options.apiKeyEnv.trim()
      : DEFAULT_API_KEY_ENV;
  const baseUrl =
    typeof options.baseUrl === 'string' && options.baseUrl.trim() !== ''
      ? options.baseUrl.trim().replace(/\/+$/, '')
      : DEFAULT_BASE_URL;
  const cacheMs = positiveInteger(options.cacheMs, DEFAULT_CACHE_MS);
  const timeoutMs = positiveInteger(options.timeoutMs, DEFAULT_TIMEOUT_MS);
  const sessionsRoot =
    typeof options.sessionsRoot === 'string' && options.sessionsRoot.trim() !== ''
      ? options.sessionsRoot.trim()
      : defaultSessionsRoot();
  const credentials = ctx.get('credentials');

  /** Last successful balance payload and its timestamp; failures are never cached. */
  let cached;
  /** One in-flight balance query shared by concurrent requests. */
  let inflight;

  /** Resolve the API key: provider-managed store first, then the launch environment. */
  async function resolveKey() {
    if (credentials !== undefined) {
      try {
        const resolved = await credentials.resolve(apiKeyEnv);
        if (resolved && typeof resolved.value === 'string' && resolved.value !== '') {
          return { value: resolved.value, source: resolved.source || 'credentials' };
        }
      } catch {
        // An unusable reference falls through to the environment.
      }
    }
    const ambient = process.env[apiKeyEnv];
    if (typeof ambient === 'string' && ambient !== '') return { value: ambient, source: 'process-env' };
    return undefined;
  }

  /** Query the official balance endpoint once. */
  async function queryUpstream() {
    const key = await resolveKey();
    if (key === undefined) {
      return {
        ok: false,
        configured: false,
        code: 'no-key',
        message: `没有找到 ${apiKeyEnv}：请在运行 dsh 的环境里配置这个 API key。`,
        fetchedAt: Date.now(),
      };
    }
    const maskedKey = maskKey(key.value);
    const url = `${baseUrl}/user/balance`;
    let response;
    try {
      response = await fetch(url, {
        method: 'GET',
        headers: { authorization: `Bearer ${key.value}`, accept: 'application/json' },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      return {
        ok: false,
        configured: true,
        code: 'network',
        message: `无法连接 ${url}：${messageOf(error)}`,
        key: { masked: maskedKey, source: key.source },
        fetchedAt: Date.now(),
      };
    }
    if (!response.ok) {
      const detail = String(response.status) === '401' ? 'API key 无效或已过期' : '余额接口返回错误';
      return {
        ok: false,
        configured: true,
        code: String(response.status) === '401' ? 'unauthorized' : 'upstream',
        message: `${detail}（HTTP ${response.status}）`,
        key: { masked: maskedKey, source: key.source },
        fetchedAt: Date.now(),
      };
    }
    let body;
    try {
      body = await response.json();
    } catch (error) {
      return {
        ok: false,
        configured: true,
        code: 'protocol',
        message: `余额接口返回了无法解析的内容：${messageOf(error)}`,
        key: { masked: maskedKey, source: key.source },
        fetchedAt: Date.now(),
      };
    }
    const infos = Array.isArray(body && body.balance_infos) ? body.balance_infos : [];
    return {
      ok: true,
      configured: true,
      isAvailable: body && body.is_available !== false,
      wallets: infos.map(walletOf),
      key: { masked: maskedKey, source: key.source },
      fetchedAt: Date.now(),
    };
  }

  /** Cached, de-duplicated balance query. */
  async function queryBalance(force) {
    if (!force && cached !== undefined && Date.now() - cached.at < cacheMs) return cached.payload;
    if (inflight !== undefined) return inflight;
    inflight = queryUpstream()
      .then((payload) => {
        if (payload.ok) cached = { at: Date.now(), payload };
        return payload;
      })
      .finally(() => {
        inflight = undefined;
      });
    return inflight;
  }

  // ----------------------------------------------------------- usage ledger

  /**
   * Per-session token ledger for the current Beijing day.
   *
   * Live sessions are read from their in-memory event logs incrementally;
   * finished sessions are parsed once from their persisted `session.v*.jsonl.zstd`
   * artifact and cached by (mtime, size). Fork-inherited prefixes are excluded by
   * arming only after the log's `session/end-seed` marker, so a fork never bills
   * its parent's usage twice.
   */
  const ledger = {
    windowStart: 0,
    /** Live session id -> scanner state. */
    live: new Map(),
    /** Cold session id -> scanner state. */
    cold: new Map(),
    /** True while the first pass (which may read megabytes of cold logs) runs. */
    warming: false,
    /** Final payload of the last completed pass, served if a later pass throws. */
    last: null,
  };

  function resetLedger(window) {
    ledger.windowStart = window.start;
    ledger.live.clear();
    ledger.cold.clear();
    ledger.warming = false;
    ledger.last = null;
  }

  function createScanner(windowStart) {
    return {
      windowStart,
      lastSeq: -1,
      model: undefined,
      seeded: false,
      /** Known fork-inherited prefix length; 0 when the scanner must learn it from the seed marker. */
      cut: 0,
      armed: false,
      buckets: new Map(),
      search: { web_search: 0, web_fetch: 0 },
      mtimeMs: 0,
      size: 0,
      id: undefined,
    };
  }

  function addUsage(buckets, hour, model, usage) {
    const key = `${hour}\u0000${model}`;
    let bucket = buckets.get(key);
    if (bucket === undefined) {
      bucket = { hour, model, input: 0, cacheRead: 0, cacheWrite: 0, output: 0, requests: 0 };
      buckets.set(key, bucket);
    }
    bucket.input += tokenCount(usage.inputTokens);
    bucket.cacheRead += tokenCount(usage.cacheReadTokens);
    bucket.cacheWrite += tokenCount(usage.cacheWriteTokens);
    bucket.output += tokenCount(usage.outputTokens);
    bucket.requests += 1;
  }

  /** Fold one durable event into a scanner state. */
  function foldEvent(event, state, window) {
    if (event === null || typeof event !== 'object') return;
    const seq = Number(event.seq);
    if (!Number.isFinite(seq) || seq <= state.lastSeq) return;
    state.lastSeq = seq;
    const type = event.type;
    if (type === 'session/end-seed') {
      state.armed = true;
      return;
    }
    if (type === 'request/header') {
      const model = event.data && event.data.header && event.data.header.config ? event.data.header.config.model : undefined;
      if (typeof model === 'string' && model !== '') state.model = model;
      return;
    }
    const time = Number(event.time);
    if (!Number.isFinite(time) || time < window.start || time >= window.end) return;
    if (state.seeded === true && (state.cut > 0 ? seq < state.cut : state.armed !== true)) return;
    if (type === 'tool/call') {
      // Search and Fetch are billed per successful request, not per token.
      const name = event.data ? event.data.name : undefined;
      if (name === 'web_search' || name === 'web_fetch') state.search[name] += 1;
      return;
    }
    let usage;
    let model = state.model;
    if (type === 'assistant/message') {
      usage = event.data ? event.data.usage : undefined;
    } else if (type === 'compaction/summary') {
      // A compaction summary is an ordinary billed model call with its own route.
      usage = event.data ? event.data.usage : undefined;
      const ownModel = event.data ? event.data.model : undefined;
      if (typeof ownModel === 'string' && ownModel !== '') model = ownModel;
    } else {
      return;
    }
    if (usage === null || typeof usage !== 'object') return;
    addUsage(state.buckets, beijingHour(time), model !== undefined ? model : 'unknown', usage);
  }

  /** Scan the child-owned tail of one live in-memory session. */
  function scanLive(session, state, window) {
    if (typeof session.snapshotEvents !== 'function') return;
    let events;
    try {
      events = session.snapshotEvents(Math.max(0, state.lastSeq + 1));
    } catch {
      return;
    }
    if (!Array.isArray(events)) return;
    for (const event of events) foldEvent(event, state, window);
  }

  /** Parse one persisted session artifact and fold the events inside the day. */
  async function scanFile(file, window) {
    const state = createScanner(window.start);
    state.mtimeMs = file.mtimeMs;
    state.size = file.size;
    let stream;
    try {
      stream = createReadStream(file.path).pipe(createZstdDecompress());
      const lines = createInterface({ input: stream, crlfDelay: Infinity });
      let header = true;
      for await (const line of lines) {
        if (header === true) {
          header = false;
          try {
            const parsed = JSON.parse(line);
            state.id = typeof parsed.id === 'string' ? parsed.id : undefined;
            state.seeded = parsed.isSeeded === true;
            state.armed = state.seeded !== true;
          } catch {
            // A malformed header leaves the scanner unarmed and id-less.
          }
          continue;
        }
        if (line === '') continue;
        let event;
        try {
          event = JSON.parse(line);
        } catch {
          continue;
        }
        foldEvent(event, state, window);
      }
    } catch (error) {
      state.error = messageOf(error);
    } finally {
      if (stream !== undefined && typeof stream.destroy === 'function') stream.destroy();
    }
    return state;
  }

  /** Every session artifact modified since the day began. */
  async function listTodayFiles(window) {
    const files = [];
    let projects;
    try {
      projects = await readdir(sessionsRoot, { withFileTypes: true });
    } catch {
      return files;
    }
    for (const project of projects) {
      if (project.isDirectory() !== true) continue;
      const projectPath = join(sessionsRoot, project.name);
      let sessions;
      try {
        sessions = await readdir(projectPath, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const session of sessions) {
        if (session.isDirectory() !== true) continue;
        const sessionPath = join(projectPath, session.name);
        let names;
        try {
          names = await readdir(sessionPath);
        } catch {
          continue;
        }
        for (const name of names) {
          if (!SESSION_LOG_NAME.test(name)) continue;
          const path = join(sessionPath, name);
          let info;
          try {
            info = await stat(path);
          } catch {
            continue;
          }
          if (info.mtimeMs < window.start) continue;
          files.push({ path, dirName: session.name, mtimeMs: info.mtimeMs, size: info.size });
        }
      }
    }
    return files;
  }

  /** Live sessions currently registered in this Host process. */
  function listLiveSessions() {
    const store = ctx.get('sessions');
    if (store === undefined || typeof store.list !== 'function') return [];
    try {
      const sessions = store.list();
      return Array.isArray(sessions) ? sessions : [];
    } catch {
      return [];
    }
  }

  /** One full ledger pass for the day; cheap after the first call. */
  async function computeLedger(window) {
    const liveIds = new Set();
    for (const session of listLiveSessions()) {
      // A session whose events cannot be read synchronously stays on the cold-log
      // path instead of silently contributing nothing.
      if (typeof session.snapshotEvents !== 'function') continue;
      let id;
      try {
        id = String(session.id);
      } catch {
        continue;
      }
      liveIds.add(id);
      ledger.cold.delete(id);
      let state = ledger.live.get(id);
      if (state === undefined) {
        state = createScanner(window.start);
        state.seeded = session.header !== undefined && session.header.isSeeded === true;
        state.cut = state.seeded ? tokenCount(session.inheritedEventCount) : 0;
        state.armed = state.seeded !== true;
        ledger.live.set(id, state);
      }
      scanLive(session, state, window);
    }
    for (const file of await listTodayFiles(window)) {
      if (liveIds.has(file.dirName)) continue;
      const existing = ledger.cold.get(file.dirName);
      if (
        existing !== undefined &&
        existing.mtimeMs === file.mtimeMs &&
        existing.size === file.size &&
        existing.windowStart === window.start
      ) {
        continue;
      }
      const state = await scanFile(file, window);
      ledger.cold.set(file.dirName, state);
    }

    const merged = new Map();
    const search = { web_search: 0, web_fetch: 0 };
    let sessions = 0;
    const states = [...ledger.live.values(), ...ledger.cold.values()];
    for (const state of states) {
      if (state.windowStart !== window.start) continue;
      if (state.id !== undefined && liveIds.has(String(state.id))) continue;
      search.web_search += state.search.web_search;
      search.web_fetch += state.search.web_fetch;
      if (state.buckets.size === 0 && state.search.web_search === 0 && state.search.web_fetch === 0) continue;
      sessions += 1;
      for (const bucket of state.buckets.values()) {
        const key = `${bucket.hour}\u0000${bucket.model}`;
        const target = merged.get(key);
        if (target === undefined) merged.set(key, { ...bucket });
        else {
          target.input += bucket.input;
          target.cacheRead += bucket.cacheRead;
          target.cacheWrite += bucket.cacheWrite;
          target.output += bucket.output;
          target.requests += bucket.requests;
        }
      }
    }
    return {
      startMs: window.start,
      endMs: window.end,
      sessions,
      search,
      hours: [...merged.values()].sort((left, right) => left.hour - right.hour || (left.model < right.model ? -1 : 1)),
    };
  }

  /**
   * Today's ledger for the browser. The first pass may have to read persisted
   * logs, so it runs in the background and reports `pending` meanwhile.
   */
  async function todayUsage() {
    const nowMs = Date.now();
    const window = beijingDayWindow(nowMs);
    if (ledger.windowStart !== window.start) resetLedger(window);
    if (ledger.last === null) {
      if (ledger.warming !== true) {
        ledger.warming = true;
        computeLedger(window)
          .then((payload) => {
            ledger.last = payload;
          })
          .catch((error) => {
            ledger.last = {
              startMs: window.start,
              endMs: window.end,
              sessions: 0,
              hours: [],
              error: messageOf(error),
            };
          })
          .finally(() => {
            ledger.warming = false;
          });
      }
      return { pending: true, startMs: window.start, endMs: window.end, search: { web_search: 0, web_fetch: 0 } };
    }
    try {
      const payload = await computeLedger(window);
      ledger.last = payload;
      return payload;
    } catch {
      return ledger.last;
    }
  }

  /** Balance plus today's ledger: one response for the panel's single poll. */
  async function queryPayload(force) {
    const balance = await queryBalance(force);
    const usage = await todayUsage();
    return { ...balance, serverNow: Date.now(), todayUsage: usage };
  }

  /** The advertised Web UI root, falling back to the loopback form. */
  function advertisedRoot() {
    const webApp = ctx.get('webApp');
    if (webApp !== undefined && typeof webApp.getAdvertisedUrl === 'function') {
      try {
        const url = webApp.getAdvertisedUrl();
        if (typeof url === 'string' && url !== '') return url;
      } catch {
        // Fall through to the loopback default.
      }
    }
    return 'http://127.0.0.1:3080/';
  }

  ctx.effect(
    () =>
      ctx.webServer.register({
        kind: 'exact',
        path: PHONE_PATH,
        handler: async (req, res) => {
          const connection = connectionOf(ctx);
          const rejection = connection?.requestRejection?.(req);
          if (rejection !== undefined) {
            res.statusCode = rejection;
            res.end();
            return;
          }
          if (req.method !== 'GET') {
            res.statusCode = 405;
            res.setHeader('allow', 'GET');
            res.end();
            return;
          }
          const advertised = advertisedRoot();
          let url = advertised;
          try {
            if (connection !== undefined && typeof connection.authenticatedUrl === 'function') {
              url = connection.authenticatedUrl(advertised);
            }
          } catch (error) {
            sendJson(res, 500, { ok: false, code: 'internal', message: messageOf(error) });
            return;
          }
          sendJson(res, 200, { ok: true, url, advertised });
        },
      }),
    `quota-chime: GET ${PHONE_PATH}`,
  );

  ctx.effect(
    () =>
      ctx.webServer.register({
        kind: 'exact',
        path: BALANCE_PATH,
        handler: async (req, res) => {
          const connection = connectionOf(ctx);
          const rejection = connection?.requestRejection?.(req);
          if (rejection !== undefined) {
            res.statusCode = rejection;
            res.end();
            return;
          }
          if (req.method !== 'GET') {
            res.statusCode = 405;
            res.setHeader('allow', 'GET');
            res.end();
            return;
          }
          let force = false;
          try {
            const url = new URL(String(req.url ?? BALANCE_PATH), 'http://localhost');
            force = url.searchParams.get('force') === '1';
          } catch {
            force = false;
          }
          try {
            sendJson(res, 200, await queryPayload(force));
          } catch (error) {
            sendJson(res, 500, { ok: false, code: 'internal', message: messageOf(error) });
          }
        },
      }),
    `quota-chime: GET ${BALANCE_PATH}`,
  );
}
