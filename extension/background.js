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

chrome.runtime.onMessage.addListener((msg, sender) => {
  if (msg && msg.type === 'speed' && sender.tab && sender.frameId === 0) {
    setBadge(msg.speed, sender.tab.id);
  }
});

chrome.runtime.onInstalled.addListener(updateDefault);
chrome.runtime.onStartup.addListener(updateDefault);
chrome.storage.onChanged.addListener((_, area) => area === 'sync' && updateDefault());
