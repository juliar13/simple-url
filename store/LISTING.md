# Chrome Web Store Listing & Review Submission Guide — SimpleURL

このドキュメントは Chrome Web Store Developer Dashboard への入力時に、そのままコピー＆ペーストして使える審査提出用テキスト集です。

---

## 1. 基本情報（Store Listing）

- **Extension Name**: `SimpleURL — Clean URL Copier`（`manifest.json` の `_locales` から自動反映）
- **Category**: `Productivity`（仕事効率化）
- **Language**: Default `English` + `Japanese`（`_locales/en`, `_locales/ja` により自動サポート）
- **Homepage URL**: `https://github.com/juliar13/simple-url`
- **Support URL**: `https://github.com/juliar13/simple-url/issues`
- **Privacy Policy URL**: `https://github.com/juliar13/simple-url/blob/main/PRIVACY.md`

### Store Listing Images
- **Icon (128×128)**: `icons/icon128.png`
- **Screenshot 1 (1280×800)**: `store/screenshot-1-popup.png`
- **Screenshot 2 (1280×800)**: `store/screenshot-2-options.png`
- **Small Promo Tile (440×280)**: `store/promo-small-440x280.png`

---

## 2. ストア説明文（English — Default）

```text
Stop sharing messy URLs packed with tracking parameters like utm_source, fbclid, and gclid.
SimpleURL strips unnecessary tracking and referral queries so you can copy the clean, original URL in one click.

KEY FEATURES
• One-click auto-copy: Click the SimpleURL toolbar icon to clean and copy the current page URL automatically (can be toggled off in settings).
• Keyboard shortcut: Press Alt+Shift+C (Option+Shift+C on macOS) to copy the clean URL instantly without opening the popup.
• Right-click context menus:
  - Copy clean URL of the current page
  - Copy page as a Markdown link: [Page Title](Clean URL)
  - Copy clean URL directly from any link on the page
• Canonical URL support: Detects <link rel="canonical"> on the page and lets you copy it with one click (or set it as default).
• Transparent removal & one-click restore: Every removed parameter is displayed as a chip. Need one back? Click the chip to temporarily restore it and re-copy.
• Smart domain-specific rules: Preserves essential query parameters (like YouTube's v, t, list) while removing site-specific trackers and shortening Amazon product links to /dp/ASIN.
• Custom rules & live tester: Add your own parameters to remove (supports prefix_* wildcards), define allowlisted parameters, and test any URL live in Settings.

PRIVACY FIRST
• 100% local processing inside your browser.
• Zero analytics, zero telemetry, zero external network requests.
• Minimal permissions (uses activeTab — never reads pages unless you trigger it).
• Open source under the MIT License: https://github.com/juliar13/simple-url
```

---

## 3. ストア説明文（日本語 — Japanese）

```text
utm_source、fbclid、gclid などの不要なトラッキング・広告用クエリパラメータを削除し、そのページ本来のクリーンな URL をワンクリックでコピーできる Chrome 拡張機能です。

主な機能
• ワンクリック自動コピー：ツールバーの SimpleURL アイコンをクリックするだけで、クリーン化した URL を表示＆自動でクリップボードにコピーします（設定で OFF 可）。
• ショートカットキー対応：Option+Shift+C（Windows/Linux は Alt+Shift+C）でポップアップを開かずに即座にコピーできます。
• 右クリックメニュー対応：
  - このページのクリーン URL をコピー
  - Markdown 形式（[タイトル](クリーンURL)）でコピー
  - ページ内のリンクから直接クリーン URL をコピー
• Canonical URL 検出：ページの <link rel="canonical"> を自動検出し、ワンクリックでコピー可能（設定で優先使用にも変更可能）。
• 削除クエリの可視化＆ワンクリック復元：削除されたパラメータをチップで一覧表示。必要なパラメータだった場合もクリック 1 つで一時復元して再コピーできます。
• サイト別ルール＆Amazon 短縮：YouTube の v・t・list など必要なクエリは残しつつ、サイト固有のトラッキングを除去。Amazon 商品ページは /dp/ASIN 形式に短縮します（ON/OFF 可能）。
• カスタムルール＆ライブテスト：追加削除パラメータ（末尾 * の前方一致対応）やホワイトリストを自由に登録し、設定画面で即座にテストできます。

プライバシー重視
• URL クリーン化処理はすべてブラウザ内のローカル環境で完結します。
• 外部サーバーへの送信・アクセス解析・データ収集は一切行いません。
• 最小限の権限（activeTab）のみを使用します。
• MIT ライセンスのオープンソース：https://github.com/juliar13/simple-url
```

---

## 4. プライバシー審査フォーム（Privacy Practices）

### Single Purpose Description
```text
Removes tracking and referral query parameters (such as utm_source, fbclid, and gclid) from web page or link URLs and copies the clean original URL to the clipboard.
```

### Permission Justifications

- **`activeTab`**:
  ```text
  Used to read the current active tab's URL and title only when the user explicitly clicks the extension icon, triggers the keyboard shortcut, or clicks a context menu item.
  ```
- **`scripting`**:
  ```text
  Used on user-triggered actions to read the page's <link rel="canonical"> element, copy the cleaned URL to the clipboard within the active tab context, and display an optional brief on-page toast notification.
  ```
- **`contextMenus`**:
  ```text
  Used to register right-click context menu items for copying the clean URL of the current page, copying the page as a Markdown link, or copying the clean URL of a right-clicked link.
  ```
- **`storage`**:
  ```text
  Used to save and sync the user's extension preferences (such as auto-copy toggle, Amazon URL normalization toggle, custom remove parameters, and allowlisted parameters) via chrome.storage.sync.
  ```
- **`offscreen`**:
  ```text
  Used exclusively as a clipboard write fallback when the user triggers a copy action via shortcut or context menu on restricted pages where content script injection is unavailable.
  ```
- **`clipboardWrite`**:
  ```text
  Required to copy the cleaned URL or Markdown link to the user's system clipboard upon explicit user action.
  ```
- **Remote Code**:
  - **Are you using remote code?** → **`No, I am not using remote code`**

### Data Usage Disclosures
- **Does your extension collect or use user data?** → **すべての項目チェックなし（データ収集ゼロ）**
- 以下の 3 つの誓約チェックボックスにチェック：
  - I do not sell or transfer user data to third parties...
  - I do not use or transfer user data for purposes unrelated to the item's single purpose
  - I do not use or transfer user data to determine creditworthiness or for lending purposes
