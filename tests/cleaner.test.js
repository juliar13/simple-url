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

test('ChatGPT のプロジェクト内の会話 URL から src=history_search を削除する', () => {
  const conversationUrl = 'https://chatgpt.com/g/g-p-example-project/c/example-conversation';
  const result = cleanUrl(`${conversationUrl}?src=history_search`);

  assert.equal(result.cleanUrl, conversationUrl);
  assert.deepEqual(result.removedParams, [{ key: 'src', value: 'history_search' }]);
});

test('ChatGPT では src の他の値と他のクエリを保持する', () => {
  const result = cleanUrl('https://chatgpt.com/c/example?src=history_search&src=other&model=auto#section');

  assert.equal(result.cleanUrl, 'https://chatgpt.com/c/example?src=other&model=auto#section');
});

test('他サイトでは src=history_search を保持する', () => {
  const otherUrl = 'https://chatgpt.com.example.com/c/example?src=history_search';
  assert.equal(cleanUrl(otherUrl).cleanUrl, otherUrl);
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
    'https://www.amazon.co.jp/%E5%95%86%E5%93%81%E5%90%8D/dp/B09V3KXJPB/ref=sr_1_1?qid=1700000000&sr=8-1&sprefix=test&pd_rd_w=abc&pf_rd_p=def&tag=mytag-22';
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

test('formatMarkdownLink がクエリ・フラグメントのバックスラッシュをエンコードする', () => {
  assert.equal(
    formatMarkdownLink('記事', 'https://example.com/page?q=\\'),
    '[記事](https://example.com/page?q=%5C)'
  );
  assert.equal(
    formatMarkdownLink('記事', 'https://example.com/page#section\\'),
    '[記事](https://example.com/page#section%5C)'
  );
});

test('formatMarkdownLink がタイトルと URL のバッククォートを処理する', () => {
  assert.equal(
    formatMarkdownLink('`コード`', 'https://example.com/page#section`'),
    '[\\`コード\\`](https://example.com/page#section%60)'
  );
});

test('formatMarkdownLink が URL の文字参照に似た値と既存のクエリ表現を保つ', () => {
  assert.equal(
    formatMarkdownLink('記事', 'https://example.com/page?a=1&b=2#&amp;&#41;'),
    '[記事](https://example.com/page?a=1&b=2#\\&amp;\\&#41;)'
  );
});

test('formatMarkdownLink がバックスラッシュ回避・HTMLタグ・制御文字/BiDi・括弧入りURLを安全にエスケープする', () => {
  // バックスラッシュによる閉じ括弧エスケープ回避攻撃の防止
  assert.equal(
    formatMarkdownLink('Title\\](https://attacker.example) [', 'https://example.com/page'),
    '[Title\\\\\\](https://attacker.example) \\[](https://example.com/page)'
  );

  // 生HTMLタグ解釈の防止
  assert.equal(
    formatMarkdownLink('記事 <script>alert(1)</script> & <img>', 'https://example.com/a'),
    '[記事 \\<script\\>alert(1)\\</script\\> & \\<img\\>](https://example.com/a)'
  );

  // 改行・タブ・制御文字の単一スペース化と BiDi 制御文字の除去
  assert.equal(
    formatMarkdownLink(
      'Line1\r\n\tLine2\u0000\u007F\u2028Line3 \u202Eevil\u2066\u200F\u061C',
      'https://example.com/clean'
    ),
    '[Line1 Line2 Line3 evil](https://example.com/clean)'
  );

  // タイトルが制御文字・BiDiのみの場合はURLにフォールバック
  assert.equal(
    formatMarkdownLink('\r\n\t\u202E', 'https://example.com/fallback'),
    '[https://example.com/fallback](https://example.com/fallback)'
  );

  // Wikipedia等の括弧入りURLと括弧によるMarkdownインジェクション防止・空白エンコード
  assert.equal(
    formatMarkdownLink('Markdown', 'https://ja.wikipedia.org/wiki/Markdown_(マークアップ言語)'),
    '[Markdown](https://ja.wikipedia.org/wiki/Markdown_%28マークアップ言語%29)'
  );
  assert.equal(
    formatMarkdownLink('Inj', 'https://example.com/path)![x](https://tracker.example/p.png)'),
    '[Inj](https://example.com/path%29![x]%28https://tracker.example/p.png%29)'
  );
  assert.equal(
    formatMarkdownLink('Space URL', 'https://example.com/file name (1).pdf'),
    '[Space URL](https://example.com/file%20name%20%281%29.pdf)'
  );
});

test('署名付きURL・%20・値なしクエリの生エンコーディングを保護し、無削除時は変更しない', () => {
  // CloudFront 署名付き URL（~ / + %20 等を含む）: 削除パラメータなし
  const cloudfrontSigned =
    'https://d111111abcdef8.cloudfront.net/files/report%20final.pdf?Policy=eyJTdGF0ZW1lbnQiOltdfQ~_&Signature=abc~def/ghi+jkl%20mno_&Key-Pair-Id=APKAIEXAMPLE';
  const cfResult = cleanUrl(cloudfrontSigned);
  assert.equal(cfResult.cleanUrl, cloudfrontSigned);
  assert.equal(cfResult.changed, false);

  // S3 Pre-signed URL にトラッキングが付与されている場合: 署名パラメータの生表現を保ったままトラッキングのみ削除
  const s3PresignedBase =
    'https://my-bucket.s3.ap-northeast-1.amazonaws.com/doc.pdf?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=AKIAEXAMPLE%2F20261227%2Fap-northeast-1%2Fs3%2Faws4_request&X-Amz-Signature=deadbeef~1234';
  const s3WithTracking = `${s3PresignedBase}&utm_source=slack&fbclid=IwAR999`;
  const s3Result = cleanUrl(s3WithTracking);
  assert.equal(s3Result.cleanUrl, s3PresignedBase);
  assert.equal(s3Result.changed, true);

  // %20 が + に変換されないこと、値なしクエリ ?raw が ?raw= に書き換わらないこと
  const valuelessOnly = 'https://github.com/org/repo/blob/main/README.md?raw';
  const valuelessResult = cleanUrl(valuelessOnly);
  assert.equal(valuelessResult.cleanUrl, valuelessOnly);
  assert.equal(valuelessResult.changed, false);

  const mixedEncoding = 'https://example.com/search?q=hello%20world&raw&utm_medium=email';
  const mixedResult = cleanUrl(mixedEncoding);
  assert.equal(mixedResult.cleanUrl, 'https://example.com/search?q=hello%20world&raw');
  assert.equal(mixedResult.changed, true);

  // パーセントエンコードされたキー名のデコード判定と不正エンコードへの耐性
  const encodedKeyAndMalformed =
    'https://example.com/page?utm%5Fsource=encoded&bad%ZZkey=val%ZZue';
  const malformedResult = cleanUrl(encodedKeyAndMalformed);
  assert.equal(malformedResult.cleanUrl, 'https://example.com/page?bad%ZZkey=val%ZZue');
  assert.deepEqual(
    malformedResult.removedParams.map((p) => p.key),
    ['utm_source']
  );
});

test('Amazonルールが小売ホストのみに適用され、AWSコンソールや機能パラメータを壊さない', () => {
  // AWS コンソール・ドキュメントでは Amazon ルールやパス正規化が誤爆しない
  const awsConsoleUrl =
    'https://ap-northeast-1.console.aws.amazon.com/ec2/home?region=ap-northeast-1&tag=prod&ref=nav';
  const awsConsoleResult = cleanUrl(awsConsoleUrl);
  assert.equal(awsConsoleResult.cleanUrl, awsConsoleUrl);
  assert.equal(awsConsoleResult.changed, false);
  assert.ok(!awsConsoleResult.matchedRules.includes('Amazon'));

  const awsDocsUrl = 'https://docs.aws.amazon.com/guide/dp/B09V3KXJPB/ref=something?qid=1&sr=2';
  const awsDocsResult = cleanUrl(awsDocsUrl);
  assert.equal(awsDocsResult.cleanUrl, awsDocsUrl);
  assert.equal(awsDocsResult.normalizedPath, false);
  assert.equal(awsDocsResult.changed, false);

  // 小売サブドメイン（smile / m / ルート）は対象になり、かつ keywords, smid, psc, th は保護される
  const amazonSearch =
    'https://smile.amazon.com/s?keywords=mechanical+keyboard&qid=1700000000&sr=8-1&tag=aff-20';
  assert.equal(
    cleanUrl(amazonSearch).cleanUrl,
    'https://smile.amazon.com/s?keywords=mechanical+keyboard'
  );

  const amazonVariant =
    'https://m.amazon.co.jp/gp/product/B09V3KXJPB?smid=AN1VRQENFRJN5&psc=1&th=1&pd_rd_r=xyz&ref_=ast_sto_dp';
  assert.equal(
    cleanUrl(amazonVariant).cleanUrl,
    'https://m.amazon.co.jp/dp/B09V3KXJPB?smid=AN1VRQENFRJN5&psc=1&th=1'
  );
});

test('短いプレフィックスの誤爆を防ぎつつ既知トラッキングと各サイトの正規機能パラメータを適切に扱う', () => {
  // 汎用的な pk_*, at_*, ns_*, ga_*, mc_* パラメータが誤削除されない
  const appParamsUrl =
    'https://app.example.com/items?pk_id=101&at_time=1200&ns_name=default&ga_id=9&mc_version=2';
  const appResult = cleanUrl(appParamsUrl);
  assert.equal(appResult.cleanUrl, appParamsUrl);
  assert.equal(appResult.changed, false);

  // 完全一致に移行した具体的トラッキングパラメータと維持プレフィックスは削除される
  const trackingUrl =
    'https://app.example.com/items?id=1&pk_campaign=spring&pk_kwd=shoes&at_medium=rss&at_campaign=launch&ga_source=ad&mc_cid=abc&mc_eid=def&ns_mchannel=social&mtm_campaign=test&hsa_acc=123&itm_source=banner';
  assert.equal(cleanUrl(trackingUrl).cleanUrl, 'https://app.example.com/items?id=1');

  // Yahoo Japan: ページネーション b を保持しトラッキングのみ削除
  const yahooUrl = 'https://search.yahoo.co.jp/search?p=test&b=11&sc_i=shp_pc&cpt_n=news';
  assert.equal(cleanUrl(yahooUrl).cleanUrl, 'https://search.yahoo.co.jp/search?p=test&b=11');

  // Instagram: カルーセル位置 img_index を保持し igsh / igshid を削除
  const igUrl = 'https://www.instagram.com/p/C12345/?img_index=3&igsh=MzRlODBiNWFlZA==';
  assert.equal(cleanUrl(igUrl).cleanUrl, 'https://www.instagram.com/p/C12345/?img_index=3');

  // Note / Qiita / Zenn / Hatena / Medium / Substack: 検索用 s を保持しトラッキングを削除
  const hatenaSearchUrl = 'https://example.hatenablog.com/search?s=javascript&source=rss';
  assert.equal(
    cleanUrl(hatenaSearchUrl).cleanUrl,
    'https://example.hatenablog.com/search?s=javascript'
  );
});

test('ワイルドカード指定で * や ** のみを無視し、allowlistParams / restoreParams の前方一致に対応する', () => {
  const input =
    'https://example.com/page?keep=1&utm_source=x&utm_medium=y&pk_campaign=z&pk_kwd=w&custom_a=1';

  // * や ** のみのエントリは全削除・全許可として誤解釈されず無視され、末尾 * ホワイトリストが機能する
  const allowWildcard = cleanUrl(input, {
    customRemoveParams: ['*', '**', 'custom_**'],
    allowlistParams: ['*', '**', 'utm_*'],
  });
  assert.equal(
    allowWildcard.cleanUrl,
    'https://example.com/page?keep=1&utm_source=x&utm_medium=y'
  );

  // restoreParams でも末尾 * の前方一致復元が機能する
  const restoreWildcard = cleanUrl(input, {}, { restoreParams: ['pk_*'] });
  assert.equal(
    restoreWildcard.cleanUrl,
    'https://example.com/page?keep=1&pk_campaign=z&pk_kwd=w&custom_a=1'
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
