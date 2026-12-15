// Fills in text from _locales: data-i18n sets the text, data-i18n-title the tooltip.
const t = (key, subs) => chrome.i18n.getMessage(key, subs) || key;

function speedlineTranslate(root = document) {
  document.documentElement.lang = chrome.i18n.getUILanguage();
  root.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-title]').forEach((el) => {
    el.title = t(el.dataset.i18nTitle);
    el.setAttribute('aria-label', el.title);
  });
  root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => { el.placeholder = t(el.dataset.i18nPlaceholder); });
}
