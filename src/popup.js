import { cleanUrl, formatMarkdownLink, resolveCanonicalUrl } from './cleaner.js';
import { applyI18n, t } from './i18n.js';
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

async function copyText(text, label = t('popupStatusCopied')) {
  try {
    await navigator.clipboard.writeText(text);
    showStatus(label);
    return true;
  } catch {
    const textarea = document.createElement('textarea');
    let ok = false;
    try {
      textarea.value = String(text ?? '');
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.top = '-9999px';
      textarea.style.left = '-9999px';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      ok = Boolean(document.execCommand('copy'));
    } catch {
      ok = false;
    } finally {
      textarea.value = '';
      textarea.blur();
      textarea.remove();
    }
    if (ok) showStatus(label);
    return ok;
  }
}

async function fetchCanonicalHref(tabId) {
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

function isHttpUrl(url) {
  return typeof url === 'string' && /^https?:\/\//i.test(url);
}

function setCopyControlsEnabled(enabled) {
  els.copyUrlBtn.disabled = !enabled;
  els.copyUrlBtn.style.opacity = enabled ? '1' : '0.45';
  els.copyMdBtn.disabled = !enabled;
  els.copyMdBtn.style.opacity = enabled ? '1' : '0.45';
  els.quickStripHash.disabled = !enabled;
  if (!enabled) {
    els.openCleanBtn.disabled = true;
    els.openCleanBtn.style.opacity = '0.45';
  }
}

function truncateValue(value, max = 28) {
  if (!value) return '';
  return value.length > max ? `${value.slice(0, max)}…` : value;
}

function render() {
  if (!state.tab?.url) {
    state.currentCleanUrl = '';
    state.canonicalUrl = null;
    els.cleanUrlInput.value = t('popupErrorNoUrl');
    els.summaryBadge.textContent = '';
    els.canonicalSection.classList.add('hidden');
    els.removedSection.classList.add('hidden');
    els.keptSection.classList.add('hidden');
    setCopyControlsEnabled(false);
    return;
  }

  const effectiveSettings = {
    ...state.settings,
    stripHash: els.quickStripHash.checked,
  };

  const restoreParams = Array.from(state.restoredKeys);
  const tabResult = cleanUrl(state.tab.url, effectiveSettings, {
    restoreParams,
  });

  if (!tabResult.valid || !isHttpUrl(tabResult.cleanUrl)) {
    state.currentCleanUrl = '';
    state.canonicalUrl = null;
    els.cleanUrlInput.value = tabResult.valid ? state.tab.url : t('optionsTesterInvalid');
    els.summaryBadge.textContent = '';
    els.canonicalSection.classList.add('hidden');
    els.removedSection.classList.add('hidden');
    els.keptSection.classList.add('hidden');
    setCopyControlsEnabled(false);
    return;
  }

  const canonical = resolveCanonicalUrl(
    state.canonicalHref,
    state.tab.url,
    effectiveSettings,
    state.settings.preferCanonical ? { restoreParams } : {}
  );
  state.canonicalUrl = canonical.available ? canonical.cleanUrl : null;

  const useCanonicalDirectly = Boolean(
    state.settings.preferCanonical && canonical.available && canonical.result
  );
  const activeResult = useCanonicalDirectly ? canonical.result : tabResult;

  if (!activeResult.valid || !isHttpUrl(activeResult.cleanUrl)) {
    state.currentCleanUrl = '';
    els.cleanUrlInput.value = t('optionsTesterInvalid');
    els.summaryBadge.textContent = '';
    els.canonicalSection.classList.add('hidden');
    els.removedSection.classList.add('hidden');
    els.keptSection.classList.add('hidden');
    setCopyControlsEnabled(false);
    return;
  }

  setCopyControlsEnabled(true);

  if (state.restoredKeys.size === 0) {
    state.baseRemovedKeys = activeResult.removedParams;
  }

  state.currentCleanUrl = activeResult.cleanUrl;
  els.cleanUrlInput.value = state.currentCleanUrl;

  const badges = [];
  if (useCanonicalDirectly) {
    badges.push(t('popupBadgeCanonical'));
  }
  if (activeResult.removedParams.length > 0) {
    badges.push(t('summaryRemovedCount', String(activeResult.removedParams.length)));
  }
  if (activeResult.normalizedPath) {
    badges.push(t('popupBadgePathNormalized'));
  }
  if (activeResult.removedHash || (useCanonicalDirectly && tabResult.removedHash)) {
    badges.push(t('popupBadgeHashRemoved'));
  }
  if (badges.length === 0) {
    badges.push(t('popupBadgeAlreadyClean'));
  }
  els.summaryBadge.textContent = badges.join(' · ');

  if (!useCanonicalDirectly && state.canonicalUrl && state.canonicalUrl !== state.currentCleanUrl) {
    els.canonicalSection.classList.remove('hidden');
    els.canonicalUrlText.textContent = state.canonicalUrl;
    els.canonicalUrlText.title = state.canonicalUrl;
  } else {
    els.canonicalSection.classList.add('hidden');
  }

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
      const pair = `${item.key}=${item.value}`;
      chip.title = isRestored
        ? t('popupChipRestoredTooltip', pair)
        : t('popupChipRemovedTooltip', pair);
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
        if (isHttpUrl(state.currentCleanUrl)) {
          copyText(state.currentCleanUrl, t('popupStatusUpdatedCopied'));
        }
      });

      els.removedChips.appendChild(chip);
    }

    els.resetRestoredBtn.classList.toggle('hidden', state.restoredKeys.size === 0);
  } else {
    els.removedSection.classList.add('hidden');
  }

  const trulyKept = activeResult.keptParams.filter(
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

  const canNavigate =
    isHttpUrl(state.currentCleanUrl) && state.currentCleanUrl !== state.tab.url;
  els.openCleanBtn.disabled = !canNavigate;
  els.openCleanBtn.style.opacity = canNavigate ? '1' : '0.45';
}

