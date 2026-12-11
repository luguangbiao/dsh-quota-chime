/**
 * Headless smoke test for the quota-chime client bundle.
 *
 * It loads client.js in a VM with a fake module loader, runs `apply` against a
 * fake slot context, then calls the captured components with a fake React and
 * fake browser services. It catches render/effect logic errors that would
 * otherwise only surface as an abdicated slot entry.
 */
import fs from 'node:fs';
import vm from 'node:vm';

const file = new URL('../client.js', import.meta.url);
const source = fs.readFileSync(file, 'utf8');

let loaded;
const window = {};
window.__ModuleLoader__ = {
  load(entry) {
    loaded = entry;
  },
};

const createdOscillators = [];

/** Fake Web Audio API. */
class FakeParam {
  setValueAtTime() {}
  exponentialRampToValueAtTime() {}
}
class FakeNode {
  connect() {
    return this;
  }
}
class FakeOscillator extends FakeNode {
  constructor() {
    super();
    this.type = 'sine';
    this.frequency = { value: 0 };
  }
  start() {}
  stop() {}
}
class FakeGain extends FakeNode {
  constructor() {
    super();
    this.gain = new FakeParam();
  }
}
class FakeAudioContext {
  constructor() {
    this.state = 'running';
    this.currentTime = 0;
    this.destination = new FakeNode();
  }
  createOscillator() {
    const osc = new FakeOscillator();
    createdOscillators.push(osc);
    return osc;
  }
  createGain() {
    return new FakeGain();
  }
  resume() {
    return Promise.resolve();
  }
}
window.AudioContext = FakeAudioContext;

window.localStorage = { getItem: () => null, setItem: () => {} };
window.setInterval = () => 0;
window.clearInterval = () => {};

let clockMs = Date.now();
class FakeDate extends Date {
  constructor(...args) {
    if (args.length === 0) super(clockMs);
    else super(...args);
  }
  static now() {
    return clockMs;
  }
}

const sandbox = {
  window,
  console,
  setTimeout,
  clearTimeout,
  setInterval: () => 0,
  clearInterval: () => {},
  Promise,
  URL,
  JSON,
  Math,
  Number,
  String,
  Object,
  Array,
  Error,
  Date: FakeDate,
  document: {
    visibilityState: 'visible',
    addEventListener: () => {},
    removeEventListener: () => {},
  },
  fetch: async (url) => {
    if (String(url).includes('/quota-chime/phone')) {
      return {
        status: 200,
        ok: true,
        json: async () => ({
          ok: true,
          url: 'http://192.168.3.9:3080/?token=test-token',
          advertised: 'http://192.168.3.9:3080/',
        }),
      };
    }
    return {
      status: 200,
      ok: true,
      json: async () => ({
        ok: true,
        configured: true,
        isAvailable: true,
        wallets: [{ currency: 'CNY', total: '5.67', toppedUp: '5.67', granted: '0.00' }],
        key: { masked: 'sk-c9845…abcd', source: 'env' },
        fetchedAt: clockMs,
        todayUsage: {
          startMs: clockMs - 12 * 3600 * 1000,
          endMs: clockMs + 12 * 3600 * 1000,
          sessions: 2,
          search: { web_search: 2, web_fetch: 2 },
          hours: [
            { hour: 10, model: 'deepseek-flash', input: 1000000, cacheRead: 500000, cacheWrite: 0, output: 100000, requests: 4 },
            { hour: 20, model: 'deepseek-flash', input: 1000000, cacheRead: 0, cacheWrite: 0, output: 100000, requests: 2 },
          ],
        },
      }),
    };
  },
};
sandbox.globalThis = sandbox;

vm.createContext(sandbox);
vm.runInContext(source, sandbox);
if (!loaded || loaded.id !== '@local/dsh-quota-chime') throw new Error('module did not register');

// ---------------------------------------------------------------- fake react

const stateCells = new Map();
const refCells = new Map();
let passId = 0;
let pendingUpdates = 0;
let effects = [];
let currentOwner = null;

function hookCell(store, cursors, component) {
  const key = component;
  let cursor = cursors.get(key);
  if (cursor === undefined || cursor.passId !== passId) {
    cursor = { passId, index: 0 };
    cursors.set(key, cursor);
  }
  const index = cursor.index++;
  let cells = store.get(key);
  if (cells === undefined) {
    cells = [];
    store.set(key, cells);
  }
  return { cells, index };
}

const stateCursors = new Map();
const refCursors = new Map();
const React = {
  createElement(type, props, ...children) {
    const merged = { ...(props || {}) };
    if (children.length === 1) merged.children = children[0];
    else if (children.length > 1) merged.children = children;
    if (typeof type === 'function') {
      const previous = currentOwner;
      currentOwner = type;
      try {
        return type(merged);
      } finally {
        currentOwner = previous;
      }
    }
    return { type, props: merged, children };
  },
  useState(initial) {
    const { cells, index } = hookCell(stateCells, stateCursors, currentOwner);
    if (cells[index] === undefined) cells[index] = typeof initial === 'function' ? initial() : initial;
    const setter = (next) => {
      cells[index] = typeof next === 'function' ? next(cells[index]) : next;
      pendingUpdates += 1;
    };
    return [cells[index], setter];
  },
  useEffect(fn) {
    effects.push(fn);
  },
  useRef(initial) {
    const { cells, index } = hookCell(refCells, refCursors, currentOwner);
    if (cells[index] === undefined) cells[index] = { current: initial };
    return cells[index];
  },
};

