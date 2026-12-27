import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { cleanUrl, formatMarkdownLink, resolveCanonicalUrl } from '../src/cleaner.js';

test('UTMパラメータなどのトラッキングクエリを削除し、必要なクエリは保持する', () => {
  const input =
    'https://example.com/articles/100?id=42&utm_source=twitter&utm_medium=social&utm_campaign=launch&utm_custom_tag=abc&page=2&fbclid=IwAR123&gclid=xyz';
  const result = cleanUrl(input);

  assert.equal(result.valid, true);
  assert.equal(result.cleanUrl, 'https://example.com/articles/100?id=42&page=2');
  assert.equal(result.changed, true);
  assert.deepEqual(
    result.removedParams.map((p) => p.key),
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_custom_tag', 'fbclid', 'gclid']
  );
  assert.deepEqual(
    result.keptParams.map((p) => p.key),
    ['id', 'page']
  );
});

test('大文字・小文字が混在したパラメータ名も正しく削除する', () => {
  const result = cleanUrl('https://example.com/post?UTM_Source=mail&FbClId=abc&keep=1');
  assert.equal(result.cleanUrl, 'https://example.com/post?keep=1');
  assert.equal(result.removedParams.length, 2);
});

test('YouTube URLでは再生に必要なv, t, listを残しつつsi, featureを削除する', () => {
  const result = cleanUrl(
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s&list=PL123&si=abcd1234&feature=shared&pp=ygU'
  );
  assert.equal(result.cleanUrl, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s&list=PL123');
  assert.deepEqual(
    result.removedParams.map((p) => p.key),
    ['si', 'feature', 'pp']
  );
});

test('X (Twitter) 固有のs, tはXドメインでのみ削除し、他サイトでは保持する', () => {
  const xResult = cleanUrl('https://x.com/user/status/1234567890?s=20&t=abcdefg&ref_src=twsrc');
  assert.equal(xResult.cleanUrl, 'https://x.com/user/status/1234567890');

  const otherResult = cleanUrl('https://example.com/search?s=query&t=10');
  assert.equal(otherResult.cleanUrl, 'https://example.com/search?s=query&t=10');
  assert.equal(otherResult.changed, false);
});

test('Amazon商品URLを /dp/ASIN 形式に短縮し、トラッキングパラメータを除去する', () => {
  const input =
    'https://www.amazon.co.jp/%E5%95%86%E5%93%81%E5%90%8D/dp/B09V3KXJPB/ref=sr_1_1?qid=1700000000&sr=8-1&keywords=test&pd_rd_w=abc&pf_rd_p=def&tag=mytag-22';
  const result = cleanUrl(input);

  assert.equal(result.cleanUrl, 'https://www.amazon.co.jp/dp/B09V3KXJPB');
  assert.equal(result.normalizedPath, true);
  assert.equal(result.changed, true);

  // normalizeAmazon=false の場合はパスを維持しつつクエリだけ削除
  const withoutNormalize = cleanUrl(input, { normalizeAmazon: false });
  assert.equal(
    withoutNormalize.cleanUrl,
    'https://www.amazon.co.jp/%E5%95%86%E5%93%81%E5%90%8D/dp/B09V3KXJPB/ref=sr_1_1'
  );
  assert.equal(withoutNormalize.normalizedPath, false);
});

test('ハッシュ(#section)はデフォルトで保持し、stripHash=trueで削除する', () => {
  const input = 'https://example.com/docs?utm_source=x#install';
  const keepHash = cleanUrl(input, { stripHash: false });
  assert.equal(keepHash.cleanUrl, 'https://example.com/docs#install');
  assert.equal(keepHash.removedHash, '');

  const dropHash = cleanUrl(input, { stripHash: true });
  assert.equal(dropHash.cleanUrl, 'https://example.com/docs');
  assert.equal(dropHash.removedHash, '#install');
});

test('カスタム削除パラメータ（ワイルドカード含む）とホワイトリストが機能する', () => {
  const input = 'https://example.com/?utm_source=x&utm_campaign=keep_me&aff_id=99&track_foo=1&ok=2';
  const result = cleanUrl(input, {
    customRemoveParams: ['aff_id', 'track_*'],
    allowlistParams: ['utm_campaign'],
  });

  assert.equal(result.cleanUrl, 'https://example.com/?utm_campaign=keep_me&ok=2');
  assert.deepEqual(
    result.removedParams.map((p) => p.key),
    ['utm_source', 'aff_id', 'track_foo']
  );
});

test('runtimeOptions.restoreParams で特定の削除パラメータを一時復元できる', () => {
  const input = 'https://example.com/?utm_source=x&utm_medium=social&id=1';
  const result = cleanUrl(input, {}, { restoreParams: ['utm_source'] });

  assert.equal(result.cleanUrl, 'https://example.com/?utm_source=x&id=1');
  assert.deepEqual(
    result.removedParams.map((p) => p.key),
    ['utm_medium']
  );
});

test('chrome:// や不正URLを安全に扱う', () => {
  const chromeUrl = cleanUrl('chrome://extensions/?id=123&utm_source=a');
  assert.equal(chromeUrl.valid, true);
  assert.equal(chromeUrl.cleanUrl, 'chrome://extensions/?id=123&utm_source=a');
  assert.equal(chromeUrl.changed, false);

  const invalid = cleanUrl('not a url');
  assert.equal(invalid.valid, false);
  assert.ok(invalid.error);

  const empty = cleanUrl('');
  assert.equal(empty.valid, false);
});

test('javascript:, data:, vbscript:, blob: などの危険なスキームを拒否する', () => {
  for (const unsafeUrl of [
    'javascript:alert(1)',
    'JAVASCRIPT:alert(document.domain)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'blob:https://example.com/550e8400-e29b-41d4-a716-446655440000',
  ]) {
    const result = cleanUrl(unsafeUrl);
    assert.equal(result.valid, false, `Expected unsafe URL to be rejected: ${unsafeUrl}`);
    assert.equal(result.cleanUrl, '');
    assert.ok(result.error);
  }
});

test('HTTP(S) URL に含まれる Userinfo（認証情報・フィッシング偽装）を除去する', () => {
  const phishing = cleanUrl('https://trusted.example.com@evil.example.net/login?utm_source=dm&next=1');
  assert.equal(phishing.valid, true);
  assert.equal(phishing.cleanUrl, 'https://evil.example.net/login?next=1');
  assert.equal(phishing.changed, true);

  const withCreds = cleanUrl('http://user:secret@example.com/private?fbclid=xyz');
  assert.equal(withCreds.valid, true);
  assert.equal(withCreds.cleanUrl, 'http://example.com/private');
  assert.equal(withCreds.changed, true);
});

test('resolveCanonicalUrl がクロスオリジン・プロトコルダウングレード・Userinfo を拒否する', () => {
  // クロスオリジン（別ドメイン・別サブドメイン・別ポート・プロトコル相対）
  assert.equal(
    resolveCanonicalUrl('https://evil.com/articles/1', 'https://example.com/articles/1').available,
    false
  );
  assert.equal(
    resolveCanonicalUrl('https://sub.example.com/articles/1', 'https://example.com/articles/1').available,
    false
  );
  assert.equal(
    resolveCanonicalUrl('https://example.com:8443/articles/1', 'https://example.com/articles/1').available,
    false
  );
  assert.equal(
    resolveCanonicalUrl('//evil.com/articles/1', 'https://example.com/articles/1').available,
    false
  );

  // https: -> http: プロトコルダウングレード
  assert.equal(
    resolveCanonicalUrl('http://example.com/articles/1', 'https://example.com/articles/1').available,
    false
  );

  // Userinfo 付き Canonical URL
  assert.equal(
    resolveCanonicalUrl('https://user:pass@example.com/articles/1', 'https://example.com/articles/1').available,
    false
  );

  // 元ページまたは Canonical が非 HTTP(S)
  assert.equal(
    resolveCanonicalUrl('https://example.com/articles/1', 'chrome://extensions/').available,
    false
  );
  assert.equal(
    resolveCanonicalUrl('data:text/html,hello', 'https://example.com/articles/1').available,
    false
  );
});

test('resolveCanonicalUrl が同一オリジンで元ページの #hash を引き継ぎ、stripHash 設定に従う', () => {
  const keepHash = resolveCanonicalUrl(
    '/articles/canonical-post?utm_source=feed&id=7',
    'https://example.com/articles/raw-post?utm_source=x#section-2',
    { stripHash: false }
  );
  assert.equal(keepHash.available, true);
  assert.equal(keepHash.cleanUrl, 'https://example.com/articles/canonical-post?id=7#section-2');
  assert.deepEqual(
    keepHash.result?.removedParams.map((p) => p.key),
    ['utm_source']
  );

  const strippedHash = resolveCanonicalUrl(
    '/articles/canonical-post?utm_source=feed&id=7',
    'https://example.com/articles/raw-post?utm_source=x#section-2',
    { stripHash: true }
  );
  assert.equal(strippedHash.available, true);
  assert.equal(strippedHash.cleanUrl, 'https://example.com/articles/canonical-post?id=7');

  // Canonical 側に明示的な #hash がある場合はそちらを優先する
  const canonicalOwnHash = resolveCanonicalUrl(
    '/articles/canonical-post#canonical-sec',
    'https://example.com/articles/raw-post#raw-sec',
    { stripHash: false }
  );
  assert.equal(canonicalOwnHash.available, true);
  assert.equal(canonicalOwnHash.cleanUrl, 'https://example.com/articles/canonical-post#canonical-sec');

  // runtimeOptions.restoreParams で Canonical 側の削除パラメータを復元できる
  const restored = resolveCanonicalUrl(
    '/articles/canonical-post?utm_source=feed&id=7',
    'https://example.com/articles/raw-post',
    { stripHash: false },
    { restoreParams: ['utm_source'] }
  );
  assert.equal(restored.available, true);
  assert.equal(restored.cleanUrl, 'https://example.com/articles/canonical-post?utm_source=feed&id=7');
});

test('resolveCanonicalUrl が相対パスを解決し、Canonical側のトラッキングも除去する', () => {
  const resolved = resolveCanonicalUrl(
    '/articles/canonical-post?utm_source=feed',
    'https://example.com/articles/canonical-post?utm_source=x&fbclid=1'
  );
  assert.equal(resolved.available, true);
  assert.equal(resolved.cleanUrl, 'https://example.com/articles/canonical-post');

  const unsafe = resolveCanonicalUrl('javascript:alert(1)', 'https://example.com/');
  assert.equal(unsafe.available, false);
});

test('formatMarkdownLink がタイトル内の角括弧をエスケープする', () => {
  assert.equal(
    formatMarkdownLink('[速報] テスト記事', 'https://example.com/news'),
    '[\\[速報\\] テスト記事](https://example.com/news)'
  );
});

test('manifest.json で参照している全ファイル・アイコンが存在する', () => {
  const rootDir = path.resolve(import.meta.dirname, '..');
  const manifestPath = path.join(rootDir, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  assert.equal(manifest.manifest_version, 3);
  assert.ok(fs.existsSync(path.join(rootDir, manifest.action.default_popup)));
  assert.ok(fs.existsSync(path.join(rootDir, manifest.background.service_worker)));
  assert.ok(fs.existsSync(path.join(rootDir, manifest.options_ui.page)));

  for (const iconPath of Object.values(manifest.icons)) {
    const abs = path.join(rootDir, iconPath);
    assert.ok(fs.existsSync(abs), `Missing icon: ${iconPath}`);
    const header = fs.readFileSync(abs).subarray(0, 8);
    assert.deepEqual(header, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
});

test('i18n: en/ja の全メッセージキーが一致し、コード・HTML・manifestの全参照キーが存在する', () => {
  const rootDir = path.resolve(import.meta.dirname, '..');
  const en = JSON.parse(fs.readFileSync(path.join(rootDir, '_locales/en/messages.json'), 'utf8'));
  const ja = JSON.parse(fs.readFileSync(path.join(rootDir, '_locales/ja/messages.json'), 'utf8'));

  const enKeys = Object.keys(en).sort();
  const jaKeys = Object.keys(ja).sort();
  assert.deepEqual(enKeys, jaKeys);

  for (const key of enKeys) {
    assert.ok(en[key].message && en[key].message.length > 0, `Empty en message: ${key}`);
    assert.ok(ja[key].message && ja[key].message.length > 0, `Empty ja message: ${key}`);
  }

  // manifest.json の __MSG_key__ 参照を検証
  const manifestRaw = fs.readFileSync(path.join(rootDir, 'manifest.json'), 'utf8');
  for (const match of manifestRaw.matchAll(/__MSG_([A-Za-z0-9_]+)__/g)) {
    const key = match[1];
    assert.ok(key in en, `Missing i18n key in manifest.json: ${key}`);
  }

  // HTML の data-i18n* 参照を検証
  for (const htmlFile of ['src/popup.html', 'src/options.html']) {
    const html = fs.readFileSync(path.join(rootDir, htmlFile), 'utf8');
    for (const match of html.matchAll(/data-i18n(?:-[a-z-]+)?="([A-Za-z0-9_]+)"/g)) {
      const key = match[1];
      assert.ok(key in en, `Missing i18n key in ${htmlFile}: ${key}`);
    }
  }

  // JS の t('key') 参照を検証
  for (const jsFile of ['src/background.js', 'src/popup.js', 'src/options.js']) {
    const code = fs.readFileSync(path.join(rootDir, jsFile), 'utf8');
    for (const match of code.matchAll(/\bt\(\s*'([A-Za-z0-9_]+)'/g)) {
      const key = match[1];
      assert.ok(key in en, `Missing i18n key in ${jsFile}: ${key}`);
    }
  }
});
