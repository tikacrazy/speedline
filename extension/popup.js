// The toolbar popup: speed for the current site, the main switch and a per-site off switch.
speedlineTranslate();

const $ = (id) => document.getElementById(id);
let settings = null;
let site = null; // null on pages Speedline can't run on (new tab, chrome:// pages, the Web Store)

const setSpeed = (speed) => {
  speed = speedlineClamp(speed);
  if (site && settings.rememberSites) {
    chrome.storage.sync.set({ sites: speedlineSiteUpdate(settings, site, speed) });
  } else {
    chrome.storage.sync.set({ speed });
  }
};

// One button per speed, made once so the keyboard focus stays where it is.
const chips = new Map();
for (const p of SPEEDLINE_PRESETS) {
  const big = SPEEDLINE_FAVORITES.includes(p);
  const b = document.createElement('button');
  b.className = big ? 'chip big-chip' : 'chip';
  b.textContent = big ? `${p.toFixed(1)}×` : speedlineLabel(p);
  b.onclick = () => setSpeed(p);
  $(big ? 'favorites' : 'chips').appendChild(b);
  chips.set(p, b);
}

const render = () => {
  const excluded = site ? speedlineIsExcluded(settings, site) : false;
  const own = site && settings.rememberSites && typeof settings.sites[site] === 'number';
  const speed = site ? speedlineSpeedFor(settings, site) : settings.speed;

  $('enabled').checked = settings.enabled;
  $('main').classList.toggle('disabled', !settings.enabled);
  $('siteName').textContent = site
    ? (settings.rememberSites ? t('speedOnSite', [site]) : t('speedEverywhere'))
    : t('defaultSpeed');
  $('speed').textContent = speedlineLabel(speed);

  for (const [p, b] of chips) {
    b.classList.toggle('active', p === speed);
    b.setAttribute('aria-pressed', String(p === speed));
  }

  $('source').textContent = !site ? t('notOnThisPage')
    : !settings.rememberSites ? ''
    : own ? t('rememberedForSite') : t('usingDefault', [speedlineLabel(settings.speed)]);
  $('useDefault').hidden = !own;

  $('siteCard').hidden = !site;
  const volume = site ? speedlineVolumeFor(settings, site) : 1;
  $('volume').textContent = `${Math.round(volume * 100)}%`;
  $('volume').classList.toggle('boosted', volume > 1);
  $('quieter').disabled = volume <= 1;
  $('louder').disabled = volume >= SPEEDLINE_VOLUME_MAX;
  $('excluded').checked = excluded;
  document.querySelector('.site').classList.toggle('disabled', excluded);

  const k = settings.keys;
  $('keys').hidden = !settings.shortcuts;
  $('keys').innerHTML = '';
  for (const [name, label] of SPEEDLINE_KEY_NAMES) {
    if (!k[name]) continue;
    const span = document.createElement('span');
    const kbd = document.createElement('kbd');
    kbd.textContent = k[name];
    span.append(kbd, ' ', t(label, [speedlineKeyAmount(settings, name)]));
    $('keys').appendChild(span);
  }
};

$('enabled').onchange = (e) => chrome.storage.sync.set({ enabled: e.target.checked });
$('slower').onclick = () => setSpeed((site ? speedlineSpeedFor(settings, site) : settings.speed) - settings.step);
$('faster').onclick = () => setSpeed((site ? speedlineSpeedFor(settings, site) : settings.speed) + settings.step);
$('useDefault').onclick = () => chrome.storage.sync.set({ sites: speedlineSiteUpdate(settings, site, undefined) });
$('excluded').onchange = (e) => {
  const list = settings.excluded.filter((p) => p !== site);
  if (e.target.checked) list.push(site);
  chrome.storage.sync.set({ excluded: list });
};
$('options').onclick = () => chrome.runtime.openOptionsPage();
const setVolume = (v) => chrome.storage.sync.set({ volumes: speedlineVolumeUpdate(settings, site, v) });
$('quieter').onclick = () => setVolume(speedlineVolumeFor(settings, site) - SPEEDLINE_VOLUME_STEP);
$('louder').onclick = () => setVolume(speedlineVolumeFor(settings, site) + SPEEDLINE_VOLUME_STEP);

// Time saved, kept on this computer by the background worker.
const lang = chrome.i18n.getUILanguage();
const renderStats = () => chrome.storage.local.get({ savedTotal: 0, savedDay: '', savedToday: 0 }, (s) => {
  const today = s.savedDay === speedlineToday() ? s.savedToday : 0;
  const el = $('stats');
  el.hidden = s.savedTotal < 60;
  if (el.hidden) return;
  // "Saved today <b>42 minutes</b> · total <b>18 hours</b>", built without innerHTML.
  const parts = t('savedStats', ['\u0001', '\u0002']).split(/(\u0001|\u0002)/);
  el.textContent = '';
  for (const p of parts) {
    if (p === '\u0001' || p === '\u0002') {
      const b = document.createElement('b');
      b.textContent = speedlineDuration(p === '\u0001' ? today : s.savedTotal, lang);
      el.appendChild(b);
    } else if (p) el.appendChild(document.createTextNode(p));
  }
});
renderStats();
chrome.storage.onChanged.addListener((_, area) => area === 'local' && renderStats());

// New version: GitHub is asked for the latest version number at most every 12 hours.
const showUpdate = (latest) => {
  if (!latest || !speedlineNewer(latest, chrome.runtime.getManifest().version)) return;
  $('updateText').textContent = t('updateAvailable', [latest]);
  $('updateLink').href = `https://github.com/${SPEEDLINE_REPO}/releases/latest`;
  $('update').hidden = false;
};
speedlineLoad((s) => {
  if (!s.checkUpdates) return;
  chrome.storage.local.get({ updateCheckedAt: 0, updateLatest: '' }, (u) => {
    showUpdate(u.updateLatest);
    if (Date.now() - u.updateCheckedAt < 12 * 3600 * 1000) return;
    chrome.storage.local.set({ updateCheckedAt: Date.now() });
    fetch(`https://api.github.com/repos/${SPEEDLINE_REPO}/releases/latest`, { credentials: 'omit', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const latest = j && typeof j.tag_name === 'string' ? j.tag_name.replace(/^v/, '') : '';
        if (!/^\d+(\.\d+)*$/.test(latest)) return;
        chrome.storage.local.set({ updateLatest: latest });
        showUpdate(latest);
      })
      .catch(() => { /* offline: try again next time */ });
  });
});

const load = () => speedlineLoad((s) => { settings = s; render(); });
chrome.storage.onChanged.addListener((_, area) => area === 'sync' && load());

// With activeTab, the popup may read the current tab's address after the user clicks the icon.
chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
  const tab = tabs && tabs[0];
  const url = tab && tab.url;
  try {
    const u = new URL(url);
    const blocked = u.hostname === 'chromewebstore.google.com' || u.hostname === 'chrome.google.com';
    if ((u.protocol === 'http:' || u.protocol === 'https:') && !blocked) site = speedlineSite(u.hostname);
  } catch (_) { /* no address: a browser page */ }
  load();
  // A page opened before Speedline was installed (or reloaded) has no Speedline until it reloads.
  if (site && tab.id !== undefined) {
    chrome.tabs.sendMessage(tab.id, { type: 'ping' }, { frameId: 0 }, (reply) => {
      if (chrome.runtime.lastError || !reply) $('reload').hidden = false;
    });
    $('reloadNow').onclick = () => { chrome.tabs.reload(tab.id); window.close(); };
  }
});
