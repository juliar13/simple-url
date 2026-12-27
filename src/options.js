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

function showSaved(message = t('optionsSavedStatus')) {
  els.saveStatus.textContent = message;
  els.saveStatus.classList.add('visible');
  if (statusTimer) clearTimeout(statusTimer);
  statusTimer = setTimeout(() => {
    els.saveStatus.classList.remove('visible');
  }, 2200);
}

function readFormSettings() {
  const settings = {};
  for (const id of toggleIds) {
    settings[id] = document.getElementById(id).checked;
  }
  settings.customRemoveParams = normalizeParamList(els.customRemoveParams.value);
  settings.allowlistParams = normalizeParamList(els.allowlistParams.value);
  return settings;
}

function applySettingsToForm(settings) {
  for (const id of toggleIds) {
    document.getElementById(id).checked = Boolean(settings[id]);
  }
  els.customRemoveParams.value = (settings.customRemoveParams || []).join('\n');
  els.allowlistParams.value = (settings.allowlistParams || []).join('\n');
}

function updatePreview() {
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
  const next = readFormSettings();
  await saveSettings(next);
  showSaved();
  updatePreview();
}

async function init() {
  applyI18n();
  document.title = t('optionsPageTitle');

  const settings = await loadSettings();
  applySettingsToForm(settings);

  for (const id of toggleIds) {
    document.getElementById(id).addEventListener('change', persistForm);
  }

  els.saveBtn.addEventListener('click', persistForm);

  els.resetBtn.addEventListener('click', async () => {
    await saveSettings(DEFAULT_SETTINGS);
    applySettingsToForm(DEFAULT_SETTINGS);
    showSaved(t('optionsResetStatus'));
    updatePreview();
  });

  els.customRemoveParams.addEventListener('input', updatePreview);
  els.allowlistParams.addEventListener('input', updatePreview);
  els.testInput.addEventListener('input', updatePreview);

  els.testInput.value =
    'https://example.com/articles/123?page=2&utm_source=x&utm_medium=social&fbclid=IwAR0123';
  updatePreview();
}

init();
