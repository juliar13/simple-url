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

/**
 * 拡張機能アイコンに一時的なステータスバッジを表示する
 * @param {string} text
 * @param {string} color
 */
async function flashBadge(text, color = '#16a34a') {
  try {
    await chrome.action.setBadgeBackgroundColor({ color });
    await chrome.action.setBadgeText({ text });
    setTimeout(() => {
      chrome.action.setBadgeText({ text: '' }).catch(() => {});
    }, 1800);
  } catch {
    // バッジ更新失敗は無視
  }
}

/**
 * Offscreen Document を使ってクリップボードにコピーする（フォールバック用）
 * @param {string} text
 */
async function copyViaOffscreen(text) {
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
 * タブ内でクリップボードコピー＋控えめなトースト表示を行う
 * スクリプト注入不可のページでは Offscreen Document にフォールバックする
 * @param {number | undefined} tabId
 * @param {string} text
 * @param {string} toastTitle
 * @param {string} toastDetail
 * @param {boolean} showToast
 */
async function copyAndNotify(tabId, text, toastTitle, toastDetail, showToast) {
  let copied = false;

  if (typeof tabId === 'number') {
    try {
      const results = await chrome.scripting.executeScript({
        target: { tabId },
        args: [text, toastTitle, toastDetail, showToast],
        func: async (copyText, title, detail, shouldToast) => {
          let success = false;
          try {
            await navigator.clipboard.writeText(copyText);
            success = true;
          } catch {
            try {
              const textarea = document.createElement('textarea');
              textarea.value = copyText;
              textarea.setAttribute('readonly', '');
              textarea.style.position = 'fixed';
              textarea.style.top = '-9999px';
              textarea.style.left = '-9999px';
              document.body.appendChild(textarea);
              textarea.select();
              success = document.execCommand('copy');
              textarea.remove();
            } catch {
              success = false;
            }
          }

          if (success && shouldToast && document.body) {
            const existing = document.getElementById('__clean_url_copier_toast__');
            if (existing) existing.remove();

            const host = document.createElement('div');
            host.id = '__clean_url_copier_toast__';
            host.style.cssText = [
              'position: fixed',
              'top: 16px',
              'right: 16px',
              'z-index: 2147483647',
              'max-width: 360px',
              'padding: 10px 14px',
              'border-radius: 10px',
              'background: rgba(15, 23, 42, 0.94)',
              'color: #f8fafc',
              'font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
              'font-size: 13px',
              'line-height: 1.4',
              'box-shadow: 0 10px 25px rgba(0, 0, 0, 0.28)',
              'border: 1px solid rgba(255, 255, 255, 0.12)',
              'transition: opacity 0.2s ease, transform 0.2s ease',
              'opacity: 0',
              'transform: translateY(-6px)',
              'pointer-events: none',
            ].join(';');

            const titleEl = document.createElement('div');
            titleEl.style.cssText = 'font-weight: 600; color: #4ade80; margin-bottom: 2px;';
            titleEl.textContent = `✓ ${title}`;

            const detailEl = document.createElement('div');
            detailEl.style.cssText =
              'font-size: 11px; color: #cbd5e1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;';
            detailEl.textContent = detail;

            host.appendChild(titleEl);
            host.appendChild(detailEl);
            document.body.appendChild(host);

            requestAnimationFrame(() => {
              host.style.opacity = '1';
              host.style.transform = 'translateY(0)';
            });

            setTimeout(() => {
              host.style.opacity = '0';
              host.style.transform = 'translateY(-6px)';
              setTimeout(() => host.remove(), 220);
            }, 2200);
          }

          return success;
        },
      });
      copied = Boolean(results?.[0]?.result);
    } catch {
      copied = false;
    }
  }

  if (!copied) {
    try {
      copied = await copyViaOffscreen(text);
    } catch {
      copied = false;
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
