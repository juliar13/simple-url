import {
  DEFAULT_SETTINGS,
  DOMAIN_SPECIFIC_RULES,
  GLOBAL_TRACKING_PARAMS,
  GLOBAL_TRACKING_PREFIXES,
} from './rules.js';

const AMAZON_HOST_PATTERN =
  /^((www|smile|m)\.)?amazon\.(co\.jp|com|co\.uk|de|fr|it|es|ca|com\.au|in|sg|nl|se|pl|com\.br|com\.mx)$/i;

const AMAZON_ASIN_PATTERNS = [
  /\/dp\/([A-Z0-9]{10})(?:[/?#]|$)/i,
  /\/gp\/product\/([A-Z0-9]{10})(?:[/?#]|$)/i,
  /\/gp\/aw\/d\/([A-Z0-9]{10})(?:[/?#]|$)/i,
  /\/exec\/obidos\/ASIN\/([A-Z0-9]{10})(?:[/?#]|$)/i,
];

/**
 * 文字列リストを小文字・トリム済みの配列に正規化する
 * @param {string[] | string} list
 * @returns {string[]}
 */
export function normalizeParamList(list) {
  if (!list) return [];
  const raw = Array.isArray(list) ? list : String(list).split(/[\s,]+/);
  return Array.from(
    new Set(
      raw
        .map((item) => String(item).trim().toLowerCase())
        .filter((item) => item.length > 0)
    )
  );
}

/**
 * 正規化済みパラメータリストを完全一致セットと前方一致プレフィックス配列に分類する
 * 末尾の `*` を取り除いた残りが空文字（`*`, `**` 等）の場合は無視する
 * @param {string[]} normalizedList
 * @returns {{ exact: Set<string>, prefixes: string[] }}
 */
function parseParamMatchers(normalizedList) {
  const exact = new Set();
  const prefixes = [];
  for (const entry of normalizedList) {
    if (entry.endsWith('*')) {
      const prefix = entry.replace(/\*+$/, '');
      if (prefix.length > 0) {
        prefixes.push(prefix);
      }
    } else {
      exact.add(entry);
    }
  }
  return { exact, prefixes };
}

/**
 * クエリ文字列のキーまたは値を安全にデコードする（`+` はスペースとして扱う）
 * 不正なパーセントエンコードが含まれる場合は有効部分のみデコードしてフォールバックする
 * @param {string} raw
 * @returns {string}
 */
function decodeQueryComponent(raw) {
  const withSpaces = raw.replace(/\+/g, ' ');
  try {
    return decodeURIComponent(withSpaces);
  } catch {
    return withSpaces.replace(/(?:%[0-9a-fA-F]{2})+/g, (match) => {
      try {
        return decodeURIComponent(match);
      } catch {
        return match;
      }
    });
  }
}

/**
 * 対象ホストに適用されるドメイン別ルールを収集する
 * @param {string} hostname
 */
function getDomainRulesForHost(hostname) {
  const params = new Set();
  const prefixes = [];
  const paramValuePairs = [];
  const matchedRuleNames = [];

  for (const rule of DOMAIN_SPECIFIC_RULES) {
    if (rule.hostPatterns.some((pattern) => pattern.test(hostname))) {
      matchedRuleNames.push(rule.name);
      for (const p of rule.params) params.add(p.toLowerCase());
      for (const prefix of rule.prefixes) prefixes.push(prefix.toLowerCase());
      paramValuePairs.push(...(rule.paramValuePairs ?? []));
    }
  }

  return { params, prefixes, paramValuePairs, matchedRuleNames };
}

/**
 * 指定パラメータを削除すべきか判定する
 * @param {string} paramName
 * @param {string} paramValue
 * @param {object} context
 */
function shouldRemoveParam(paramName, paramValue, context) {
  const lower = paramName.toLowerCase();

  if (context.allowlist.has(lower)) {
    return false;
  }

  if (context.allowlistPrefixes.some((prefix) => lower.startsWith(prefix))) {
    return false;
  }

  if (context.customRemove.has(lower)) {
    return true;
  }

  for (const prefix of context.customRemovePrefixes) {
    if (lower.startsWith(prefix)) {
      return true;
    }
  }

  if (GLOBAL_TRACKING_PARAMS.has(lower)) {
    return true;
  }

  if (GLOBAL_TRACKING_PREFIXES.some((prefix) => lower.startsWith(prefix))) {
    return true;
  }

  if (context.domainParams.has(lower)) {
    return true;
  }

  if (context.domainPrefixes.some((prefix) => lower.startsWith(prefix))) {
    return true;
  }

  return context.domainParamValuePairs.some(([name, value]) => name === lower && value === paramValue);
}

/**
 * Amazon の商品URLから ASIN を抽出し /dp/ASIN 形式に正規化する
 * @param {URL} urlObj
 * @returns {{ normalized: boolean, asin: string | null }}
 */
function normalizeAmazonProductPath(urlObj) {
  if (!AMAZON_HOST_PATTERN.test(urlObj.hostname)) {
    return { normalized: false, asin: null };
  }

  for (const pattern of AMAZON_ASIN_PATTERNS) {
    const match = urlObj.pathname.match(pattern);
    if (match && match[1]) {
      const asin = match[1].toUpperCase();
      const normalizedPath = `/dp/${asin}`;
      const changed = urlObj.pathname !== normalizedPath;
      urlObj.pathname = normalizedPath;
      return { normalized: changed, asin };
    }
  }

  // Amazon の /ref=... パスサフィックスを除去
  const refSuffixPattern = /\/ref=[^/?#]+$/i;
  if (refSuffixPattern.test(urlObj.pathname)) {
    urlObj.pathname = urlObj.pathname.replace(refSuffixPattern, '') || '/';
    return { normalized: true, asin: null };
  }

  return { normalized: false, asin: null };
}

/**
 * URL から不要なクエリパラメータ等を削除してクリーンなURLを返す
 * @param {string} rawUrl
 * @param {Partial<typeof DEFAULT_SETTINGS>} [userSettings]
 * @param {object} [runtimeOptions]
 * @param {string[]} [runtimeOptions.restoreParams] 一時的に復元したいパラメータ名（小文字比較）
 * @returns {{
 *   valid: boolean,
 *   originalUrl: string,
 *   cleanUrl: string,
 *   removedParams: Array<{ key: string, value: string }>,
 *   keptParams: Array<{ key: string, value: string }>,
 *   removedHash: string,
 *   normalizedPath: boolean,
 *   changed: boolean,
 *   matchedRules: string[],
 *   error?: string
 * }}
 */
export function cleanUrl(rawUrl, userSettings = {}, runtimeOptions = {}) {
  const settings = { ...DEFAULT_SETTINGS, ...userSettings };
  const input = typeof rawUrl === 'string' ? rawUrl.trim() : '';

  if (!input) {
    return {
      valid: false,
      originalUrl: input,
      cleanUrl: input,
      removedParams: [],
      keptParams: [],
      removedHash: '',
      normalizedPath: false,
      changed: false,
      matchedRules: [],
      error: 'URLが空です',
    };
  }

  let urlObj;
  try {
    urlObj = new URL(input);
  } catch {
    return {
      valid: false,
      originalUrl: input,
      cleanUrl: input,
      removedParams: [],
      keptParams: [],
      removedHash: '',
      normalizedPath: false,
      changed: false,
      matchedRules: [],
      error: '有効なURLではありません',
    };
  }

  // 危険な非 HTTP(S) スキーム（javascript:, data:, vbscript:, blob: など）はエラーとして拒否する
  if (
    urlObj.protocol === 'javascript:' ||
    urlObj.protocol === 'data:' ||
    urlObj.protocol === 'vbscript:' ||
    urlObj.protocol === 'blob:' ||
    urlObj.protocol === 'filesystem:'
  ) {
    return {
      valid: false,
      originalUrl: input,
      cleanUrl: '',
      removedParams: [],
      keptParams: [],
      removedHash: '',
      normalizedPath: false,
      changed: false,
      matchedRules: [],
      error: '安全でないURLスキームです',
    };
  }

  // http / https 以外のスキーム（chrome://, about:, file:// など）はそのまま返す
  if (urlObj.protocol !== 'http:' && urlObj.protocol !== 'https:') {
    return {
      valid: true,
      originalUrl: input,
      cleanUrl: input,
      removedParams: [],
      keptParams: [],
      removedHash: '',
      normalizedPath: false,
      changed: false,
      matchedRules: [],
    };
  }

  // フィッシング偽装・認証情報漏洩防止のため userinfo を除去する
  if (urlObj.username || urlObj.password) {
    urlObj.username = '';
    urlObj.password = '';
  }

  const { exact: customRemove, prefixes: customRemovePrefixes } = parseParamMatchers(
    normalizeParamList(settings.customRemoveParams)
  );

  const { exact: allowlist, prefixes: allowlistPrefixes } = parseParamMatchers([
    ...normalizeParamList(settings.allowlistParams),
    ...normalizeParamList(runtimeOptions.restoreParams),
  ]);

  const {
    params: domainParams,
    prefixes: domainPrefixes,
    paramValuePairs: domainParamValuePairs,
    matchedRuleNames,
  } = getDomainRulesForHost(urlObj.hostname);

  const context = {
    allowlist,
    allowlistPrefixes,
    customRemove,
    customRemovePrefixes,
    domainParams,
    domainPrefixes,
    domainParamValuePairs,
  };

  let normalizedPath = false;
  if (settings.normalizeAmazon) {
    const amazonResult = normalizeAmazonProductPath(urlObj);
    normalizedPath = amazonResult.normalized;
  }

  const removedParams = [];
  const keptParams = [];

  if (urlObj.search.length > 1) {
    const rawSegments = urlObj.search.slice(1).split('&');
    const keptRawSegments = [];

    for (const segment of rawSegments) {
      if (segment === '') {
        continue;
      }
      const eqIndex = segment.indexOf('=');
      const rawKey = eqIndex === -1 ? segment : segment.slice(0, eqIndex);
      const rawValue = eqIndex === -1 ? '' : segment.slice(eqIndex + 1);
      const key = decodeQueryComponent(rawKey);
      const value = decodeQueryComponent(rawValue);

      if (shouldRemoveParam(key, value, context)) {
        removedParams.push({ key, value });
      } else {
        keptParams.push({ key, value });
        keptRawSegments.push(segment);
      }
    }

    if (removedParams.length > 0) {
      urlObj.search = keptRawSegments.length > 0 ? `?${keptRawSegments.join('&')}` : '';
    }
  }

  let removedHash = '';
  if (settings.stripHash && urlObj.hash) {
    removedHash = urlObj.hash;
    urlObj.hash = '';
  }

  const resultUrl = urlObj.toString();

  return {
    valid: true,
    originalUrl: input,
    cleanUrl: resultUrl,
    removedParams,
    keptParams,
    removedHash,
    normalizedPath,
    changed: resultUrl !== input,
    matchedRules: matchedRuleNames,
  };
}

/**
 * ページの canonical URL が安全に利用可能か検証し、クリーン化して返す
 * @param {string | null | undefined} canonicalHref
 * @param {string} currentPageUrl
 * @param {Partial<typeof DEFAULT_SETTINGS>} [userSettings]
 * @param {object} [runtimeOptions]
 * @returns {{
 *   available: boolean,
 *   cleanUrl: string | null,
 *   originalCanonical: string | null,
 *   result: ReturnType<typeof cleanUrl> | null
 * }}
 */
export function resolveCanonicalUrl(
  canonicalHref,
  currentPageUrl,
  userSettings = {},
  runtimeOptions = {}
) {
  const trimmedCanonical = typeof canonicalHref === 'string' ? canonicalHref.trim() : '';
  const trimmedCurrent = typeof currentPageUrl === 'string' ? currentPageUrl.trim() : '';
  if (!trimmedCanonical || !trimmedCurrent) {
    return { available: false, cleanUrl: null, originalCanonical: null, result: null };
  }

  try {
    const current = new URL(trimmedCurrent);
    if (current.protocol !== 'http:' && current.protocol !== 'https:') {
      return { available: false, cleanUrl: null, originalCanonical: null, result: null };
    }

    const resolved = new URL(trimmedCanonical, current);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
      return { available: false, cleanUrl: null, originalCanonical: null, result: null };
    }

    if (
      (current.protocol === 'https:' && resolved.protocol === 'http:') ||
      resolved.origin !== current.origin
    ) {
      return { available: false, cleanUrl: null, originalCanonical: null, result: null };
    }

    if (resolved.username || resolved.password) {
      return { available: false, cleanUrl: null, originalCanonical: null, result: null };
    }

    const originalCanonical = resolved.toString();
    const settings = { ...DEFAULT_SETTINGS, ...userSettings };
    if (!settings.stripHash && current.hash && !resolved.hash) {
      resolved.hash = current.hash;
    }

    const cleaned = cleanUrl(resolved.toString(), settings, runtimeOptions);
    return {
      available: cleaned.valid,
      cleanUrl: cleaned.valid ? cleaned.cleanUrl : null,
      originalCanonical,
      result: cleaned.valid ? cleaned : null,
    };
  } catch {
    return { available: false, cleanUrl: null, originalCanonical: null, result: null };
  }
}

const BIDI_CONTROL_CHARS = /[\u202A-\u202E\u2066-\u2069\u200E\u200F\u061C]/g;
const LINE_AND_CONTROL_CHARS = /[\r\n\t\u0000-\u001F\u007F\u2028\u2029]+/g;

/**
 * Markdown形式のリンク文字列を作成する
 * @param {string} title
 * @param {string} url
 */
export function formatMarkdownLink(title, url) {
  const rawUrl = String(url ?? '').trim();
  const normalizedTitle = String(title ?? '')
    .replace(BIDI_CONTROL_CHARS, '')
    .replace(LINE_AND_CONTROL_CHARS, ' ')
    .trim();
  const fallbackTitle = rawUrl
    .replace(BIDI_CONTROL_CHARS, '')
    .replace(LINE_AND_CONTROL_CHARS, ' ')
    .trim();

  const safeTitle = (normalizedTitle || fallbackTitle)
    .replace(/\\/g, '\\\\')
    .replace(/`/g, '\\`')
    .replace(/\[/g, '\\[')
    .replace(/\]/g, '\\]')
    .replace(/</g, '\\<')
    .replace(/>/g, '\\>');

  const safeUrl = rawUrl
    .replace(/\\/g, '%5C')
    .replace(/`/g, '%60')
    // Markdown がリンク先の文字参照を展開すると、URL が変わる。
    .replace(/&(?=(?:[a-z][a-z\d]*|#\d+|#x[\da-f]+);)/gi, '\\&')
    .replace(BIDI_CONTROL_CHARS, (ch) => encodeURIComponent(ch))
    .replace(/\(/g, '%28')
    .replace(/\)/g, '%29')
    .replace(/\s/g, '%20')
    .replace(/[\u0000-\u001F\u007F]/g, (ch) => encodeURIComponent(ch));

  return `[${safeTitle}](${safeUrl})`;
}
