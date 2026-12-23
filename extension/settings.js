// Settings shared by the content script, the popup, the options page and the background worker.
// Everything lives in chrome.storage.sync, so it follows the user's Chrome profile.

const SPEEDLINE_DEFAULTS = {
  enabled: true,
  speed: 2,              // default speed for every site
  rememberSites: true,   // remember the speed chosen on each site
  sites: {},             // site -> speed, e.g. { "youtube.com": 1.5 }
  excluded: [],          // sites where Speedline does nothing
  shortcuts: true,
  keys: { slower: 's', faster: 'd', reset: 'r', rewind: 'z', advance: 'x', quieter: 'q', louder: 'w' },
  step: 0.25,            // speed change per key press
  seek: 10,              // seconds for rewind / advance
  overlay: true,         // show the speed on the video when it changes
  fbDates: true,         // Facebook Reels: show when the reel was posted
  autoNext: true,        // Facebook Reels and YouTube Shorts: go to the next one at the end
  autoNextMaxVideos: 10, // pause auto-next after N videos (0 = unlimited)
  autoNextMaxMinutes: 30,// pause auto-next after N minutes (0 = unlimited)
  volumes: {},           // site -> volume above 100%, e.g. { "coursera.org": 1.5 }
  checkUpdates: true,    // ask GitHub for the latest version number, at most every 12 hours
};

const SPEEDLINE_PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4];
const SPEEDLINE_FAVORITES = [1, 2]; // the big buttons in the popup
const SPEEDLINE_MIN = 0.25;
const SPEEDLINE_MAX = 16; // Chrome's limit
const SPEEDLINE_VOLUME_MAX = 3;   // 300%
const SPEEDLINE_VOLUME_STEP = 0.25;
const SPEEDLINE_REPO = 'tikacrazy/speedline';

/** Shortcut actions and their labels, in the order they are shown. */
const SPEEDLINE_KEY_NAMES = [
  ['slower', 'keySlower'], ['faster', 'keyFaster'], ['reset', 'keyReset'],
  ['rewind', 'keyRewind'], ['advance', 'keyAdvance'], ['quieter', 'keyQuieter'], ['louder', 'keyLouder'],
];

/** The number in a shortcut's label: the speed step, the seconds skipped or the volume step. */
function speedlineKeyAmount(settings, name) {
  if (name === 'rewind' || name === 'advance') return String(settings.seek);
  if (name === 'quieter' || name === 'louder') return String(Math.round(SPEEDLINE_VOLUME_STEP * 100));
  return String(settings.step);
}

/** "www.youtube.com" -> "youtube.com", so a site and its www/mobile version share one setting. */
function speedlineSite(hostname) {
  return (hostname || '').toLowerCase().replace(/^(www\d*|m|mobile)\./, '');
}

function speedlineLoad(callback) {
  chrome.storage.sync.get(SPEEDLINE_DEFAULTS, (stored) => {
    const s = { ...SPEEDLINE_DEFAULTS, ...stored };
    s.keys = { ...SPEEDLINE_DEFAULTS.keys, ...(stored.keys || {}) };
    s.sites = { ...(stored.sites || {}) };
    s.volumes = { ...(stored.volumes || {}) };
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

/** A site's volume: 1 is the page's own volume, up to 3 (300%) is boosted. */
function speedlineVolumeFor(settings, site) {
  const v = settings.volumes[site];
  return typeof v === 'number' ? speedlineVolumeClamp(v) : 1;
}

function speedlineVolumeClamp(v) {
  return Math.min(SPEEDLINE_VOLUME_MAX, Math.max(1, Math.round(v * 100) / 100));
}

function speedlineVolumeUpdate(settings, site, volume) {
  const volumes = { ...settings.volumes };
  if (volume === undefined || volume <= 1) delete volumes[site];
  else volumes[site] = speedlineVolumeClamp(volume);
  return volumes;
}

/** "1.2.0" > "1.10.0"? Compares version numbers part by part. */
function speedlineNewer(a, b) {
  const pa = String(a).split('.').map(Number);
  const pb = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d > 0;
  }
  return false;
}

/** Time saved, from seconds: "42 minutes", "3.5 hours", in Chrome's language. */
function speedlineDuration(seconds, lang) {
  const min = seconds / 60;
  if (min < 60) {
    return new Intl.NumberFormat(lang, { style: 'unit', unit: 'minute', unitDisplay: 'long', maximumFractionDigits: 0 }).format(Math.floor(min));
  }
  return new Intl.NumberFormat(lang, { style: 'unit', unit: 'hour', unitDisplay: 'long', maximumFractionDigits: 1 }).format(min / 60);
}

/** Today's date in local time, "2026-12-15": the key for today's saved time. */
function speedlineToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
