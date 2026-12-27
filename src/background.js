import { cleanUrl, formatMarkdownLink, resolveCanonicalUrl } from './cleaner.js';
import { t } from './i18n.js';
import { loadSettings } from './storage.js';

const MENU_COPY_PAGE = 'clean-url-copy-page';
const MENU_COPY_PAGE_MD = 'clean-url-copy-page-md';
const MENU_COPY_LINK = 'clean-url-copy-link';

const OFFSCREEN_DOCUMENT_PATH = 'src/offscreen.html';

function registerContextMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_COPY_PAGE,
      title: t('menuCopyPage'),
      contexts: ['page', 'frame', 'selection', 'image'],
    });
    chrome.contextMenus.create({
      id: MENU_COPY_PAGE_MD,
      title: t('menuCopyPageMarkdown'),
      contexts: ['page', 'frame', 'selection', 'image'],
    });
    chrome.contextMenus.create({
      id: MENU_COPY_LINK,
      title: t('menuCopyLink'),
      contexts: ['link'],
    });
  });
}

chrome.runtime.onInstalled.addListener(() => {
  registerContextMenus();
});

chrome.runtime.onStartup.addListener(() => {
  registerContextMenus();
});

let badgeTimer = null;
let offscreenCreatingPromise = null;

/**
 * 拡張機能アイコンに一時的なステータスバッジを表示する
 * @param {string} text
 * @param {string} color
 */
async function flashBadge(text, color = '#16a34a') {
  try {
    if (badgeTimer !== null) {
      clearTimeout(badgeTimer);
      badgeTimer = null;
    }
    await chrome.action.setBadgeBackgroundColor({ color });
    await chrome.action.setBadgeText({ text });
    if (badgeTimer !== null) {
      clearTimeout(badgeTimer);
    }
    badgeTimer = setTimeout(() => {
      badgeTimer = null;
      chrome.action.setBadgeText({ text: '' }).catch(() => {});
    }, 1800);
  } catch {
    // バッジ更新失敗は無視
  }
}

/**
 * Offscreen Document が未生成であれば排他制御付きで生成する
 */
async function ensureOffscreenDocument() {
  if (offscreenCreatingPromise) {
    await offscreenCreatingPromise;
    return;
  }

  offscreenCreatingPromise = (async () => {
    const existingContexts = await chrome.runtime.getContexts({
      contextTypes: ['OFFSCREEN_DOCUMENT'],
      documentUrls: [chrome.runtime.getURL(OFFSCREEN_DOCUMENT_PATH)],
    });

    if (existingContexts.length === 0) {
      await chrome.offscreen.createDocument({
        url: OFFSCREEN_DOCUMENT_PATH,
        reasons: ['CLIPBOARD'],
        justification: t('offscreenJustification'),
      });
    }
  })();

  try {
    await offscreenCreatingPromise;
  } finally {
    offscreenCreatingPromise = null;
  }
}

/**
 * Offscreen Document を使って拡張機能オリジンでクリップボードにコピーする
 * @param {string} text
 */
async function copyViaOffscreen(text) {
  await ensureOffscreenDocument();

  const response = await chrome.runtime.sendMessage({
    target: 'offscreen',
    type: 'copy-to-clipboard',
    text,
  });

  return Boolean(response?.ok);
}

/**
 * タブ上から canonical URL を取得する
 * @param {number} tabId
 * @returns {Promise<string | null>}
 */
async function fetchCanonicalFromTab(tabId) {
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        const link = document.head?.querySelector('link[rel~="canonical" i]');
        return link ? link.getAttribute('href') : null;
      },
    });
    return results?.[0]?.result ?? null;
  } catch {
    return null;
  }
}

/**
 * Offscreen Document でクリップボードにコピーし、必要に応じて隔離トーストを表示する
 * @param {number | undefined} tabId
 * @param {string} text
 * @param {string} toastTitle
 * @param {string} _toastDetail
 * @param {boolean} showToast
 */
