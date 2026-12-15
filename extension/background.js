// Shows the speed on the toolbar icon. Each tab's page reports its own speed (its site may have
// one of its own); tabs without a page script (new tab, chrome:// pages) show the default speed.
importScripts('settings.js');

const COLORS = { on: '#FFC400', onText: '#1E1E28', off: '#8A8D91', offText: '#FFFFFF' };

const badgeText = (speed) => {
  if (speed === null) return chrome.i18n.getMessage('badgeOff');
  const n = Number(speed.toFixed(2));
  return Number.isInteger(n) ? `${n}x` : String(n);
};

const setBadge = (speed, tabId) => {
  const on = speed !== null;
  const target = tabId === undefined ? {} : { tabId };
  chrome.action.setBadgeText({ ...target, text: badgeText(speed) });
  chrome.action.setBadgeBackgroundColor({ ...target, color: on ? COLORS.on : COLORS.off });
  chrome.action.setBadgeTextColor?.({ ...target, color: on ? COLORS.onText : COLORS.offText });
  chrome.action.setTitle({
    ...target,
    title: on ? chrome.i18n.getMessage('titleSpeed', [speedlineLabel(speed)]) : chrome.i18n.getMessage('titleOff'),
  });
};

const updateDefault = () => speedlineLoad((s) => setBadge(s.enabled ? s.speed : null));

// Time saved by watching faster, kept on this computer only. Pages send what they counted every
// few seconds; the updates run one after another so none is lost.
let statsQueue = Promise.resolve();
const addSaved = (seconds) => {
  statsQueue = statsQueue.then(() => new Promise((done) => {
    chrome.storage.local.get({ savedTotal: 0, savedDay: '', savedToday: 0 }, (s) => {
      const today = speedlineToday();
      chrome.storage.local.set({
        savedTotal: s.savedTotal + seconds,
        savedDay: today,
        savedToday: (s.savedDay === today ? s.savedToday : 0) + seconds,
      }, done);
    });
  }));
};

chrome.runtime.onMessage.addListener((msg, sender) => {
  if (msg && msg.type === 'speed' && sender.tab && sender.frameId === 0) {
    setBadge(msg.speed, sender.tab.id);
  }
  if (msg && msg.type === 'saved' && sender.tab && Number.isFinite(msg.seconds) && msg.seconds > 0 && msg.seconds < 3600) {
    addSaved(msg.seconds);
  }
});

chrome.runtime.onInstalled.addListener(updateDefault);
chrome.runtime.onStartup.addListener(updateDefault);
chrome.storage.onChanged.addListener((_, area) => area === 'sync' && updateDefault());
