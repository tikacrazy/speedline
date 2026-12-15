// The options page. Every change is saved at once.
speedlineTranslate();

const $ = (id) => document.getElementById(id);
const KEY_NAMES = [['slower', 'keySlower'], ['faster', 'keyFaster'], ['reset', 'keyReset'], ['rewind', 'keyRewind'], ['advance', 'keyAdvance']];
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
  $('fbDates').checked = settings.fbDates;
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
  for (const [name, label] of KEY_NAMES) {
    const row = document.createElement('div');
    row.className = 'row';
    const title = document.createElement('div');
    title.className = 'title';
    const n = name === 'rewind' || name === 'advance' ? settings.seek : settings.step;
    title.textContent = t(label, [String(n)]);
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
  const entries = Object.entries(settings.sites).sort(([a], [b]) => a.localeCompare(b));
  if (!entries.length) sites.appendChild(empty(settings.rememberSites ? 'noSites' : 'sitesOff'));
  for (const [site, speed] of entries) {
    sites.appendChild(listRow(site, speedlineLabel(speed), () => {
      const next = { ...settings.sites };
      delete next[site];
      save({ sites: next });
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

for (const id of ['enabled', 'rememberSites', 'overlay', 'autoNext', 'fbDates', 'shortcuts']) {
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

const load = () => speedlineLoad((s) => { settings = s; render(); });
chrome.storage.onChanged.addListener((_, area) => area === 'sync' && load());
load();