async function copyAndNotify(tabId, text, toastTitle, _toastDetail, showToast) {
  let copied = false;

  try {
    copied = await copyViaOffscreen(text);
  } catch {
    copied = false;
  }

  if (copied && showToast && typeof tabId === 'number') {
    try {
      await chrome.scripting.executeScript({
        target: { tabId },
        world: 'ISOLATED',
        args: [toastTitle],
        func: (title) => {
          const parent = document.body || document.documentElement;
          if (!parent) return;

          const TOAST_KEY = Symbol.for('simple-url:toast-state');
          const prev = globalThis[TOAST_KEY];
          if (prev) {
            for (const timerId of prev.timers) {
              clearTimeout(timerId);
            }
            prev.host?.remove();
            globalThis[TOAST_KEY] = null;
          }

          const host = document.createElement('div');
          const shadow = host.attachShadow({ mode: 'closed' });

          // ページの CSP 検査を受けるインライン <style> 要素を挿入しない。
          const sheet = new CSSStyleSheet();
          sheet.replaceSync([
            ':host {',
            '  all: initial !important;',
            '  position: fixed !important;',
            '  top: 16px !important;',
            '  right: 16px !important;',
            '  z-index: 2147483647 !important;',
            '  pointer-events: none !important;',
            '  display: block !important;',
            '}',
            '.toast {',
            '  box-sizing: border-box;',
            '  max-width: 360px;',
            '  padding: 10px 14px;',
            '  border-radius: 10px;',
            '  background: rgba(15, 23, 42, 0.94);',
            '  color: #4ade80;',
            '  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;',
            '  font-size: 13px;',
            '  font-weight: 600;',
            '  line-height: 1.4;',
            '  box-shadow: 0 10px 25px rgba(0, 0, 0, 0.28);',
            '  border: 1px solid rgba(255, 255, 255, 0.12);',
            '  opacity: 0;',
            '  transform: translateY(-6px);',
            '  transition: opacity 0.2s ease, transform 0.2s ease;',
            '  pointer-events: none;',
            '  overflow: hidden;',
            '  text-overflow: ellipsis;',
            '  white-space: nowrap;',
            '}',
            '.toast.visible {',
            '  opacity: 1;',
            '  transform: translateY(0);',
            '}',
          ].join('\n'));
          shadow.adoptedStyleSheets = [sheet];

          const toastEl = document.createElement('div');
          toastEl.className = 'toast';
          toastEl.textContent = `✓ ${title}`;

          shadow.appendChild(toastEl);
          parent.appendChild(host);

          const current = { host, timers: [] };
          globalThis[TOAST_KEY] = current;

          requestAnimationFrame(() => {
            toastEl.classList.add('visible');
          });

          const fadeTimer = setTimeout(() => {
            toastEl.classList.remove('visible');
            const removeTimer = setTimeout(() => {
              host.remove();
              if (globalThis[TOAST_KEY] === current) {
                globalThis[TOAST_KEY] = null;
              }
            }, 220);
            current.timers.push(removeTimer);
          }, 2200);
          current.timers.push(fadeTimer);
        },
      });
    } catch {
      // トーストを表示できない場合もコピー結果はバッジで通知する。
    }
  }

  if (copied) {
    await flashBadge('✓', '#16a34a');
  } else {
    await flashBadge('!', '#dc2626');
  }
}

function summarizeCleanResult(result) {
  if (result.removedParams.length > 0) {
    return t('summaryRemovedCount', String(result.removedParams.length));
  }
  if (result.normalizedPath) {
    return t('summaryNormalized');
  }
  return t('summaryNoTracking');
}

/**
 * 指定タブのクリーンURLを計算してコピーする
 * @param {chrome.tabs.Tab} tab
 * @param {{ asMarkdown?: boolean }} [options]
 */
async function handleCopyTabUrl(tab, options = {}) {
  if (!tab?.url) {
    await flashBadge('!', '#dc2626');
    return;
  }

  const settings = await loadSettings();
  const result = cleanUrl(tab.url, settings);
  if (!result.valid || !/^https?:\/\//i.test(result.cleanUrl)) {
    await flashBadge('!', '#dc2626');
    return;
  }

  let targetUrl = result.cleanUrl;
  let removedSummary = summarizeCleanResult(result);

  if (settings.preferCanonical && typeof tab.id === 'number') {
    const canonicalHref = await fetchCanonicalFromTab(tab.id);
    const canonical = resolveCanonicalUrl(canonicalHref, tab.url, settings);
    if (canonical.available && canonical.cleanUrl && /^https?:\/\//i.test(canonical.cleanUrl)) {
      targetUrl = canonical.cleanUrl;
      removedSummary = t('summaryCanonicalUsed');
    }
  }

  const copyText = options.asMarkdown
    ? formatMarkdownLink(tab.title || targetUrl, targetUrl)
    : targetUrl;

  const toastTitle = options.asMarkdown
    ? t('toastCopyMarkdown', removedSummary)
    : t('toastCopyPage', removedSummary);

  await copyAndNotify(tab.id, copyText, toastTitle, targetUrl, settings.showToast);
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === MENU_COPY_LINK) {
    if (!info.linkUrl) {
      await flashBadge('!', '#dc2626');
      return;
    }
    const settings = await loadSettings();
    const result = cleanUrl(info.linkUrl, settings);
    if (!result.valid || !/^https?:\/\//i.test(result.cleanUrl)) {
      await flashBadge('!', '#dc2626');
      return;
    }
    const removedSummary = summarizeCleanResult(result);

    await copyAndNotify(
      tab?.id,
      result.cleanUrl,
      t('toastCopyLink', removedSummary),
      result.cleanUrl,
      settings.showToast
    );
    return;
  }

  if (info.menuItemId === MENU_COPY_PAGE && tab) {
    await handleCopyTabUrl(tab, { asMarkdown: false });
    return;
  }

  if (info.menuItemId === MENU_COPY_PAGE_MD && tab) {
    await handleCopyTabUrl(tab, { asMarkdown: true });
  }
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'copy-clean-url') return;

  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (activeTab) {
    await handleCopyTabUrl(activeTab, { asMarkdown: false });
  }
});
