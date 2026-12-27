import { cleanUrl, formatMarkdownLink, resolveCanonicalUrl } from './cleaner.js';
import { loadSettings } from './storage.js';

const els = {
  statusPill: document.getElementById('status-pill'),
  openOptions: document.getElementById('open-options'),
  summaryBadge: document.getElementById('summary-badge'),
  cleanUrlInput: document.getElementById('clean-url-input'),
  copyUrlBtn: document.getElementById('copy-url-btn'),
  copyMdBtn: document.getElementById('copy-md-btn'),
  openCleanBtn: document.getElementById('open-clean-btn'),
  canonicalSection: document.getElementById('canonical-section'),
  canonicalUrlText: document.getElementById('canonical-url-text'),
  copyCanonicalBtn: document.getElementById('copy-canonical-btn'),
  removedSection: document.getElementById('removed-section'),
  removedChips: document.getElementById('removed-chips'),
  resetRestoredBtn: document.getElementById('reset-restored-btn'),
  keptSection: document.getElementById('kept-section'),
  keptChips: document.getElementById('kept-chips'),
  quickStripHash: document.getElementById('quick-strip-hash'),
  shortcutHint: document.getElementById('shortcut-hint'),
};

let state = {
  tab: null,
  settings: null,
  baseRemovedKeys: [],
  restoredKeys: new Set(),
  canonicalUrl: null,
  currentCleanUrl: '',
  statusTimer: null,
};

function showStatus(text) {
  els.statusPill.textContent = text;
  els.statusPill.classList.add('visible');
  if (state.statusTimer) clearTimeout(state.statusTimer);
  state.statusTimer = setTimeout(() => {
    els.statusPill.classList.remove('visible');
  }, 2200);
}

async function copyText(text, label = 'コピーしました ✓') {
  try {
    await navigator.clipboard.writeText(text);
    showStatus(label);
    return true;
  } catch {
    els.cleanUrlInput.select();
    const ok = document.execCommand('copy');
    if (ok) showStatus(label);
    return ok;
  }
}

async function fetchCanonicalHref(tabId) {
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        const link = document.querySelector('link[rel~="canonical" i]');
        return link ? link.getAttribute('href') : null;
      },
    });
    return results?.[0]?.result ?? null;
  } catch {
    return null;
  }
}

function truncateValue(value, max = 28) {
  if (!value) return '';
  return value.length > max ? `${value.slice(0, max)}…` : value;
}