function renderPass(component, props) {
  passId += 1;
  pendingUpdates = 0;
  effects = [];
  const tree = React.createElement(component, props);
  const fns = effects;
  effects = [];
  fns.forEach((fn) => fn());
  return tree;
}

function render(component, props) {
  stateCells.clear();
  stateCursors.clear();
  let tree = null;
  for (let index = 0; index < 10; index += 1) {
    tree = renderPass(component, props);
    if (pendingUpdates === 0) break;
  }
  return tree;
}

/** Re-render keeping hook state so an async setState becomes visible. */
function pump(component, props) {
  let tree = null;
  for (let index = 0; index < 10; index += 1) {
    tree = renderPass(component, props);
    if (pendingUpdates === 0) break;
  }
  return tree;
}

const requireFn = (name) => {
  if (name === 'react') return React;
  throw new Error(`unexpected require: ${name}`);
};
const plugin = loaded.factory(requireFn);

// -------------------------------------------------------------- fake context

const registrations = [];
const localeRegistrations = [];
// Translate only the label templates so the asserted label text is the real one.
const labelDict = {
  panel: '额度',
  labelTemplate: '余额：{balance}（{spend}）',
  labelPending: '余额：{balance}',
};
const fakeCtx = {
  effect(fn) {
    return fn();
  },
  get(name) {
    if (name === 'layout') return { selectPanel: () => {} };
    return undefined;
  },
  locale: {
    register: (ns) => {
      localeRegistrations.push(ns);
      return () => {};
    },
    bind: () => (key) => (labelDict[key] !== undefined ? labelDict[key] : key),
  },
  slots: {
    inject: (ownerKey, callback) => callback(),
    register: (options, component) => {
      registrations.push({ options, component });
      return () => {};
    },
  },
};

if (!Array.isArray(plugin.inject)) throw new Error('missing inject list');
plugin.apply(fakeCtx);

const byName = (name) => registrations.find((entry) => entry.options.name === name);
const panel = byName('main');
const icon = byName('sidebar.panellist');
const chime = byName('shell.overlay');
if (!panel || !icon || !chime) throw new Error('missing registrations');
if (panel.options.key !== 'quota-chime') throw new Error('unexpected main key');
if (icon.options.id !== 'quota-chime') throw new Error('unexpected panellist id');
if (typeof icon.options.label !== 'function' || icon.options.label() !== '额度') {
  throw new Error('unexpected panellist label');
}

