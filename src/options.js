import { cleanUrl, normalizeParamList } from './cleaner.js';
import { applyI18n, t } from './i18n.js';
import { DEFAULT_SETTINGS } from './rules.js';
import { loadSettings, saveSettings } from './storage.js';

const toggleIds = [
  'autoCopyOnPopup',
  'normalizeAmazon',
  'preferCanonical',
  'stripHash',
  'showToast',
];

const els = {
  saveStatus: document.getElementById('save-status'),
  customRemoveParams: document.getElementById('customRemoveParams'),
  allowlistParams: document.getElementById('allowlistParams'),
  saveBtn: document.getElementById('save-btn'),
  resetBtn: document.getElementById('reset-btn'),
  testInput: document.getElementById('test-input'),
  testOutput: document.getElementById('test-output'),
  testMeta: document.getElementById('test-meta'),
};

let statusTimer = null;

function showStatus(message = t('optionsSavedStatus'), isError = false) {
  if (!els.saveStatus) return;
  els.saveStatus.textContent = message;
  els.saveStatus.classList.toggle('error', isError);
  els.saveStatus.classList.add('visible');
  if (statusTimer) clearTimeout(statusTimer);
  statusTimer = setTimeout(
    () => {
      els.saveStatus.classList.remove('visible');
    },
    isError ? 4000 : 2200
  );
}

function readFormSettings() {
  const settings = {};
  for (const id of toggleIds) {
    const el = document.getElementById(id);
    settings[id] = Boolean(el?.checked);
  }
  settings.customRemoveParams = normalizeParamList(els.customRemoveParams?.value ?? '');
  settings.allowlistParams = normalizeParamList(els.allowlistParams?.value ?? '');
  return settings;
}

function applySettingsToForm(settings) {
  const safeSettings = settings && typeof settings === 'object' ? settings : DEFAULT_SETTINGS;
  for (const id of toggleIds) {
    const el = document.getElementById(id);
    if (el) {
      el.checked = Boolean(safeSettings[id]);
    }
  }
  if (els.customRemoveParams) {
    els.customRemoveParams.value = Array.isArray(safeSettings.customRemoveParams)
      ? safeSettings.customRemoveParams.join('\n')
      : '';
  }
  if (els.allowlistParams) {
    els.allowlistParams.value = Array.isArray(safeSettings.allowlistParams)
      ? safeSettings.allowlistParams.join('\n')
      : '';
  }
}

function updatePreview() {
  if (!els.testInput || !els.testOutput || !els.testMeta) return;
  const raw = els.testInput.value.trim();
  if (!raw) {
    els.testOutput.textContent = t('optionsTesterEmpty');
    els.testMeta.textContent = '';
    return;
  }

  const result = cleanUrl(raw, readFormSettings());
  if (!result.valid) {
    els.testOutput.textContent = t('optionsTesterInvalid');
    els.testMeta.textContent = '';
    return;
  }

  els.testOutput.textContent = result.cleanUrl;
  const details = [];
  if (result.removedParams.length > 0) {
    const names = result.removedParams.map((p) => p.key).join(', ');
    details.push(t('optionsTesterRemovedMeta', [String(result.removedParams.length), names]));
  }
  if (result.normalizedPath) {
    details.push(t('optionsTesterPathNormalized'));
  }
  if (result.removedHash) {
    details.push(t('optionsTesterHashRemoved', result.removedHash));
  }
  if (details.length === 0) {
    details.push(t('optionsTesterNoChange'));
  }
  els.testMeta.textContent = details.join(' / ');
}

async function persistForm() {
  try {
    const next = readFormSettings();
    await saveSettings(next);
    showStatus(t('optionsSavedStatus'));
    updatePreview();
  } catch {
    showStatus(t('optionsSaveErrorStatus'), true);
  }
}

async function resetForm() {
  try {
    await saveSettings(DEFAULT_SETTINGS);
    applySettingsToForm(DEFAULT_SETTINGS);
    showStatus(t('optionsResetStatus'));
    updatePreview();
  } catch {
    showStatus(t('optionsSaveErrorStatus'), true);
  }
}

function registerEventListeners() {
  for (const id of toggleIds) {
    document.getElementById(id)?.addEventListener('change', persistForm);
  }

  els.saveBtn?.addEventListener('click', persistForm);
  els.resetBtn?.addEventListener('click', resetForm);

  els.customRemoveParams?.addEventListener('input', updatePreview);
  els.allowlistParams?.addEventListener('input', updatePreview);
  els.testInput?.addEventListener('input', updatePreview);
}

async function init() {
  applyI18n();
  document.title = t('optionsPageTitle');

  // フォーム反映時に万一エラーが発生してもリセット等の操作が機能するよう先に登録する
  registerEventListeners();

  if (els.testInput) {
    els.testInput.value =
      'https://example.com/articles/123?page=2&utm_source=x&utm_medium=social&fbclid=IwAR0123';
  }

  try {
    const settings = await loadSettings();
    applySettingsToForm(settings);
  } catch {
    applySettingsToForm(DEFAULT_SETTINGS);
  }

  updatePreview();
}

init();