function render() {
  if (!state.tab?.url) {
    els.cleanUrlInput.value = 'このページのURLを取得できませんでした';
    els.copyUrlBtn.disabled = true;
    els.copyMdBtn.disabled = true;
    els.openCleanBtn.disabled = true;
    return;
  }

  const effectiveSettings = {
    ...state.settings,
    stripHash: els.quickStripHash.checked,
  };

  const result = cleanUrl(state.tab.url, effectiveSettings, {
    restoreParams: Array.from(state.restoredKeys),
  });

  // 初期状態（復元なし）で削除対象となったパラメータ一覧を保持しておく
  if (state.restoredKeys.size === 0) {
    state.baseRemovedKeys = result.removedParams;
  }

  const useCanonicalDirectly =
    state.settings.preferCanonical &&
    state.canonicalUrl &&
    state.restoredKeys.size === 0;

  state.currentCleanUrl = useCanonicalDirectly ? state.canonicalUrl : result.cleanUrl;
  els.cleanUrlInput.value = state.currentCleanUrl;

  // サマリー表示
  const badges = [];
  if (useCanonicalDirectly) {
    badges.push('Canonical優先');
  } else {
    if (result.removedParams.length > 0) {
      badges.push(`${result.removedParams.length}件削除`);
    }
    if (result.normalizedPath) {
      badges.push('パス正規化');
    }
    if (result.removedHash) {
      badges.push('#削除');
    }
    if (badges.length === 0) {
      badges.push('クリーン済み');
    }
  }
  els.summaryBadge.textContent = badges.join(' ・ ');

  // Canonical セクション（クリーンURLと異なる場合のみ表示）
  if (state.canonicalUrl && state.canonicalUrl !== state.currentCleanUrl) {
    els.canonicalSection.classList.remove('hidden');
    els.canonicalUrlText.textContent = state.canonicalUrl;
    els.canonicalUrlText.title = state.canonicalUrl;
  } else {
    els.canonicalSection.classList.add('hidden');
  }

  // 削除クエリチップ（クリックで復元／再削除をトグル）
  if (state.baseRemovedKeys.length > 0) {
    els.removedSection.classList.remove('hidden');
    els.removedChips.textContent = '';

    const seenKeys = new Set();
    for (const item of state.baseRemovedKeys) {
      const lowerKey = item.key.toLowerCase();
      if (seenKeys.has(lowerKey)) continue;
      seenKeys.add(lowerKey);

      const isRestored = state.restoredKeys.has(lowerKey);
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `chip ${isRestored ? 'chip-restored' : 'chip-removed'}`;
      chip.title = isRestored
        ? `復元中: ${item.key}=${item.value}（クリックで再削除）`
        : `削除済み: ${item.key}=${item.value}（クリックで一時復元）`;
      chip.textContent = isRestored
        ? `+ ${item.key}`
        : `× ${item.key}${item.value ? `=${truncateValue(item.value, 14)}` : ''}`;

      chip.addEventListener('click', () => {
        if (state.restoredKeys.has(lowerKey)) {
          state.restoredKeys.delete(lowerKey);
        } else {
          state.restoredKeys.add(lowerKey);
        }
        render();
        copyText(state.currentCleanUrl, '更新＆コピー ✓');
      });

      els.removedChips.appendChild(chip);
    }

    els.resetRestoredBtn.classList.toggle('hidden', state.restoredKeys.size === 0);
  } else {
    els.removedSection.classList.add('hidden');
  }

  // 保持されたクエリチップ（復元したものを除く元々残ったクエリ）
  const trulyKept = result.keptParams.filter(
    (item) => !state.restoredKeys.has(item.key.toLowerCase())
  );
  if (trulyKept.length > 0) {
    els.keptSection.classList.remove('hidden');
    els.keptChips.textContent = '';
    for (const item of trulyKept) {
      const chip = document.createElement('span');
      chip.className = 'chip chip-kept';
      chip.title = `${item.key}=${item.value}`;
      chip.textContent = `${item.key}${item.value ? `=${truncateValue(item.value, 18)}` : ''}`;
      els.keptChips.appendChild(chip);
    }
  } else {
    els.keptSection.classList.add('hidden');
  }

  // URLバー反映ボタン（URLに変化がある＆http/httpsの場合のみ有効）
  const canNavigate =
    /^https?:\/\//i.test(state.currentCleanUrl) && state.currentCleanUrl !== state.tab.url;
  els.openCleanBtn.disabled = !canNavigate;
  els.openCleanBtn.style.opacity = canNavigate ? '1' : '0.45';
}

async function init() {
  const isMac = navigator.platform.toUpperCase().includes('MAC');
  els.shortcutHint.textContent = isMac ? '⌥⇧C' : 'Alt+Shift+C';

  state.settings = await loadSettings();
  els.quickStripHash.checked = Boolean(state.settings.stripHash);

  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  state.tab = activeTab || null;

  if (state.tab?.id && /^https?:\/\//i.test(state.tab.url || '')) {
    const canonicalHref = await fetchCanonicalHref(state.tab.id);
    const resolved = resolveCanonicalUrl(canonicalHref, state.tab.url, state.settings);
    if (resolved.available) {
      state.canonicalUrl = resolved.cleanUrl;
    }
  }

  render();

  if (state.settings.autoCopyOnPopup && state.currentCleanUrl && state.tab?.url) {
    await copyText(state.currentCleanUrl, '自動コピー済み ✓');
  }
}

els.copyUrlBtn.addEventListener('click', () => {
  if (state.currentCleanUrl) {
    copyText(state.currentCleanUrl, 'URLをコピー ✓');
  }
});

els.copyMdBtn.addEventListener('click', () => {
  if (state.currentCleanUrl) {
    const md = formatMarkdownLink(state.tab?.title || state.currentCleanUrl, state.currentCleanUrl);
    copyText(md, 'Markdownコピー ✓');
  }
});

els.openCleanBtn.addEventListener('click', async () => {
  if (!state.tab?.id || !state.currentCleanUrl) return;
  if (state.currentCleanUrl === state.tab.url) return;
  await chrome.tabs.update(state.tab.id, { url: state.currentCleanUrl });
  window.close();
});

els.copyCanonicalBtn.addEventListener('click', () => {
  if (state.canonicalUrl) {
    copyText(state.canonicalUrl, 'Canonicalコピー ✓');
  }
});

els.resetRestoredBtn.addEventListener('click', () => {
  state.restoredKeys.clear();
  render();
  copyText(state.currentCleanUrl, '再削除＆コピー ✓');
});

els.quickStripHash.addEventListener('change', () => {
  render();
  if (state.currentCleanUrl) {
    copyText(state.currentCleanUrl, '更新＆コピー ✓');
  }
});

els.openOptions.addEventListener('click', () => {
  chrome.runtime.openOptionsPage();
});

els.cleanUrlInput.addEventListener('click', () => {
  els.cleanUrlInput.select();
});

init();
