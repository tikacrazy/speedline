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

  const chips = $('chips');
  chips.textContent = '';
  for (const p of SPEEDLINE_PRESETS) {
    const b = document.createElement('button');
    b.className = 'chip' + (p === speed ? ' active' : '');
    b.textContent = speedlineLabel(p);
    b.onclick = () => setSpeed(p);
    chips.appendChild(b);
  }

  $('source').textContent = !site ? t('notOnThisPage')
    : !settings.rememberSites ? ''
    : own ? t('rememberedForSite') : t('usingDefault', [speedlineLabel(settings.speed)]);
  $('useDefault').hidden = !own;

  $('siteCard').hidden = !site;
  $('excluded').checked = excluded;
  document.querySelector('.site').classList.toggle('disabled', excluded);

  const k = settings.keys;
  $('keys').hidden = !settings.shortcuts;
  $('keys').innerHTML = '';
  for (const [name, label] of [['slower', 'keySlower'], ['faster', 'keyFaster'], ['reset', 'keyReset'], ['rewind', 'keyRewind'], ['advance', 'keyAdvance']]) {
    if (!k[name]) continue;
    const span = document.createElement('span');
    const kbd = document.createElement('kbd');
    kbd.textContent = k[name];
    span.append(kbd, ' ', t(label, [String(name === 'rewind' || name === 'advance' ? settings.seek : settings.step)]));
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
