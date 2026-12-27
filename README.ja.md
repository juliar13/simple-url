<p align="center">
  <img src="icons/icon128.png" alt="SimpleURL アイコン" width="84" height="84" />
</p>

<h1 align="center">SimpleURL</h1>

<p align="center">
  <code>utm_source</code> や <code>fbclid</code>、<code>gclid</code> などの不要なトラッキングクエリを削除し、ページ本来の URL をワンクリックでコピーできる Chrome 拡張機能です。
</p>

<p align="center">
  <a href="README.md">English</a> | <strong>日本語</strong>
</p>

---

## 主な機能

- **ワンクリック自動コピー**: ツールバーアイコンをクリックするだけで、クリーン化した URL を表示＆自動でクリップボードにコピーします（設定で OFF 可）。
- **ショートカットキー対応**: `Option + Shift + C`（Windows/Linux は `Alt + Shift + C`）でポップアップを開かずに即座にコピーできます。
- **右クリックメニュー対応**:
  - このページのクリーン URL をコピー
  - このページを Markdown 形式（`[タイトル](クリーンURL)`）でコピー
  - リンクのクリーン URL をコピー
- **Canonical URL 対応**: ページの `<link rel="canonical">` を自動検出し、クリーン URL と異なる場合はワンクリックでコピー可能（設定で優先使用にも変更可能）。
- **削除クエリの可視化＆ワンクリック復元**: 削除されたパラメータをチップで表示し、誤って必要なクエリが消えた場合もクリック1つで復元して再コピーできます。
- **サイト別ルール＆Amazon URL 短縮**: YouTube の `v`・`t`・`list` など本来必要なパラメータは保持しつつ、サイト固有のトラッキングを除去。Amazon 商品ページは `/dp/ASIN` 形式に短縮します（ON/OFF 可能）。
- **カスタムルール＆動作プレビュー**: 追加削除パラメータ（末尾 `*` の前方一致対応）やホワイトリストを設定画面から登録し、リアルタイムで動作確認できます。
- **プライバシー重視**: 処理はすべてローカルで完結。外部通信・データ収集ゼロ。詳細は [PRIVACY.md](PRIVACY.md) をご覧ください。

## 変換例

**変換前:**
```text
https://example.com/articles/100?id=42&utm_source=x&utm_medium=social&fbclid=IwAR123
```

**変換後:**
```text
https://example.com/articles/100?id=42
```

## Chrome へのインストール方法（デベロッパーモード）

ビルド不要ですぐに利用できます。

1. リポジトリを取得します：
   ```bash
   git clone https://github.com/juliar13/simple-url.git
   ```
2. Google Chrome で `chrome://extensions/` を開きます。
3. 右上の **「デベロッパー モード」** を ON にします。
4. 左上の **「パッケージ化されていない拡張機能を読み込む」** をクリックし、`simple-url` フォルダを選択します。
5. ツールバー右上のパズルアイコンから **SimpleURL** をピン留めすると便利です。

## テストの実行

外部パッケージ不要で、Node.js（v22+）標準のテストランナーで実行できます。

```bash
npm test
npm run check
```

## ディレクトリ構成

- `manifest.json` — Chrome 拡張機能マニフェスト（Manifest V3）
- `src/rules.js` — デフォルト削除パラメータ・ドメイン別ルール・初期設定
- `src/cleaner.js` — URL クリーン化・Amazon 正規化・Canonical 解決・Markdown 生成ロジック
- `src/storage.js` — `chrome.storage.sync` 設定読み書きラッパー
- `src/background.js` — Service Worker（右クリックメニュー・ショートカット・トースト通知・バッジ）
- `src/offscreen.html` / `src/offscreen.js` — スクリプト注入不可ページ用のクリップボードフォールバック
- `src/popup.html` / `src/popup.css` / `src/popup.js` — ツールバーポップアップ UI
- `src/options.html` / `src/options.css` / `src/options.js` — 設定・動作テスト画面
- `tests/cleaner.test.js` — URL クリーン化ロジックのユニットテスト
- `PRIVACY.md` — プライバシーポリシー（英語・日本語）

## ライセンス

[MIT](LICENSE)
