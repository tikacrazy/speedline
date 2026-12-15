// Speedline: upload dates for Facebook Reels. Runs in the page's own JavaScript world on
// facebook.com only, because the dates are only in the data Facebook's page code loads.
//
// It reads (never changes) the answers Facebook's page already receives, pairs each reel's video
// id with its "creation_time", and hands the pairs to Speedline's content script through a DOM
// event. It sends no requests of its own and has no access to the extension.
(() => {
  if (window.__speedlineFbDates) return;
  window.__speedlineFbDates = true;

  const EVENT = 'speedline-fb-dates';
  const send = (pairs) => {
    if (Object.keys(pairs).length) {
      document.dispatchEvent(new CustomEvent(EVENT, { detail: JSON.stringify(pairs) }));
    }
  };

  const VIDEO_ID = /"video":\{"id":"(\d+)"/;
  const TIME = /"creation_time":(\d{9,10})/;

  /** Facebook streams GraphQL answers as one JSON object per line, each with a "path" saying
   *  which list item it belongs to. A reel's video id and its creation_time come in different
   *  lines with the same path, so they are matched by path. */
  const fromGraphQL = (text) => {
    if (!text || text.indexOf('creation_time') === -1) return;
    const byPath = new Map();
    for (const line of text.split('\n')) {
      const t = line.match(TIME);
      const v = line.match(VIDEO_ID);
      if (!t && !v) continue;
      let path = '';
      try {
        const p = JSON.parse(line).path;
        if (Array.isArray(p)) {
          const e = p.indexOf('edges');
          path = JSON.stringify(e >= 0 ? p.slice(0, e + 2) : p);
        }
      } catch (_) {
        continue;
      }
      const entry = byPath.get(path) || {};
      if (t) entry.time = Number(t[1]);
      if (v) entry.video = v[1];
      byPath.set(path, entry);
    }
    const pairs = {};
    for (const { video, time } of byPath.values()) if (video && time) pairs[video] = time;
    send(pairs);
  };

  /** The page's first data is embedded in <script> tags. There, a reel's creation_time comes
   *  after its tracking data, whose post_id is the reel's id. */
  const fromPage = () => {
    const pairs = {};
    for (const s of document.querySelectorAll('script[type="application/json"]')) {
      const text = s.textContent;
      if (text.indexOf('creation_time') === -1) continue;
      for (const m of text.matchAll(/"creation_time":(\d{9,10})/g)) {
        const before = text.slice(Math.max(0, m.index - 4000), m.index);
        const ids = [...before.matchAll(/post_id\\*":\\*"(\d+)/g)];
        if (ids.length) pairs[ids[ids.length - 1][1]] = Number(m[1]);
      }
    }
    send(pairs);
  };

  // Read GraphQL answers as they arrive. The originals are called unchanged.
  const isGraphQL = (url) => typeof url === 'string' && url.indexOf('/api/graphql') !== -1;
  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url) {
    try { this.__speedlineGraphQL = isGraphQL(String(url)); } catch (_) { /* ignore */ }
    return open.apply(this, arguments);
  };
  const sendXHR = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function () {
    if (this.__speedlineGraphQL) {
      this.addEventListener('load', () => {
        try {
          if (this.responseType === '' || this.responseType === 'text') fromGraphQL(this.responseText);
        } catch (_) { /* never disturb the page */ }
      });
    }
    return sendXHR.apply(this, arguments);
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', fromPage, { once: true });
  } else {
    fromPage();
  }
  window.addEventListener('load', fromPage, { once: true });
})();
