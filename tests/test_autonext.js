// Runs the real content script against a small fake page and clock, to check auto-next on short videos.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'extension', f), 'utf8');

/** A Facebook Reels page. `next()` is called when Speedline presses the Next button. */
function page(settings = {}) {
  let now = 1e12;
  const intervals = [];
  const listeners = {};
  const videos = [];
  const p = { videos, clicks: 0, texts: [], next: () => {} };

  class HTMLMediaElement {}
  class Video extends HTMLMediaElement {
    constructor(duration) {
      super();
      Object.assign(this, { tagName: 'VIDEO', duration, currentTime: 0, paused: false, ended: false, loop: true, playbackRate: 1,
        defaultPlaybackRate: 1, isConnected: true, volume: 1, muted: false, readyState: 4, src: '', currentSrc: '' });
    }
    pause() { this.paused = true; }
    addEventListener() {}
    getBoundingClientRect() { return { left: 0, top: 0, width: 400, height: 700, right: 400, bottom: 700 }; }
    getClientRects() { return [1]; }
    closest() { return null; }
    getRootNode() { return document; }
  }
  const button = { getAttribute: () => null, disabled: false, getClientRects: () => [1], click: () => { p.clicks++; p.next(); } };
  const element = () => ({
    style: {}, classList: { add() {}, remove() {}, toggle() {} }, append() {}, appendChild() {}, remove() {}, setAttribute() {},
    attachShadow: () => element(), addEventListener() {}, set textContent(v) { p.texts.push(v); }, get textContent() { return ''; },
  });
  const document = {
    addEventListener: (type, f) => (listeners[type] = listeners[type] || []).push(f),
    removeEventListener() {}, dispatchEvent() {}, createElement: element, documentElement: element(), body: element(), head: element(),
    visibilityState: 'visible', fullscreenElement: null, activeElement: null, readyState: 'complete',
    querySelector: () => null,
    querySelectorAll: (q) => (/aria-label="Next card"/.test(q) ? [button] : /video/.test(q) ? videos : []),
  };
  p.document = document;
  const window = { addEventListener() {}, removeEventListener() {} };
  window.top = window;
  class FakeDate extends Date { static now() { return now; } }
  const sandbox = {
    window, document, HTMLMediaElement, console, Intl, URL, Date: FakeDate,
    location: { hostname: 'www.facebook.com', pathname: '/reel/1', href: 'https://www.facebook.com/reel/1', ancestorOrigins: [] },
    innerWidth: 1200, innerHeight: 800, performance: { now: () => now },
    MutationObserver: class { observe() {} disconnect() {} },
    KeyboardEvent: class {}, Event: class {}, CustomEvent: class {},
    setInterval: (f, ms) => intervals.push({ f, ms, at: now + ms }), clearInterval() {}, setTimeout: (f, ms) => intervals.push({ f, ms: Infinity, at: now + ms }), clearTimeout() {},
    getComputedStyle: () => ({ visibility: 'visible', display: 'block' }),
    chrome: {
      runtime: { id: 'x', onMessage: { addListener() {} }, sendMessage() {}, lastError: null },
      i18n: { getUILanguage: () => 'en', getMessage: (k, a) => `${k} ${a || ''}`.trim() },
      storage: { sync: { get: (d, c) => c({ ...d, speed: 1, ...settings }), set() {} }, local: { get: (d, c) => c(d), set() {} },
        onChanged: { addListener() {} } },
    },
  };
  vm.runInNewContext(`${read('settings.js')}\n${read('content.js')}`, sandbox);

  p.add = (duration, at = 0) => { const v = new Video(duration); v.currentTime = at; videos.push(v); return v; };
  p.fire = (type, e) => (listeners[type] || []).forEach((f) => f({ isTrusted: true, preventDefault() {}, stopPropagation() {}, ...e }));
  /** Lets time pass: playing videos move on and end like in a browser. */
  p.run = (seconds) => {
    for (let i = 0; i < seconds * 4; i++) {
      now += 250;
      for (const v of videos) {
        if (v.paused || v.ended) continue;
        v.currentTime += 0.25;
        if (v.currentTime < v.duration) continue;
        if (v.loop) v.currentTime = 0;
        else { v.currentTime = v.duration; v.ended = v.paused = true; p.fire('ended', { target: v }); }
      }
      for (const t of intervals) if (now >= t.at) { t.at = now + t.ms; t.f(); }
    }
  };
  p.paused = (kind) => p.texts.filter((x) => String(x).startsWith(kind)).length;
  return p;
}

