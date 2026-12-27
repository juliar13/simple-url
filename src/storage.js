import { DEFAULT_SETTINGS } from './rules.js';

/**
 * 配列形式のパラメータ設定を文字列配列へ厳格に正規化する
 * @param {unknown} value
 * @returns {string[]}
 */
function normalizeStoredParamList(value) {
  if (Array.isArray(value)) {
    return value
      .filter((item) => typeof item === 'string')
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
  }
  if (typeof value === 'string') {
    return value
      .split(/[\r\n,]+/)
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
  }
  return [];
}

/**
 * ストレージ上の生データを DEFAULT_SETTINGS のスキーマ・型に合わせて正規化する
 * @param {unknown} stored
 * @returns {typeof DEFAULT_SETTINGS}
 */
export function normalizeSettings(stored) {
  const raw = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
  const normalized = {};

  for (const [key, defaultValue] of Object.entries(DEFAULT_SETTINGS)) {
    if (typeof defaultValue === 'boolean') {
      normalized[key] = typeof raw[key] === 'boolean' ? raw[key] : defaultValue;
    } else if (Array.isArray(defaultValue)) {
      normalized[key] =
        Object.hasOwn(raw, key) && raw[key] !== undefined
          ? normalizeStoredParamList(raw[key])
          : [...defaultValue];
    } else {
      normalized[key] = typeof raw[key] === typeof defaultValue ? raw[key] : defaultValue;
    }
  }

  return /** @type {typeof DEFAULT_SETTINGS} */ (normalized);
}

/**
 * chrome.storage.sync から設定を読み込む
 * @returns {Promise<typeof DEFAULT_SETTINGS>}
 */
export async function loadSettings() {
  try {
    const stored = await chrome.storage.sync.get(DEFAULT_SETTINGS);
    return normalizeSettings(stored);
  } catch {
    return normalizeSettings({});
  }
}

/**
 * chrome.storage.sync に設定を保存する
 * @param {Partial<typeof DEFAULT_SETTINGS>} partial
 * @returns {Promise<typeof DEFAULT_SETTINGS>}
 */
export async function saveSettings(partial) {
  const current = await loadSettings();
  const safePartial = partial && typeof partial === 'object' && !Array.isArray(partial) ? partial : {};
  const next = normalizeSettings({ ...current, ...safePartial });
  await chrome.storage.sync.set(next);
  return next;
}