async function init() {
  applyI18n();

  const isMac = navigator.platform.toUpperCase().includes('MAC');
  els.shortcutHint.textContent = isMac ? '⌥⇧C' : 'Alt+Shift+C';

  state.settings = await loadSettings();
  state.canonicalHref = null;
  els.quickStripHash.checked = Boolean(state.settings.stripHash);

  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  state.tab = activeTab || null;

  if (state.tab?.id && isHttpUrl(state.tab.url)) {
    state.canonicalHref = await fetchCanonicalHref(state.tab.id);
  }

  render();

  if (state.settings.autoCopyOnPopup && isHttpUrl(state.currentCleanUrl)) {
    await copyText(state.currentCleanUrl, t('popupStatusAutoCopied'));
  }
}

els.copyUrlBtn.addEventListener('click', () => {
  if (isHttpUrl(state.currentCleanUrl)) {
    copyText(state.currentCleanUrl, t('popupStatusUrlCopied'));
  }
});

els.copyMdBtn.addEventListener('click', () => {
  if (isHttpUrl(state.currentCleanUrl)) {
    const md = formatMarkdownLink(state.tab?.title || state.currentCleanUrl, state.currentCleanUrl);
    copyText(md, t('popupStatusMdCopied'));
  }
});

els.openCleanBtn.addEventListener('click', async () => {
  if (!state.tab?.id || !isHttpUrl(state.currentCleanUrl)) return;
  if (state.currentCleanUrl === state.tab.url) return;
  await chrome.tabs.update(state.tab.id, { url: state.currentCleanUrl });
  window.close();
});

els.copyCanonicalBtn.addEventListener('click', () => {
  if (isHttpUrl(state.canonicalUrl)) {
    copyText(state.canonicalUrl, t('popupStatusCanonicalCopied'));
  }
});

els.resetRestoredBtn.addEventListener('click', () => {
  state.restoredKeys.clear();
  render();
  if (isHttpUrl(state.currentCleanUrl)) {
    copyText(state.currentCleanUrl, t('popupStatusResetCopied'));
  }
});

els.quickStripHash.addEventListener('change', () => {
  render();
  if (isHttpUrl(state.currentCleanUrl)) {
    copyText(state.currentCleanUrl, t('popupStatusUpdatedCopied'));
  }
});

els.openOptions.addEventListener('click', () => {
  chrome.runtime.openOptionsPage();
});

els.cleanUrlInput.addEventListener('click', () => {
  els.cleanUrlInput.select();
});

init();