// Panel: first render starts the balance query, the next renders loaded data.
const panelProps = { t: (key) => key };
if (icon.options.label() !== '额度') throw new Error(`label before data should be the plain name, got ${icon.options.label()}`);
render(panel.component, panelProps);
await new Promise((resolve) => setTimeout(resolve, 0));
if (icon.options.label() !== '余额：5.67（4.24）') {
  throw new Error(`label should carry figures after data arrives, got ${icon.options.label()}`);
}
if (!localeRegistrations.includes('quota-chime.relabel')) {
  throw new Error('the label nudge should re-register its throwaway locale namespace');
}
const panelTree = render(panel.component, panelProps);
const text = JSON.stringify(panelTree);
console.log('DEBUG panel tail:', text.replace(/\\.qc-[^"]*/g,'').slice(-900));
if (!text.includes('¥5.67')) throw new Error('panel did not render the wallet total');
if (!text.includes('sk-c9845…abcd')) throw new Error('panel did not render the masked key');
if (!text.includes('qc-page')) throw new Error('panel did not render its page shell');
await new Promise((resolve) => setTimeout(resolve, 0));
const phoneTree = JSON.stringify(pump(panel.component, panelProps));
if (!phoneTree.includes('http://192.168.3.9:3080/?token=test-token')) {
  throw new Error('panel did not render the phone access URL');
}

// Icon: renders a coin svg, with the warning dot while no balance is loaded.
const iconTree = render(icon.component, { size: 20, active: false });
if (iconTree.type !== 'svg') throw new Error('icon is not an svg');

// Billing window: the official peak rule is exercised at real boundary instants.
function beijingTime(text) {
  // text is a Beijing wall-clock local string without a zone.
  return Date.parse(`${text}+08:00`);
}
function panelAt(instant) {
  clockMs = instant;
  return JSON.stringify(render(panel.component, panelProps));
}
function expectMode(markup, mode, label) {
  if (!markup.includes(`"data-mode":"${mode}"`)) throw new Error(`${label}: expected ${mode}`);
}
function expectWindow(markup, text, label) {
  if (!markup.includes(`"children":"${text}"`)) throw new Error(`${label}: missing window ${text}`);
}

let markup = panelAt(beijingTime('2026-11-05T10:00:00'));
expectMode(markup, 'peak', 'Thursday 10:00');
// Thu: hour 10 peak 2.82 + hour 20 off-peak 1.40 + 4 search/fetch calls 0.02 -> 4.24.
if (!markup.includes('¥4.24')) throw new Error(`Thursday 10:00: expected ¥4.24 spent today: ${markup.slice(0, 0)}`);
if (!markup.includes('4 × ¥0.005')) throw new Error('Thursday 10:00: expected the search/fetch count row');
if (!markup.includes('"children":"¥2.82"')) throw new Error('Thursday 10:00: expected ¥2.82 peak share');
if (!markup.includes('"children":"¥1.40"')) throw new Error('Thursday 10:00: expected ¥1.40 off-peak share');
expectWindow(markup, '09:00–12:00', 'Thursday 10:00');
if (!markup.includes('12:00（offPeakShort）')) throw new Error('Thursday 10:00: next switch should be 12:00 off-peak');

markup = panelAt(beijingTime('2026-11-05T12:30:00'));
expectMode(markup, 'off-peak', 'Thursday 12:30');
expectWindow(markup, '12:00–14:00', 'Thursday 12:30');
if (!markup.includes('14:00（peakShort）')) throw new Error('Thursday 12:30: next switch should be 14:00 peak');

markup = panelAt(beijingTime('2026-11-05T08:59:30'));
expectMode(markup, 'off-peak', 'Thursday 08:59:30');
if (!markup.includes('09:00（peakShort）')) throw new Error('Thursday 08:59:30: peak starts at 09:00');

markup = panelAt(beijingTime('2026-11-05T17:30:00'));
expectMode(markup, 'peak', 'Thursday 17:30');
if (!markup.includes('18:00（offPeakShort）')) throw new Error('Thursday 17:30: off-peak starts at 18:00');

// Weekend is off-peak all day.
markup = panelAt(beijingTime('2026-11-07T10:00:00'));
expectMode(markup, 'off-peak', 'Saturday 10:00');
if (!markup.includes('¥2.83')) throw new Error('Saturday: expected ¥2.83 spent today');
if (!markup.includes('00:00–24:00 offPeakShort')) throw new Error('Saturday should show a full-day off-peak chip');
if (!markup.includes('weekend')) throw new Error('Saturday should be labelled weekend');

// Statutory holidays are off-peak even on a weekday.
markup = panelAt(beijingTime('2026-10-01T10:00:00'));
expectMode(markup, 'off-peak', 'National Day 10:00');
if (!markup.includes('国庆节holidaySuffix')) throw new Error('National Day should be labelled holiday');

markup = panelAt(beijingTime('2026-05-04T10:00:00'));
expectMode(markup, 'off-peak', 'Labour Day 10:00');
if (!markup.includes('劳动节holidaySuffix')) throw new Error('Labour Day should be labelled holiday');

// A regular Monday is peak again, and 12:00 is the midday off-peak slot.
markup = panelAt(beijingTime('2026-11-09T10:00:00'));
expectMode(markup, 'peak', 'Monday 10:00');
markup = panelAt(beijingTime('2026-11-09T12:00:00'));
expectMode(markup, 'off-peak', 'Monday 12:00');

clockMs = Date.now();

// Chime: running true -> false plays two notes for a non-subagent session.
function statusMap(id, running) {
  return new Map([[id, { running, pendingInteraction: undefined, completionUnread: false }]]);
}
const sessionsState = { byId: { 'session-1': { id: 'session-1' } } };
const before = createdOscillators.length;
render(chime.component, {
  useSessionStatus: (selector) => selector(statusMap('session-1', true)),
  useSessions: (selector) => selector(sessionsState),
});
if (createdOscillators.length !== before) throw new Error('chime played before any completion');
render(chime.component, {
  useSessionStatus: (selector) => selector(statusMap('session-1', false)),
  useSessions: (selector) => selector(sessionsState),
});
if (createdOscillators.length !== before + 2) {
  throw new Error(`chime should play two notes, played ${createdOscillators.length - before}`);
}

// A subagent completion stays silent.
const subagentChild = { byId: { 'child-1': { id: 'child-1', origin: 'subagent' } } };
const beforeChild = createdOscillators.length;
render(chime.component, {
  useSessionStatus: (selector) => selector(statusMap('child-1', true)),
  useSessions: (selector) => selector(subagentChild),
});
render(chime.component, {
  useSessionStatus: (selector) => selector(statusMap('child-1', false)),
  useSessions: (selector) => selector(subagentChild),
});
if (createdOscillators.length !== beforeChild) throw new Error('chime played for a subagent session');

// A turn that was already idle when the page opened never chimes.
const beforeIdle = createdOscillators.length;
render(chime.component, {
  useSessionStatus: (selector) => selector(statusMap('session-2', false)),
  useSessions: (selector) => selector({ byId: { 'session-2': { id: 'session-2' } } }),
});
if (createdOscillators.length !== beforeIdle) throw new Error('chime played for an already-idle session');

console.log('client bundle smoke test passed');
console.log('registrations:', registrations.map((entry) => entry.options.name).join(', '));
console.log('panel markup chars:', text.length, '| chime notes:', createdOscillators.length);
