/**
 * chrome.i18n.getMessage のラッパー
 * @param {string} key
 * @param {string | string[]} [substitutions]
 * @returns {string}
 */
export function t(key, substitutions) {
  try {
    if (typeof chrome !== 'undefined' && chrome.i18n?.getMessage) {
      const msg = chrome.i18n.getMessage(key, substitutions);
      if (msg) return msg;
    }
  } catch {
    // テスト環境等で chrome.i18n が使えない場合はキーにフォールバック
  }
  return key;
}

/**
 * DOM 上の data-i18n* 属性を持つ要素に翻訳を適用する
 * @param {ParentNode} [root]
 */
export function applyI18n(root = document) {
  try {
    const uiLang = chrome?.i18n?.getUILanguage?.();
    if (uiLang && document.documentElement) {
      document.documentElement.lang = uiLang;
    }
  } catch {
    // noop
  }

  for (const el of root.querySelectorAll('[data-i18n]')) {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key);
  }

  for (const el of root.querySelectorAll('[data-i18n-title]')) {
    const key = el.getAttribute('data-i18n-title');
    if (key) el.setAttribute('title', t(key));
  }

  for (const el of root.querySelectorAll('[data-i18n-placeholder]')) {
    const key = el.getAttribute('data-i18n-placeholder');
    if (key) el.setAttribute('placeholder', t(key));
  }

  for (const el of root.querySelectorAll('[data-i18n-aria-label]')) {
    const key = el.getAttribute('data-i18n-aria-label');
    if (key) el.setAttribute('aria-label', t(key));
  }
}