const tests = {
  'moves on once when a reel ends, even while the ended one stays in the page'() {
    const p = page();
    p.add(10);
    p.next = () => p.add(60);
    p.run(30);
    assert.strictEqual(p.clicks, 1);
  },
  'stops after the chosen number of videos and goes on after a click'() {
    const p = page({ autoNextMaxVideos: 3 });
    p.next = () => { p.videos.length = 0; p.add(10); };
    p.next();
    p.run(100);
    assert.strictEqual(p.clicks, 3);
    assert.strictEqual(p.paused('pausedVideoLimit'), 1);
    p.fire('pointerdown', { target: null });
    p.run(5);
    assert.strictEqual(p.clicks, 4); // left the video it had stopped on
  },
  'stops after the chosen time, on the video that is playing'() {
    const p = page({ autoNextMaxMinutes: 1 });
    const other = p.add(500, 5);
    other.paused = true;
    other.getBoundingClientRect = () => { throw new Error('label shown on the wrong video'); };
    const v = p.add(500);
    p.run(50);
    assert.strictEqual(v.paused, false);
    p.run(20);
    assert.strictEqual(v.paused, true);
    assert.strictEqual(p.paused('pausedTimeLimit'), 1);
  },
  'one element for all videos (YouTube): the next one plays to its end'() {
    const p = page({ autoNextMaxVideos: 2 });
    const v = p.add(60);
    v.currentSrc = 'blob:0';
    p.next = () => { v.nextUp = 3; }; // the next video takes a while to load
    const step = () => {
      p.run(1);
      if (v.nextUp && !--v.nextUp) Object.assign(v, { currentSrc: `blob:${p.clicks}`, duration: 30, currentTime: 0, ended: false, paused: false, loop: true });
    };
    for (let i = 0; i < 80; i++) step();
    assert.strictEqual(p.clicks, 1);
    for (let i = 0; i < 25; i++) step();
    assert.strictEqual(p.clicks, 2);
    assert.strictEqual(v.paused, false);
    for (let i = 0; i < 40; i++) step();
    assert.strictEqual(p.clicks, 2);
    assert.strictEqual(v.paused, true);
  },
  'a hidden tab that ignored Next moves on when it is shown again, once'() {
    const p = page();
    p.document.visibilityState = 'hidden';
    p.add(10);
    p.run(60);
    assert.strictEqual(p.clicks, 1);
    p.document.visibilityState = 'visible';
    p.fire('visibilitychange', {});
    p.run(60);
    assert.strictEqual(p.clicks, 2);
  },
  'time spent paused does not count towards the time limit'() {
    const p = page({ autoNextMaxMinutes: 1 });
    const v = p.add(500);
    p.run(20);
    v.paused = true;
    p.run(300);
    v.paused = false;
    p.run(20);
    assert.strictEqual(v.paused, false);
  },
  'going back a little near the end does not skip the video'() {
    const p = page();
    const v = p.add(60);
    p.run(58.5);
    v.currentTime = 48;
    p.run(5);
    assert.strictEqual(p.clicks, 0);
  },
};

let failed = 0;
for (const [name, test] of Object.entries(tests)) {
  try { test(); } catch (e) { failed++; console.error(`❌ ${name}: ${e.message.split('\n').slice(0, 5).join(' ')}`); }
}
if (failed) process.exit(1);
console.log('✅ Speedline auto-next tests passed.');
