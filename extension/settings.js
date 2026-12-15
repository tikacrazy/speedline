// Settings shared by the content script, the popup, the options page and the background worker.
// Everything lives in chrome.storage.sync, so it follows the user's Chrome profile.

const SPEEDLINE_DEFAULTS = {
  enabled: true,
  speed: 2,              // default speed for every site
  rememberSites: true,   // remember the speed chosen on each site
  sites: {},             // site -> speed, e.g. { "youtube.com": 1.5 }
  excluded: [],          // sites where Speedline does nothing
  shortcuts: true,
  keys: { slower: 's', faster: 'd', reset: 'r', rewind: 'z', advance: 'x' },
  step: 0.25,            // speed change per key press
  seek: 10,              // seconds for rewind / advance
  overlay: true,         // show the speed on the video when it changes
  fbDates: true,         // Facebook Reels: show when the reel was posted
  autoNext: true,        // Facebook Reels and YouTube Shorts: go to the next one at the end
};

const SPEEDLINE_PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4];
const SPEEDLINE_MIN = 0.25;
const SPEEDLINE_MAX = 16; // Chrome's limit

/** "www.youtube.com" -> "youtube.com", so a site and its www/mobile version share one setting. */
function speedlineSite(hostname) {
  return (hostname || '').toLowerCase().replace(/^(www\d*|m|mobile)\./, '');
}

function speedlineLoad(callback) {
  chrome.storage.sync.get(SPEEDLINE_DEFAULTS, (stored) => {
    const s = { ...SPEEDLINE_DEFAULTS, ...stored };
    s.keys = { ...SPEEDLINE_DEFAULTS.keys, ...(stored.keys || {}) };
    s.sites = { ...(stored.sites || {}) };
    s.excluded = Array.isArray(stored.excluded) ? stored.excluded : [];
    callback(s);
  });
}

function speedlineIsExcluded(settings, site) {
  return settings.excluded.some((p) => site === p || site.endsWith('.' + p));
}

/** The speed a site plays at: its own remembered speed, or the default. */
function speedlineSpeedFor(settings, site) {
  const own = settings.rememberSites ? settings.sites[site] : undefined;
  return typeof own === 'number' ? own : settings.speed;
}

function speedlineClamp(speed) {
  return Math.min(SPEEDLINE_MAX, Math.max(SPEEDLINE_MIN, Math.round(speed * 100) / 100));
}

/** 2 -> "2×", 1.75 -> "1.75×" */
function speedlineLabel(speed) {
  return `${Number(speed.toFixed(2))}×`;
}

/** Sets a site's speed. A speed equal to the default is stored as "no own speed". */
function speedlineSiteUpdate(settings, site, speed) {
  const sites = { ...settings.sites };
  if (speed === undefined || speed === settings.speed) delete sites[site];
  else sites[site] = speed;
  return sites;
}
