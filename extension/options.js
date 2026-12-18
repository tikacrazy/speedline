// The options page. Every change is saved at once.
speedlineTranslate();

const $ = (id) => document.getElementById(id);
let settings = null;
let savedTimer = null;

const save = (patch) => {
  chrome.storage.sync.set(patch, () => {
    $('saved').style.opacity = '1';
    clearTimeout(savedTimer);
    savedTimer = setTimeout(() => { $('saved').style.opacity = '0'; }, 1200);
  });
};

const listRow = (label, extra, onRemove) => {
  const row = document.createElement('div');
  row.className = 'row site-row';
  const name = document.createElement('div');
  name.className = 'title';
  name.textContent = label;
  const right = document.createElement('div');
  if (extra) {
    const s = document.createElement('span');
    s.className = 'speed';
    s.textContent = extra;
    right.appendChild(s);
  }
  const x = document.createElement('button');
  x.className = 'remove';
  x.textContent = '✕';
  x.title = t('remove');
  x.setAttribute('aria-label', `${t('remove')} ${label}`);
  x.onclick = onRemove;
  right.appendChild(x);
  row.append(name, right);
  return row;
};

const empty = (key) => {
  const d = document.createElement('div');
  d.className = 'empty';
  d.textContent = t(key);
  return d;
};

const render = () => {
  $('enabled').checked = settings.enabled;
  $('rememberSites').checked = settings.rememberSites;
  $('overlay').checked = settings.overlay;
  $('autoNext').checked = settings.autoNext;
  if (document.activeElement !== $('autoNextMaxVideos')) $('autoNextMaxVideos').value = settings.autoNextMaxVideos;
  if (document.activeElement !== $('autoNextMaxMinutes')) $('autoNextMaxMinutes').value = settings.autoNextMaxMinutes;
  $('autoNextLimits').classList.toggle('disabled', !settings.autoNext);
  $('fbDates').checked = settings.fbDates;
  $('checkUpdates').checked = settings.checkUpdates;
  $('shortcuts').checked = settings.shortcuts;
  if (document.activeElement !== $('step')) $('step').value = settings.step;
  if (document.activeElement !== $('seek')) $('seek').value = settings.seek;

  const sel = $('speed');
  sel.textContent = '';
  const options = new Set([...SPEEDLINE_PRESETS, settings.speed]);
  for (const p of [...options].sort((a, b) => a - b)) {
    const o = document.createElement('option');
    o.value = p;
    o.textContent = speedlineLabel(p);
    o.selected = p === settings.speed;
    sel.appendChild(o);
  }

  const keyRows = $('keyRows');
  keyRows.textContent = '';
  for (const [name, label] of SPEEDLINE_KEY_NAMES) {
    const row = document.createElement('div');
    row.className = 'row';
    const title = document.createElement('div');
    title.className = 'title';
    title.textContent = t(label, [speedlineKeyAmount(settings, name)]);
    const input = document.createElement('input');
    input.className = 'key';
    input.readOnly = true;
    input.value = settings.keys[name] || '';
    input.placeholder = '—';
    input.title = t('keyHelp');
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') return;
      e.preventDefault();
      if (e.key === 'Backspace' || e.key === 'Delete') return setKey(name, '');
      if (e.key.length !== 1 || e.key === ' ' || e.ctrlKey || e.metaKey || e.altKey) return;
      setKey(name, e.key.toLowerCase());
    });
    row.append(title, input);
    keyRows.appendChild(row);
  }
  keyRows.classList.toggle('disabled', !settings.shortcuts);

  const sites = $('sites');
  sites.textContent = '';
  // Sites with their own speed, their own volume or both.
  const names = [...new Set([...Object.keys(settings.sites), ...Object.keys(settings.volumes)])].sort((a, b) => a.localeCompare(b));
  if (!names.length) sites.appendChild(empty(settings.rememberSites ? 'noSites' : 'sitesOff'));
  for (const site of names) {
    const extra = [];
    if (typeof settings.sites[site] === 'number') extra.push(speedlineLabel(settings.sites[site]));
    if (typeof settings.volumes[site] === 'number') extra.push(`🔊 ${Math.round(settings.volumes[site] * 100)}%`);
    sites.appendChild(listRow(site, extra.join(' · '), () => {
      const nextSites = { ...settings.sites };
      const nextVolumes = { ...settings.volumes };
      delete nextSites[site];
      delete nextVolumes[site];
      save({ sites: nextSites, volumes: nextVolumes });
    }));
  }

  const ex = $('excluded');
  ex.textContent = '';
  if (!settings.excluded.length) ex.appendChild(empty('noExcluded'));
  for (const site of settings.excluded) {
    ex.appendChild(listRow(site, '', () => save({ excluded: settings.excluded.filter((s) => s !== site) })));
  }
};

