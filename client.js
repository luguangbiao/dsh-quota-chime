/**
 * Browser half of the `@local/dsh-quota-chime` bundle.
 *
 * It contributes three things to the Harness Web UI:
 *  - a left-sidebar panel entry (`sidebar.panellist`) whose icon carries a
 *    warning dot when the remaining credit is low or the query failed,
 *  - the matching centre page (`main`, key `quota-chime`) with the live balance,
 *    auto-refreshed from the Host route `/quota-chime/balance`,
 *  - an invisible `shell.overlay` entry that plays a two-note chime when a
 *    conversation transitions from running to idle.
 */
window.__ModuleLoader__.load({
  id: '@local/dsh-quota-chime',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    const NS = 'quota-chime';
    const PANEL_ID = 'quota-chime';
    const BALANCE_ENDPOINT = '/quota-chime/balance';
    const PHONE_ENDPOINT = '/quota-chime/phone';
    const SETTINGS_KEY = 'dsh.quota-chime.settings.v1';
    const POLL_MS = 30000;
    const LOW_BALANCE = 2;
    const HYDRATED = { enabled: true, volume: 0.6 };

    const dicts = {
      zh: {
        panel: '额度',
        title: 'API Key 额度',
        subtitle: 'DeepSeek API 余额，每 30 秒自动刷新',
        balance: '剩余额度',
        toppedUp: '充值余额',
        granted: '赠送余额',
        refresh: '刷新',
        refreshing: '刷新中…',
        updatedAt: '更新于',
        apiKey: 'API Key',
        keySource: '来源',
        unknown: '—',
        loading: '正在查询余额…',
        unconfigured: '没有找到 API key。请在运行 dsh 的环境里配置 DEEPSEEK_API_KEY 后重启。',
        emptyWallets: '接口没有返回任何钱包余额。',
        unavailable: '账户当前不可用（余额不足或已欠费）。',
        chime: '完成提示音',
        chimeEnable: '对话完成后播放提示音',
        chimeHint: '对话从运行变为空闲时，播放两段提示音。浏览器要求先在本页任意位置点一下以解锁音频。',
        volume: '音量',
        test: '试听',
        lowBalance: '余额偏低',
        error: '查询失败',
        back: '回到对话',
        pricing: '计费时段',
        offPeak: '空闲时段（半价）',
        peak: '高峰时段（原价）',
        offPeakShort: '空闲',
        peakShort: '高峰',
        countdown: '距{target} {time}',
        beijingTime: '北京时间',
        todayKind: '今天',
        currentWindow: '当前时段',
        nextChange: '下次切换',
        workday: '工作日',
        weekend: '周末',
        holidaySuffix: '（法定节假日）',
        coverageHint: '{year} 年法定节假日数据未内置，暂按周一至周五判断高峰。',
        pricingRule:
          '高峰：周一至周五 09:00–12:00、14:00–18:00（北京时间，不含法定节假日）；其余时间为空闲时段，价格是高峰的一半。',
        phoneAccess: '手机访问',
        phoneHint: '手机连同一个 Wi-Fi，用浏览器打开下面的链接（30 天内免登录；链接含访问令牌，不要外传）。',
        phoneLoading: '正在生成链接…',
        copy: '复制',
        copied: '已复制',
        phoneFailed: '无法生成链接：{message}',
        labelTemplate: '余额：{balance}（{spend}）',
        labelPending: '余额：{balance}',
        todaySpend: '今日消费',
        todayTotal: '今日累计',
        priceEstimate: '按官方价目表估算',
        peakSpend: '高峰时段',
        offPeakSpend: '空闲时段',
        usagePending: '正在统计今日会话用量…',
        usageEmpty: '今天还没有用量记录',
        usageHint: '按本机 DSH 会话日志估算：含压缩摘要与搜索/抓取费，不含其它客户端；与平台账单可能有小幅差异。',
        unknownModel: '未计价模型',
        requestsLabel: '请求',
        sessionsLabel: '会话',
        inputMiss: '输入（未命中）',
        searchFeeLabel: '搜索/抓取',
        inputCache: '缓存命中',
        outputLabel: '输出',
      },
      en: {
        panel: 'Quota',
        title: 'API key balance',
        subtitle: 'DeepSeek API credit, refreshed every 30 seconds',
        balance: 'Remaining credit',
        toppedUp: 'Topped up',
        granted: 'Granted',
        refresh: 'Refresh',
        refreshing: 'Refreshing…',
        updatedAt: 'Updated',
        apiKey: 'API key',
        keySource: 'Source',
        unknown: '—',
        loading: 'Loading balance…',
        unconfigured: 'No API key found. Set DEEPSEEK_API_KEY where dsh runs, then restart.',
        emptyWallets: 'The endpoint returned no wallet balance.',
        unavailable: 'This account is currently unavailable (insufficient balance).',
        chime: 'Completion chime',
        chimeEnable: 'Play a chime when a conversation finishes',
        chimeHint: 'Two short notes play when a conversation goes from running to idle. Browsers require one click on this page to unlock audio.',
        volume: 'Volume',
        test: 'Try it',
        lowBalance: 'Low balance',
        error: 'Query failed',
        back: 'Back to chat',
        pricing: 'Billing window',
        offPeak: 'Off-peak (half price)',
        peak: 'Peak (full price)',
        offPeakShort: 'off-peak',
        peakShort: 'peak',
        countdown: '{target} in {time}',
        beijingTime: 'Beijing time',
        todayKind: 'Today',
        currentWindow: 'Current window',
        nextChange: 'Next switch',
        workday: 'Workday',
        weekend: 'Weekend',
        holidaySuffix: ' (statutory holiday)',
        coverageHint: 'No statutory-holiday data for {year}; weekdays are treated as peak.',
        pricingRule:
          'Peak: Mon–Fri 09:00–12:00 and 14:00–18:00 Beijing time, statutory holidays excluded; every other time is off-peak at half the peak price.',
        phoneAccess: 'Phone access',
        phoneHint: 'Open this link in a phone browser on the same Wi-Fi. It stays signed in for 30 days and carries an access token, so do not share it.',
        phoneLoading: 'Minting the link…',
        copy: 'Copy',
        copied: 'Copied',
        phoneFailed: 'Could not mint the link: {message}',
        labelTemplate: 'Balance: {balance} ({spend})',
        labelPending: 'Balance: {balance}',
        todaySpend: 'Spent today',
        todayTotal: 'today',
        priceEstimate: 'estimated from the official price list',
        peakSpend: 'Peak time',
        offPeakSpend: 'Off-peak time',
        usagePending: 'Collecting today\'s usage…',
        usageEmpty: 'No usage recorded today yet',
        usageHint: 'Estimated from this host\'s DSH session logs: includes compaction summaries and search/fetch fees, excludes other clients; small differences from the platform bill are expected.',
        unknownModel: 'Unpriced models',
        requestsLabel: 'requests',
        sessionsLabel: 'sessions',
        inputMiss: 'Input (cache miss)',
        searchFeeLabel: 'Search / fetch',
        inputCache: 'Cache hit',
        outputLabel: 'Output',
      },
    };

    const currencySymbols = { CNY: '¥', USD: '$' };

    // ---------------------------------------------------------------- settings

    function readSettings() {
      try {
        const raw = window.localStorage.getItem(SETTINGS_KEY);
        if (raw === null) return { ...HYDRATED };
        const parsed = JSON.parse(raw);
        const enabled = parsed && typeof parsed.enabled === 'boolean' ? parsed.enabled : HYDRATED.enabled;
        const volume =
          parsed && typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
            ? Math.min(1, Math.max(0, parsed.volume))
            : HYDRATED.volume;
        return { enabled, volume };
      } catch (_error) {
        return { ...HYDRATED };
      }
    }

    const settingsStore = readSettings();
    const settingsListeners = new Set();

    function updateSettings(patch) {
      if (typeof patch.enabled === 'boolean') settingsStore.enabled = patch.enabled;
      if (typeof patch.volume === 'number' && Number.isFinite(patch.volume)) {
        settingsStore.volume = Math.min(1, Math.max(0, patch.volume));
      }
      try {
        window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settingsStore));
      } catch (_error) {
        // A blocked storage area only loses persistence, not the live preference.
      }
      const snapshot = { ...settingsStore };
      settingsListeners.forEach((listener) => listener(snapshot));
    }

    function useChimeSettings() {
      const [snapshot, setSnapshot] = React.useState(() => ({ ...settingsStore }));
      React.useEffect(() => {
        settingsListeners.add(setSnapshot);
        return () => settingsListeners.delete(setSnapshot);
      }, []);
      return snapshot;
    }

    // ------------------------------------------------------------------- audio

    let audioContext = null;

    function ensureAudioContext() {
      if (audioContext !== null) return audioContext;
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (typeof Ctor !== 'function') return null;
      try {
        audioContext = new Ctor();
      } catch (_error) {
        audioContext = null;
      }
      return audioContext;
    }

    function unlockAudio() {
      const context = ensureAudioContext();
      if (context && context.state === 'suspended') {
        const resumed = context.resume();
        if (resumed && typeof resumed.catch === 'function') resumed.catch(() => {});
      }
    }

    /** Two short sine notes (A5 → E6) with a soft attack and decay. */
    function playChime(force) {
      const settings = readSettings();
      if (force !== true && settings.enabled !== true) return;
      const context = ensureAudioContext();
      if (context === null) return;
      if (context.state === 'suspended') unlockAudio();
      const start = context.currentTime + 0.02;
      const volume = Math.max(0.05, Math.min(1, settings.volume));
      const notes = [
        { freq: 880, at: 0, length: 0.3 },
        { freq: 1318.5, at: 0.14, length: 0.42 },
      ];
      for (const note of notes) {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.value = note.freq;
        const begin = start + note.at;
        gain.gain.setValueAtTime(0.0001, begin);
        gain.gain.exponentialRampToValueAtTime(0.22 * volume, begin + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, begin + note.length);
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start(begin);
        oscillator.stop(begin + note.length + 0.02);
      }
    }

    // ---------------------------------------------------------- pricing clock

    /**
     * DeepSeek's published billing schedule (see the official pricing page):
     * peak = Beijing time Monday–Friday, 09:00–12:00 and 14:00–18:00, statutory
     * holidays excluded; every other time is off-peak and costs half of peak.
     * China has no DST, so a fixed +08:00 offset is exact.
     */
    const PRICING = {
      utcOffsetMinutes: 480,
      peakWindows: [
        [9 * 60, 12 * 60],
        [14 * 60, 18 * 60],
      ],
      /** 2026 statutory holidays (国办发明电〔2025〕7号), keyed by Beijing date. */
      holidays: {
        '2026-01-01': '元旦',
        '2026-01-02': '元旦',
        '2026-01-03': '元旦',
        '2026-02-15': '春节',
        '2026-02-16': '春节',
        '2026-02-17': '春节',
        '2026-02-18': '春节',
        '2026-02-19': '春节',
        '2026-02-20': '春节',
        '2026-02-21': '春节',
        '2026-02-22': '春节',
        '2026-02-23': '春节',
        '2026-04-04': '清明节',
        '2026-04-05': '清明节',
        '2026-04-06': '清明节',
        '2026-05-01': '劳动节',
        '2026-05-02': '劳动节',
        '2026-05-03': '劳动节',
        '2026-05-04': '劳动节',
        '2026-05-05': '劳动节',
        '2026-06-19': '端午节',
        '2026-06-20': '端午节',
        '2026-06-21': '端午节',
        '2026-09-25': '中秋节',
        '2026-09-26': '中秋节',
        '2026-09-27': '中秋节',
        '2026-10-01': '国庆节',
        '2026-10-02': '国庆节',
        '2026-10-03': '国庆节',
        '2026-10-04': '国庆节',
        '2026-10-05': '国庆节',
        '2026-10-06': '国庆节',
        '2026-10-07': '国庆节',
      },
      /** Years whose statutory-holiday list is built in. */
      coveredYears: [2026],
    };

    const DAY_MS = 86400000;
    /** Server clock minus browser clock; billing windows follow the server's clock. */
    let serverSkewMs = 0;

    function pad2(value) {
      return String(value).padStart(2, '0');
    }

    /** Beijing calendar parts of one instant. */
    function beijingParts(ms) {
      const shifted = new Date(ms + PRICING.utcOffsetMinutes * 60000);
      return {
        year: shifted.getUTCFullYear(),
        month: shifted.getUTCMonth() + 1,
        day: shifted.getUTCDate(),
        weekday: shifted.getUTCDay(),
        minutes: shifted.getUTCHours() * 60 + shifted.getUTCMinutes(),
        seconds: shifted.getUTCSeconds(),
      };
    }

    function dateKey(year, month, day) {
      return `${year}-${pad2(month)}-${pad2(day)}`;
    }

    /** Classify one Beijing calendar day: holiday, weekend, or workday. */
    function dayInfo(year, month, day, weekday) {
      const key = dateKey(year, month, day);
      const holiday = PRICING.holidays[key];
      if (holiday !== undefined) return { key, kind: 'holiday', name: holiday, peak: false };
      if (weekday === 0 || weekday === 6) return { key, kind: 'weekend', name: undefined, peak: false };
      return { key, kind: 'workday', name: undefined, peak: true };
    }

    /** Contiguous billing segments for today through the next seven days. */
    function pricingSegments(nowMs) {
      const parts = beijingParts(nowMs);
      const utcMidnight = Date.UTC(parts.year, parts.month - 1, parts.day);
      const midnightOf = (offset) => utcMidnight + offset * DAY_MS - PRICING.utcOffsetMinutes * 60000;
      const boundaries = [0, ...PRICING.peakWindows.flat(), 24 * 60];
      const segments = [];
      const push = (start, end, mode, info) => {
        const last = segments[segments.length - 1];
        if (last !== undefined && last.end === start && last.mode === mode) {
          last.end = end;
          return;
        }
        segments.push({ start, end, mode, day: info.key, dayKind: info.kind, dayName: info.name });
      };
      for (let offset = 0; offset <= 7; offset += 1) {
        const start = midnightOf(offset);
        const dayParts = beijingParts(start + 60000);
        const info = dayInfo(dayParts.year, dayParts.month, dayParts.day, dayParts.weekday);
        if (!info.peak) {
          push(start, start + DAY_MS, 'off-peak', info);
          continue;
        }
        for (let index = 0; index < boundaries.length - 1; index += 1) {
          const slotStart = boundaries[index];
          const slotEnd = boundaries[index + 1];
          const peak = PRICING.peakWindows.some(([from, to]) => slotStart >= from && slotEnd <= to);
          push(start + slotStart * 60000, start + slotEnd * 60000, peak ? 'peak' : 'off-peak', info);
        }
      }
      return segments;
    }

    /** Everything the panel needs to describe the current billing window. */
    function pricingSummary(nowMs) {
      const parts = beijingParts(nowMs);
      const segments = pricingSegments(nowMs);
      const index = segments.findIndex((segment) => nowMs >= segment.start && nowMs < segment.end);
      const current = index >= 0 ? segments[index] : segments[0];
      const next = index >= 0 ? segments[index + 1] : segments[1];
      const todayInfo = dayInfo(parts.year, parts.month, parts.day, parts.weekday);
      const todayStart = Date.UTC(parts.year, parts.month - 1, parts.day) - PRICING.utcOffsetMinutes * 60000;
      const todayEnd = todayStart + DAY_MS;
      const todaySegments = segments
        .filter((segment) => segment.end > todayStart && segment.start < todayEnd)
        .map((segment) => ({
          start: Math.max(segment.start, todayStart),
          end: Math.min(segment.end, todayEnd),
          mode: segment.mode,
        }));
      return {
        nowMs,
        beijing: parts,
        mode: current !== undefined ? current.mode : 'off-peak',
        current,
        next,
        todayInfo,
        todaySegments,
        covered: PRICING.coveredYears.includes(parts.year),
      };
    }

    function clockText(ms) {
      const parts = beijingParts(ms);
      return `${pad2(Math.floor(parts.minutes / 60))}:${pad2(parts.minutes % 60)}`;
    }

    function clockWithSecondsText(ms) {
      const parts = beijingParts(ms);
      return `${clockText(ms)}:${pad2(parts.seconds)}`;
    }

    /** `1天 03:15:20` above a day, `07:46:12` below it. */
    function countdownText(ms) {
      const total = Math.max(0, Math.floor(ms / 1000));
      const days = Math.floor(total / 86400);
      const hours = Math.floor((total % 86400) / 3600);
      const minutes = Math.floor((total % 3600) / 60);
      const seconds = total % 60;
      const clock = `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;
      return days > 0 ? `${days}天 ${clock}` : clock;
    }

    /** Replace `{name}` placeholders without pulling in a formatter. */
    function fill(template, values) {
      let text = template;
      for (const [key, value] of Object.entries(values)) text = text.split(`{${key}}`).join(String(value));
      return text;
    }

    // ------------------------------------------------------------- spend math

    /** Official 2026 DeepSeek prices, CNY per million tokens: [off-peak, peak]. */
    const PRICES = {
      flash: { cacheHit: [0.02, 0.04], cacheMiss: [1, 2], output: [4, 8] },
      pro: { cacheHit: [0.15, 0.3], cacheMiss: [4.5, 9], output: [13.5, 27] },
    };
    /** Peak hours are whole hours, so an hour bucket maps 1:1 to a price slot. */
    const PEAK_HOURS = new Set([9, 10, 11, 14, 15, 16, 17]);

    /** Price family of one model id, or undefined when the id is unknown. */
    function priceFamily(model) {
      const id = String(model === null || model === undefined ? '' : model).toLowerCase();
      if (id.includes('pro')) return 'pro';
      if (id.includes('flash')) return 'flash';
      return undefined;
    }

    function tokensOf(bucket, key) {
      const value = Number(bucket ? bucket[key] : 0);
      return Number.isFinite(value) && value > 0 ? value : 0;
    }

    /**
     * Price today's hour buckets with the current schedule.
     * Returns null when the host sent no ledger, or `{ pending: true }` while it
     * is still collecting, otherwise the totals and per-slot split.
     */
    function usageCost(usage, todayInfo) {
      if (usage === null || usage === undefined || typeof usage !== 'object') return null;
      if (usage.pending === true) return { pending: true };
      if (!Array.isArray(usage.hours)) return null;
      const offDay = todayInfo === undefined || todayInfo.kind !== 'workday';
      const totals = {
        amount: 0,
        peak: 0,
        offPeak: 0,
        input: 0,
        cacheRead: 0,
        cacheWrite: 0,
        output: 0,
        requests: 0,
        sessions: Number(usage.sessions) || 0,
        unknownModels: [],
        searchCalls: 0,
        searchFee: 0,
      };
      for (const bucket of usage.hours) {
        const input = tokensOf(bucket, 'input');
        const cacheRead = tokensOf(bucket, 'cacheRead');
        const cacheWrite = tokensOf(bucket, 'cacheWrite');
        const output = tokensOf(bucket, 'output');
        totals.input += input;
        totals.cacheRead += cacheRead;
        totals.cacheWrite += cacheWrite;
        totals.output += output;
        totals.requests += tokensOf(bucket, 'requests');
        const family = priceFamily(bucket.model);
        if (family === undefined) {
          const model = String(bucket.model === undefined ? 'unknown' : bucket.model);
          if (!totals.unknownModels.includes(model)) totals.unknownModels.push(model);
          continue;
        }
        const hour = Number(bucket.hour);
        const peak = offDay !== true && PEAK_HOURS.has(hour);
        const slot = peak ? 1 : 0;
        const price = PRICES[family];
        // DeepSeek bills cache writes at the cache-miss input rate (usually zero).
        const amount =
          (input * price.cacheMiss[slot] +
            cacheRead * price.cacheHit[slot] +
            cacheWrite * price.cacheMiss[slot] +
            output * price.output[slot]) /
          1000000;
        totals.amount += amount;
        if (peak) totals.peak += amount;
        else totals.offPeak += amount;
      }
      const searchCounts = usage.search !== null && typeof usage.search === 'object' ? usage.search : {};
      totals.searchCalls = (Number(searchCounts.web_search) || 0) + (Number(searchCounts.web_fetch) || 0);
      // Search and Fetch bill per successful request: ¥5 per 1000 calls.
      totals.searchFee = (totals.searchCalls * 5) / 1000;
      totals.amount = Math.round((totals.amount + totals.searchFee) * 1e6) / 1e6;
      return totals;
    }

    /** Money with enough decimals to keep a tiny day visible. */
    function formatCost(value) {
      const number = Number(value);
      if (!Number.isFinite(number)) return '—';
      if (number === 0) return '¥0.00';
      if (Math.abs(number) < 0.01) return `¥${number.toFixed(4)}`;
      if (Math.abs(number) < 1) return `¥${number.toFixed(3)}`;
      return `¥${number.toFixed(2)}`;
    }

    /** Compact amount for the sidebar label: `65`, `1.8`, `12.34`. */
    function formatAmount(value) {
      const number = Number(value);
      return Number.isFinite(number) ? String(Number(number.toFixed(2))) : '0';
    }

    function formatTokens(value) {
      const number = Number(value);
      return Number.isFinite(number) ? Math.round(number).toLocaleString('en-US') : '0';
    }

    /** Sidebar label notifier installed by `apply`; the balance store calls it. */
    let requestPanelLabel = null;
    /** Last label text pushed to the sidebar, to avoid needless re-projections. */
    let lastPanelLabel = null;

    /**
     * Resolve the label the sidebar shows for this panel:
     * `余额：65（1.8）` — remaining balance, then today's spend.
     * Any failure falls back to the plain name so the sidebar's label projector
     * never breaks.
     */
    function panelLabel(t) {
      try {
        const data = balanceStore.data;
        const wallets = data !== null && Array.isArray(data.wallets) ? data.wallets : [];
        if (wallets.length === 0) return t('panel');
        const balance = formatAmount(wallets[0].total);
        const pricing = pricingSummary(Date.now() + serverSkewMs);
        const cost = usageCost(data.todayUsage, pricing.todayInfo);
        if (cost === null || cost.pending === true) {
          return fill(t('labelPending'), { balance });
        }
        if (!(cost.amount > 0)) return fill(t('labelPending'), { balance });
        return fill(t('labelTemplate'), { balance, spend: formatAmount(cost.amount) });
      } catch (_error) {
        return t('panel');
      }
    }

    // ----------------------------------------------------------- balance store

    const balanceStore = {
      status: 'idle',
      data: null,
      error: null,
      loading: false,
      fetchedAt: 0,
    };
    const balanceListeners = new Set();
    let balanceTimer = 0;
    let balanceInflight = false;

    function emitBalance() {
      const snapshot = { ...balanceStore };
      balanceListeners.forEach((listener) => listener(snapshot));
      if (requestPanelLabel !== null) requestPanelLabel();
    }

    async function refreshBalance(force) {
      if (balanceInflight) return;
      balanceInflight = true;
      balanceStore.loading = true;
      emitBalance();
      try {
        const response = await fetch(force === true ? `${BALANCE_ENDPOINT}?force=1` : BALANCE_ENDPOINT, {
          method: 'GET',
          headers: { accept: 'application/json' },
          credentials: 'same-origin',
          cache: 'no-store',
        });
        if (response.status === 401 || response.status === 403) {
          throw new Error('未授权：刷新页面重新连接 Harness 后再试。');
        }
        const body = await response.json().catch(() => null);
        if (body === null || typeof body !== 'object') {
          throw new Error(`余额接口返回了无法解析的内容（HTTP ${response.status}）。`);
        }
        balanceStore.data = body;
        balanceStore.error = body.ok === true ? null : String(body.message || '查询失败');
        balanceStore.status = body.ok === true ? 'ready' : body.code === 'no-key' ? 'unconfigured' : 'error';
        balanceStore.fetchedAt = Date.now();
        const serverNow = Number(body.serverNow !== undefined ? body.serverNow : body.fetchedAt);
        if (Number.isFinite(serverNow) && serverNow > 0) serverSkewMs = serverNow - Date.now();
      } catch (error) {
        balanceStore.status = 'error';
        balanceStore.error = error && error.message ? error.message : String(error);
      } finally {
        balanceInflight = false;
        balanceStore.loading = false;
        emitBalance();
      }
    }

    function subscribeBalance(listener) {
      balanceListeners.add(listener);
      if (balanceListeners.size === 1) {
        refreshBalance(false);
        balanceTimer = window.setInterval(() => refreshBalance(false), POLL_MS);
        if (typeof document !== 'undefined') {
          const onVisible = () => {
            if (document.visibilityState === 'visible') refreshBalance(false);
          };
          document.addEventListener('visibilitychange', onVisible);
          subscribeBalance.onVisible = onVisible;
        }
      }
      return () => {
        balanceListeners.delete(listener);
        if (balanceListeners.size === 0) {
          if (balanceTimer !== 0) {
            window.clearInterval(balanceTimer);
            balanceTimer = 0;
          }
          if (typeof document !== 'undefined' && subscribeBalance.onVisible) {
            document.removeEventListener('visibilitychange', subscribeBalance.onVisible);
            subscribeBalance.onVisible = null;
          }
        }
      };
    }

    function useBalance() {
      const [snapshot, setSnapshot] = React.useState(() => ({ ...balanceStore }));
      React.useEffect(() => subscribeBalance(setSnapshot), []);
      return snapshot;
    }

    /** Billing clock: one tick per second, anchored to the server clock. */
    function useServerClock() {
      const [nowMs, setNowMs] = React.useState(() => Date.now() + serverSkewMs);
      React.useEffect(() => {
        const timer = window.setInterval(() => setNowMs(Date.now() + serverSkewMs), 1000);
        return () => window.clearInterval(timer);
      }, []);
      return nowMs;
    }

    /** `09:00–12:00` within one Beijing day, `11-06 18:00–11-09 09:00` across days. */
    function windowText(segment) {
      const startParts = beijingParts(segment.start);
      const endParts = beijingParts(segment.end);
      const endIsMidnight = endParts.minutes === 0 && endParts.seconds === 0;
      const endDay = endIsMidnight ? beijingParts(segment.end - 60000) : endParts;
      const endClock = endIsMidnight ? '24:00' : clockText(segment.end);
      const sameDay =
        startParts.year === endDay.year && startParts.month === endDay.month && startParts.day === endDay.day;
      const startClock = clockText(segment.start);
      if (sameDay) return `${startClock}–${endClock}`;
      return `${pad2(startParts.month)}-${pad2(startParts.day)} ${startClock}–${pad2(endDay.month)}-${pad2(endDay.day)} ${endClock}`;
    }

    /** Lowest numeric wallet total, or undefined when no wallet parsed. */
    function lowestTotal(data) {
      if (data === null || !Array.isArray(data.wallets)) return undefined;
      let lowest;
      for (const wall of data.wallets) {
        const value = Number(wall && wall.total);
        if (!Number.isFinite(value)) continue;
        if (lowest === undefined || value < lowest) lowest = value;
      }
      return lowest;
    }

    function formatMoney(value) {
      const number = Number(value);
      if (!Number.isFinite(number)) return String(value ?? '0');
      return number.toFixed(2);
    }

    function symbolOf(currency) {
      return currencySymbols[currency] || '';
    }

    function formatClock(timestamp) {
      if (!timestamp) return '—';
      try {
        return new Date(timestamp).toLocaleTimeString([], { hour12: false });
      } catch (_error) {
        return new Date(timestamp).toISOString();
      }
    }

    // ------------------------------------------------------------------- styles

    const css = `
.qc-page{box-sizing:border-box;height:100%;overflow:auto;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);padding:32px 40px;font-size:14px;line-height:1.5}
.qc-inner{max-width:720px;margin:0 auto;display:flex;flex-direction:column;gap:18px}
.qc-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px}
.qc-head-title{margin:0;font-size:20px;font-weight:600;letter-spacing:-0.01em}
.qc-head-sub{margin:6px 0 0;font-size:13px;color:var(--dsw-alias-label-secondary)}
.qc-card{background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);border-radius:12px;padding:18px 20px;display:flex;flex-direction:column;gap:12px}
.qc-card-head{display:flex;align-items:center;justify-content:space-between;gap:12px}
.qc-card-title{font-size:12px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--dsw-alias-label-secondary)}
.qc-clock{margin-left:auto;font-size:12px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.qc-mode-row{display:flex;align-items:center;gap:14px;flex-wrap:wrap}
.qc-mode{font-size:24px;font-weight:650;letter-spacing:-0.01em;line-height:1.2}
.qc-mode-offpeak{color:var(--dsw-alias-state-success-primary)}
.qc-mode-peak{color:var(--dsw-alias-state-warn-primary)}
.qc-countdown{font-size:13px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.qc-phone{display:flex;flex-direction:column;gap:8px;align-items:flex-start}
.qc-url{display:block;width:100%;box-sizing:border-box;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;line-height:1.5;word-break:break-all;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1);border-radius:8px;padding:8px 10px;color:var(--dsw-alias-label-primary)}
.qc-timeline{display:flex;flex-wrap:wrap;gap:6px}
.qc-chip{font-size:12px;line-height:18px;padding:2px 8px;border-radius:999px;border:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;white-space:nowrap}
.qc-chip-peak{border-color:color-mix(in srgb, var(--dsw-alias-state-warn-primary) 45%, transparent)}
.qc-chip-current{border-color:var(--dsw-alias-brand-primary);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font-weight:600}
.qc-wallet{display:flex;flex-direction:column;gap:10px}
.qc-amount{display:flex;align-items:baseline;gap:10px}
.qc-amount-value{font-size:34px;font-weight:650;font-variant-numeric:tabular-nums;letter-spacing:-0.01em}
.qc-amount-warn{color:var(--dsw-alias-state-warn-primary)}
.qc-amount-unit{font-size:13px;color:var(--dsw-alias-label-secondary)}
.qc-rows{display:flex;flex-direction:column;gap:6px;border-top:1px solid var(--dsw-alias-border-l1);padding-top:10px}
.qc-row{display:flex;align-items:center;justify-content:space-between;gap:16px;font-size:13px;color:var(--dsw-alias-label-secondary)}
.qc-row-value{color:var(--dsw-alias-label-primary);font-variant-numeric:tabular-nums;display:flex;align-items:center;gap:8px}
.qc-hint{margin:0;font-size:13px;color:var(--dsw-alias-label-secondary)}
.qc-error{margin:0;font-size:13px;color:var(--dsw-alias-state-error-primary);white-space:pre-wrap;word-break:break-word}
.qc-btn{border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);border-radius:8px;padding:6px 12px;font:inherit;font-size:13px;cursor:pointer;transition:background .12s}
.qc-btn:disabled{opacity:.55;cursor:default}
@media (hover:hover){.qc-btn:not(:disabled):hover{background:var(--dsw-alias-bg-base)}}
.qc-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.qc-check{display:flex;align-items:center;gap:9px;font-size:13px;cursor:pointer}
.qc-check input{width:16px;height:16px;margin:0;accent-color:var(--dsw-alias-brand-primary);cursor:pointer}
.qc-volume{display:flex;align-items:center;gap:12px;font-size:13px;color:var(--dsw-alias-label-secondary)}
.qc-range{flex:0 0 180px;margin:0;accent-color:var(--dsw-alias-brand-primary);cursor:pointer}
.qc-dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--dsw-alias-state-warn-primary)}
.qc-dot-ok{background:var(--dsw-alias-state-success-primary)}
.qc-mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12.5px}
`;

    // ------------------------------------------------------------------ pieces

    function InfoRow(label, value) {
      return h('div', { className: 'qc-row' }, h('span', null, label), h('span', { className: 'qc-row-value' }, value));
    }

    function PricingSection({ t, pricing }) {
      const offPeak = pricing.mode === 'off-peak';
      const next = pricing.next;
      const nextMode = next !== undefined ? (next.mode === 'off-peak' ? t('offPeakShort') : t('peakShort')) : '';
      const todayName =
        pricing.todayInfo.kind === 'holiday'
          ? `${pricing.todayInfo.name}${t('holidaySuffix')}`
          : pricing.todayInfo.kind === 'weekend'
            ? t('weekend')
            : t('workday');
      const chips = pricing.todaySegments.map((segment, index) => {
        const current = pricing.nowMs >= segment.start && pricing.nowMs < segment.end;
        const peak = segment.mode === 'peak';
        return h(
          'span',
          {
            key: `${segment.start}-${index}`,
            className: [
              'qc-chip',
              peak ? 'qc-chip-peak' : 'qc-chip-offpeak',
              current ? 'qc-chip-current' : '',
            ]
              .filter(Boolean)
              .join(' '),
          },
          `${windowText(segment)} ${peak ? t('peakShort') : t('offPeakShort')}`,
        );
      });
      return h(
        'section',
        { className: 'qc-card qc-pricing', 'data-mode': pricing.mode },
        h(
          'div',
          { className: 'qc-card-head' },
          h('span', { className: 'qc-card-title' }, t('pricing')),
          h('span', { className: 'qc-clock' }, `${clockWithSecondsText(pricing.nowMs)} ${t('beijingTime')}`),
        ),
        h(
          'div',
          { className: 'qc-mode-row' },
          h('span', { className: offPeak ? 'qc-mode qc-mode-offpeak' : 'qc-mode qc-mode-peak' }, offPeak ? t('offPeak') : t('peak')),
          next !== undefined
            ? h(
                'span',
                { className: 'qc-countdown' },
                fill(t('countdown'), { target: nextMode, time: countdownText(next.start - pricing.nowMs) }),
              )
            : null,
        ),
        h(
          'div',
          { className: 'qc-rows' },
          InfoRow(t('todayKind'), todayName),
          InfoRow(t('currentWindow'), windowText(pricing.current)),
          next !== undefined ? InfoRow(t('nextChange'), `${clockText(next.start)}（${nextMode}）`) : null,
        ),
        h('div', { className: 'qc-timeline' }, ...chips),
        pricing.covered ? null : h('p', { className: 'qc-hint' }, fill(t('coverageHint'), { year: pricing.beijing.year })),
        h('p', { className: 'qc-hint' }, t('pricingRule')),
      );
    }

    function PhoneSection({ t }) {
      const [state, setState] = React.useState({ status: 'loading', url: '', message: '' });
      const [copied, setCopied] = React.useState(false);
      React.useEffect(() => {
        let alive = true;
        fetch(PHONE_ENDPOINT, {
          headers: { accept: 'application/json' },
          credentials: 'same-origin',
          cache: 'no-store',
        })
          .then((response) => response.json())
          .then((body) => {
            if (alive !== true) return;
            if (body !== null && body !== undefined && body.ok === true && typeof body.url === 'string') {
              setState({ status: 'ready', url: body.url, message: '' });
            } else {
              setState({ status: 'error', url: '', message: String((body && body.message) || 'error') });
            }
          })
          .catch((error) => {
            if (alive === true) setState({ status: 'error', url: '', message: String((error && error.message) || error) });
          });
        return () => {
          alive = false;
        };
      }, []);
      const copy = () => {
        if (state.url === '') return;
        try {
          const clipboard = navigator.clipboard;
          if (clipboard !== undefined && typeof clipboard.writeText === 'function') {
            clipboard.writeText(state.url).then(
              () => {
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1500);
              },
              () => {},
            );
          }
        } catch (_error) {
          // A blocked clipboard leaves the URL visible for manual copying.
        }
      };
      return h(
        'section',
        { className: 'qc-card' },
        h('span', { className: 'qc-card-title' }, t('phoneAccess')),
        state.status === 'loading'
          ? h('p', { className: 'qc-hint' }, t('phoneLoading'))
          : state.status === 'error'
            ? h('p', { className: 'qc-error' }, fill(t('phoneFailed'), { message: state.message }))
            : h(
                'div',
                { className: 'qc-phone' },
                h('code', { className: 'qc-url' }, state.url),
                h('button', { className: 'qc-btn', type: 'button', onClick: copy }, copied ? t('copied') : t('copy')),
              ),
        h('p', { className: 'qc-hint' }, t('phoneHint')),
      );
    }

    function TodaySpendSection({ t, balance, pricing }) {
      const usage = balance.data !== null && balance.data !== undefined ? balance.data.todayUsage : undefined;
      const cost = usageCost(usage, pricing.todayInfo);
      const rows = [];
      if (cost === null || cost.pending === true) {
        rows.push(h('p', { className: 'qc-hint', key: 'pending' }, t('usagePending')));
      } else if (cost.requests === 0) {
        rows.push(h('p', { className: 'qc-hint', key: 'empty' }, t('usageEmpty')));
      } else {
        rows.push(
          h(
            'div',
            { className: 'qc-amount', key: 'amount' },
            h('span', { className: 'qc-amount-value' }, formatCost(cost.amount)),
            h('span', { className: 'qc-amount-unit' }, t('todayTotal')),
          ),
          h(
            'div',
            { className: 'qc-rows', key: 'rows' },
            InfoRow(t('peakSpend'), formatCost(cost.peak)),
            InfoRow(t('offPeakSpend'), formatCost(cost.offPeak)),
            InfoRow(`${t('requestsLabel')} / ${t('sessionsLabel')}`, `${formatTokens(cost.requests)} / ${formatTokens(cost.sessions)}`),
            InfoRow(t('inputMiss'), formatTokens(cost.input)),
            InfoRow(t('inputCache'), formatTokens(cost.cacheRead)),
            InfoRow(t('outputLabel'), formatTokens(cost.output)),
            cost.searchCalls > 0
              ? InfoRow(t('searchFeeLabel'), `${formatTokens(cost.searchCalls)} × ¥0.005 · ${formatCost(cost.searchFee)}`)
              : null,
          ),
        );
        if (cost.unknownModels.length > 0) {
          rows.push(h('p', { className: 'qc-hint', key: 'unknown' }, `${t('unknownModel')}: ${cost.unknownModels.join(', ')}`));
        }
      }
      return h(
        'section',
        { className: 'qc-card' },
        h(
          'div',
          { className: 'qc-card-head' },
          h('span', { className: 'qc-card-title' }, t('todaySpend')),
          h('span', { className: 'qc-clock' }, t('priceEstimate')),
        ),
        ...rows,
        h('p', { className: 'qc-hint' }, t('usageHint')),
      );
    }

    function BalanceSection({ t, balance }) {
      const data = balance.data;
      const wallets = data !== null && Array.isArray(data.wallets) ? data.wallets : [];
      const lowest = lowestTotal(data);
      const low = lowest !== undefined && lowest < LOW_BALANCE;
      const rows = [];
      if (balance.status === 'idle') {
        rows.push(h('p', { className: 'qc-hint', key: 'loading' }, t('loading')));
      }
      if (balance.status === 'unconfigured') {
        rows.push(h('p', { className: 'qc-error', key: 'unconfigured' }, t('unconfigured')));
      }
      if (balance.status === 'error' && balance.error) {
        rows.push(h('p', { className: 'qc-error', key: 'error' }, balance.error));
      }
      if (wallets.length === 0 && balance.status === 'ready') {
        rows.push(h('p', { className: 'qc-hint', key: 'empty' }, t('emptyWallets')));
      }
      const cards = wallets.map((wall, index) => {
        const symbol = symbolOf(wall.currency);
        return h(
          'div',
          { className: 'qc-wallet', key: `${wall.currency}-${index}` },
          h(
            'div',
            { className: 'qc-amount' },
            h('span', { className: low ? 'qc-amount-value qc-amount-warn' : 'qc-amount-value' }, `${symbol}${formatMoney(wall.total)}`),
            h('span', { className: 'qc-amount-unit' }, wall.currency),
          ),
          h(
            'div',
            { className: 'qc-rows' },
            InfoRow(t('toppedUp'), `${symbol}${formatMoney(wall.toppedUp)}`),
            InfoRow(t('granted'), `${symbol}${formatMoney(wall.granted)}`),
          ),
        );
      });
      return h(
        'section',
        { className: 'qc-card' },
        h(
          'div',
          { className: 'qc-card-head' },
          h('span', { className: 'qc-card-title' }, t('balance')),
          h(
            'button',
            {
              className: 'qc-btn',
              type: 'button',
              disabled: balance.loading,
              onClick: () => refreshBalance(true),
            },
            balance.loading ? t('refreshing') : t('refresh'),
          ),
        ),
        ...cards,
        ...rows,
        data !== null && data.ok === true && data.isAvailable === false
          ? h('p', { className: 'qc-error' }, t('unavailable'))
          : null,
      );
    }

    function KeySection({ t, balance }) {
      const data = balance.data;
      const key = data !== null && data.key ? data.key : null;
      return h(
        'section',
        { className: 'qc-card' },
        h('span', { className: 'qc-card-title' }, t('apiKey')),
        h(
          'div',
          { className: 'qc-rows' },
          h(
            'div',
            { className: 'qc-row' },
            h('span', null, t('apiKey')),
            h('span', { className: 'qc-row-value qc-mono' }, key && key.masked ? key.masked : t('unknown')),
          ),
          InfoRow(t('keySource'), key && key.source ? key.source : t('unknown')),
          InfoRow(t('updatedAt'), formatClock(balance.fetchedAt)),
        ),
      );
    }

    function ChimeSection({ t, settings }) {
      const percent = Math.round(settings.volume * 100);
      return h(
        'section',
        { className: 'qc-card' },
        h('span', { className: 'qc-card-title' }, t('chime')),
        h(
          'label',
          { className: 'qc-check' },
          h('input', {
            type: 'checkbox',
            checked: settings.enabled === true,
            onChange: (event) => updateSettings({ enabled: event.target.checked === true }),
          }),
          h('span', null, t('chimeEnable')),
        ),
        h('p', { className: 'qc-hint' }, t('chimeHint')),
        h(
          'div',
          { className: 'qc-volume' },
          h('span', null, t('volume')),
          h('input', {
            className: 'qc-range',
            type: 'range',
            min: 0,
            max: 100,
            step: 5,
            value: percent,
            'aria-label': t('volume'),
            onChange: (event) => updateSettings({ volume: Number(event.target.value) / 100 }),
          }),
          h('span', { className: 'qc-mono' }, `${percent}%`),
        ),
        h(
          'div',
          null,
          h('button', { className: 'qc-btn', type: 'button', onClick: () => playChime(true) }, t('test')),
        ),
      );
    }

    function QuotaPanel(props) {
      const t = typeof props.t === 'function' ? props.t : (key) => key;
      const onBack = typeof props.onBack === 'function' ? props.onBack : undefined;
      const balance = useBalance();
      const settings = useChimeSettings();
      const serverNow = useServerClock();
      const pricing = pricingSummary(serverNow);
      return h(
        'div',
        { className: 'qc-page' },
        h('style', null, css),
        h(
          'div',
          { className: 'qc-inner' },
          h(
            'header',
            { className: 'qc-head' },
            h(
              'div',
              null,
              h('h1', { className: 'qc-head-title' }, t('title')),
              h('p', { className: 'qc-head-sub' }, t('subtitle')),
            ),
            onBack === undefined
              ? null
              : h('button', { className: 'qc-btn', type: 'button', onClick: onBack }, t('back')),
          ),
          h(PricingSection, { t, pricing }),
          h(BalanceSection, { t, balance }),
          h(TodaySpendSection, { t, balance, pricing }),
          h(KeySection, { t, balance }),
          h(PhoneSection, { t }),
          h(ChimeSection, { t, settings }),
        ),
      );
    }

    function QuotaIcon(props) {
      const size = typeof props.size === 'number' && props.size > 0 ? props.size : 20;
      const active = props.active === true;
      const t = typeof props.t === 'function' ? props.t : (key) => key;
      const balance = useBalance();
      const wallets = balance.data !== null && Array.isArray(balance.data.wallets) ? balance.data.wallets : [];
      const lowest = lowestTotal(balance.data);
      const warning = balance.status === 'error' || (lowest !== undefined && lowest < LOW_BALANCE);
      const pricing = pricingSummary(Date.now() + serverSkewMs);
      const modeText = pricing.mode === 'off-peak' ? t('offPeakShort') : t('peakShort');
      const cost = usageCost(balance.data !== null ? balance.data.todayUsage : undefined, pricing.todayInfo);
      const spendText = cost !== null && cost.pending !== true && cost.requests > 0 ? ` · ${t('todaySpend')} ${formatCost(cost.amount)}` : '';
      const tooltip =
        wallets.length === 0
          ? `${t('panel')} · ${modeText}${spendText}`
          : `${t('panel')} · ${modeText} · ${wallets
              .map((wall) => `${symbolOf(wall.currency)}${formatMoney(wall.total)}`)
              .join(' / ')}${spendText}`;
      return h(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 20 20',
          fill: 'none',
          role: 'img',
          'aria-hidden': 'false',
          'aria-label': tooltip,
          focusable: 'false',
          style: { display: 'block', color: 'currentColor' },
        },
        h('title', null, tooltip),
        h('circle', {
          cx: 10,
          cy: 10,
          r: 7.3,
          stroke: 'currentColor',
          strokeWidth: active ? 1.6 : 1.35,
          opacity: active ? 1 : 0.8,
        }),
        h('path', {
          d: 'M7.3 7.1 10 10.4 12.7 7.1',
          stroke: 'currentColor',
          strokeWidth: 1.3,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          opacity: active ? 1 : 0.8,
        }),
        h('path', {
          d: 'M10 10.3v3.2M7.9 10.9h4.2M7.9 12.3h4.2',
          stroke: 'currentColor',
          strokeWidth: 1.3,
          strokeLinecap: 'round',
          opacity: active ? 1 : 0.8,
        }),
        warning
          ? h('circle', {
              cx: 15.4,
              cy: 4.6,
              r: 2.3,
              style: { fill: 'var(--dsw-alias-state-warn-primary)' },
            })
          : null,
      );
    }

    /** Identity selector: standard hooks require an explicit selector function. */
    function identity(value) {
      return value;
    }

    /** Invisible root entry: chime when a non-subagent session stops running. */
    function CompletionChime(props) {
      const statuses = props.useSessionStatus ? props.useSessionStatus(identity) : undefined;
      const sessions = props.useSessions ? props.useSessions(identity) : undefined;
      const previousRunning = React.useRef(new Map());
      React.useEffect(() => {
        if (statuses === undefined || statuses === null) return;
        const next = new Map();
        let finished = false;
        statuses.forEach((status, sessionId) => {
          const running = status ? status.running : undefined;
          next.set(sessionId, running);
          if (previousRunning.current.get(sessionId) === true && running === false) {
            const summary = sessions && sessions.byId ? sessions.byId[sessionId] : undefined;
            if (summary === undefined || summary.origin !== 'subagent') finished = true;
          }
        });
        previousRunning.current = next;
        if (finished) playChime(false);
      }, [statuses, sessions]);
      return null;
    }

    // -------------------------------------------------------------------- apply

    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, dicts), 'quota-chime: dictionaries');
      const t = ctx.locale.bind(NS);

      /**
       * The sidebar re-reads registered label thunks only on slot mutations and
       * locale notifications. A dictionary registration publishes such a
       * notification without changing the active language, so re-registering one
       * throwaway namespace makes the sidebar pick up the new balance label.
       */
      let labelNudge = null;
      requestPanelLabel = () => {
        const next = panelLabel(t);
        if (next === lastPanelLabel) return;
        lastPanelLabel = next;
        try {
          if (labelNudge !== null) labelNudge();
          labelNudge = ctx.locale.register(`${NS}.relabel`, { en: { tick: '1' } });
        } catch (_error) {
          // A failed nudge only delays the next label refresh.
        }
      };
      ctx.effect(
        () => () => {
          if (labelNudge !== null) labelNudge();
          labelNudge = null;
          requestPanelLabel = null;
          lastPanelLabel = null;
        },
        'quota-chime: label notifier',
      );

      const layout = ctx.get('layout');
      /** Return the centre column to the Conversation, as shipped panels do on navigation. */
      const onBack = () => {
        try {
          layout?.selectPanel(null);
        } catch (_error) {
          // A missing layout service only loses this shortcut.
        }
      };

      // Audio starts suspended until the page has seen a gesture.
      ctx.effect(() => {
        const handler = () => unlockAudio();
        document.addEventListener('pointerdown', handler, true);
        document.addEventListener('keydown', handler, true);
        return () => {
          document.removeEventListener('pointerdown', handler, true);
          document.removeEventListener('keydown', handler, true);
        };
      }, 'quota-chime: audio unlock');

      ctx.slots.inject('main', () =>
        ctx.slots.register({ name: 'main', key: PANEL_ID, locale: NS, inject: () => ({ t, onBack }) }, QuotaPanel),
      );
      ctx.slots.inject('sidebar.panellist', () =>
        ctx.slots.register(
          { name: 'sidebar.panellist', id: PANEL_ID, order: 20, locale: NS, label: () => panelLabel(t), inject: () => ({ t }) },
          QuotaIcon,
        ),
      );
      ctx.slots.inject('shell.overlay', () =>
        ctx.slots.register({ name: 'shell.overlay', id: 'quota-chime.chime', order: 100 }, CompletionChime),
      );
    }

    return { inject: ['slots', 'locale'], apply };
  },
});
