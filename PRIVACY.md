# Privacy Policy — SimpleURL

*Last updated: December 27, 2026*

## English

**SimpleURL** is designed with privacy as a core principle.

### Data Collection
SimpleURL **does not collect, store, transmit, or sell any personal data, browsing history, or URLs**.

- All URL cleaning runs **100% locally** inside your browser.
- SimpleURL makes **zero network requests** to any external server or analytics service.

### Permissions Used
SimpleURL requests only the minimum permissions necessary to function:

- **`activeTab`**: Reads the URL and title of the current tab only when you explicitly click the extension icon, press the keyboard shortcut, or use the context menu.
- **`scripting`**: Reads the page's `<link rel="canonical">` tag when requested, copies the cleaned URL to your clipboard, and displays an optional on-page confirmation toast.
- **`contextMenus`**: Adds right-click menu entries to copy clean page and link URLs.
- **`storage`**: Saves your extension preferences (such as custom parameter rules and toggle options) locally and syncs them via Chrome Sync (`chrome.storage.sync`).
- **`offscreen` & `clipboardWrite`**: Provides a clipboard fallback on restricted browser pages where content script injection is not permitted.

### Contact
If you have any questions about this privacy policy, please open an issue at:
https://github.com/juliar13/simple-url/issues

---

## 日本語

**SimpleURL** はプライバシー保護を最優先に設計されています。

### データ収集について
SimpleURL は、**個人情報・閲覧履歴・URL の収集、保存、外部送信、第三者への提供を一切行いません**。

- URL のクリーン化処理はすべて **ブラウザ内のローカル環境で完結** します。
- 外部サーバーや解析ツールへの **ネットワーク通信は一切行いません**。

### 使用する権限について
SimpleURL は動作に必要な最小限の権限のみを使用します。

- **`activeTab`**: 拡張機能アイコンのクリック・ショートカットキー・右クリックメニューを実行した時のみ、現在のタブの URL とタイトルを取得します。
- **`scripting`**: ページの `<link rel="canonical">` の取得、クリップボードへのコピー、完了トースト通知の表示に使用します。
- **`contextMenus`**: 右クリックメニューにクリーン URL コピー項目を追加します。
- **`storage`**: ユーザー設定（カスタム削除ルールや各種 ON/OFF 設定）を Chrome Sync（`chrome.storage.sync`）に保存します。
- **`offscreen` / `clipboardWrite`**: スクリプト実行が制限されたページでもクリップボードコピーを機能させるためのフォールバックに使用します。

### お問い合わせ
本プライバシーポリシーに関するご質問は、以下の GitHub Issues よりお問い合わせください。  
https://github.com/juliar13/simple-url/issues