const setKey = (name, key) => {
  const keys = { ...settings.keys };
  // One key does one thing: take it away from any other action first.
  for (const other of Object.keys(keys)) if (key && keys[other] === key) keys[other] = '';
  keys[name] = key;
  save({ keys });
};

for (const id of ['enabled', 'rememberSites', 'overlay', 'autoNext', 'fbDates', 'shortcuts', 'checkUpdates']) {
  $(id).onchange = (e) => save({ [id]: e.target.checked });
}
$('speed').onchange = (e) => save({ speed: Number(e.target.value) });
$('step').onchange = (e) => {
  const v = Math.min(2, Math.max(0.05, Number(e.target.value) || SPEEDLINE_DEFAULTS.step));
  save({ step: Math.round(v * 100) / 100 });
};
$('seek').onchange = (e) => {
  const v = Math.min(120, Math.max(1, Math.round(Number(e.target.value) || SPEEDLINE_DEFAULTS.seek)));
  save({ seek: v });
};
$('autoNextMaxVideos').onchange = (e) => {
  const n = Number(e.target.value);
  const v = Number.isFinite(n) && n >= 0 ? Math.min(999, Math.round(n)) : SPEEDLINE_DEFAULTS.autoNextMaxVideos;
  save({ autoNextMaxVideos: v });
};
$('autoNextMaxMinutes').onchange = (e) => {
  const n = Number(e.target.value);
  const v = Number.isFinite(n) && n >= 0 ? Math.min(1440, Math.round(n)) : SPEEDLINE_DEFAULTS.autoNextMaxMinutes;
  save({ autoNextMaxMinutes: v });
};
$('addExcluded').onsubmit = (e) => {
  e.preventDefault();
  let v = $('newExcluded').value.trim().toLowerCase();
  try { if (v.includes('/')) v = new URL(v.includes('://') ? v : `https://${v}`).hostname; } catch (_) { /* keep as typed */ }
  v = speedlineSite(v.replace(/^\*\./, ''));
  if (!/^[a-z0-9.-]+\.[a-z0-9-]+$|^localhost$/.test(v)) { $('newExcluded').select(); return; }
  if (!settings.excluded.includes(v)) save({ excluded: [...settings.excluded, v] });
  $('newExcluded').value = '';
};
$('reset').onclick = () => {
  if (confirm(t('resetConfirm'))) chrome.storage.sync.clear(() => save({}));
};
$('version').textContent = t('version', [chrome.runtime.getManifest().version]);

// Time saved, kept on this computer.
const lang = chrome.i18n.getUILanguage();
const renderStats = () => chrome.storage.local.get({ savedTotal: 0, savedDay: '', savedToday: 0 }, (s) => {
  const today = s.savedDay === speedlineToday() ? s.savedToday : 0;
  $('statsText').textContent = t('savedStats', [speedlineDuration(today, lang), speedlineDuration(s.savedTotal, lang)]);
  $('resetStats').hidden = s.savedTotal < 1;
});
$('resetStats').onclick = () => chrome.storage.local.set({ savedTotal: 0, savedToday: 0 });
renderStats();
chrome.storage.onChanged.addListener((_, area) => area === 'local' && renderStats());

const load = () => speedlineLoad((s) => { settings = s; render(); });
chrome.storage.onChanged.addListener((_, area) => area === 'sync' && load());
load();
