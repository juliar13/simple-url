<p align="center">
  <img src="icons/icon128.png" alt="SimpleURL icon" width="84" height="84" />
</p>

<h1 align="center">SimpleURL</h1>

<p align="center">
  Strip tracking query parameters like <code>utm_source</code>, <code>fbclid</code>, and <code>gclid</code> to copy the clean original URL in one click.
</p>

<p align="center">
  <strong>English</strong> | <a href="README.ja.md">日本語</a>
</p>

---

## Features

- **One-click auto copy**: Click the toolbar icon to instantly clean and copy the current page URL (auto-copy can be toggled in settings).
- **Keyboard shortcut**: Press `Alt + Shift + C` (`Option + Shift + C` on macOS) to copy the clean URL without opening the popup.
- **Right-click context menus**:
  - Copy clean URL for the current page
  - Copy current page as a Markdown link (`[Title](Clean URL)`)
  - Copy clean URL directly from any link
- **Canonical URL detection**: Detects `<link rel="canonical">` and offers it as a one-click option (or set it as default in settings).
- **Transparent removal & one-click restore**: See every removed query parameter as interactive chips; click any chip to temporarily restore a parameter if needed.
- **Smart domain-specific rules**: Preserves essential parameters (such as YouTube's `v`, `t`, `list`) while stripping site-specific trackers and normalizing Amazon product links to `/dp/ASIN`.
- **Custom rules & live preview**: Add custom parameters to strip (supports `prefix_*` wildcards), define allowlisted parameters, and test URLs live on the options page.
- **Privacy-first**: 100% local processing, zero analytics, zero network requests, and minimal permissions (`activeTab`). See [PRIVACY.md](PRIVACY.md).

## Example

**Before:**
```text
https://example.com/articles/100?id=42&utm_source=x&utm_medium=social&fbclid=IwAR123
```

**After:**
```text
https://example.com/articles/100?id=42
```

## Installation (Developer Mode)

No build step required.

1. Clone or download this repository:
   ```bash
   git clone https://github.com/juliar13/simple-url.git
   ```
2. Open `chrome://extensions/` in Google Chrome.
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the cloned `simple-url` directory.
5. Pin **SimpleURL** from the Chrome toolbar puzzle menu for one-click access.

## Development & Testing

SimpleURL uses Vanilla JS (ES Modules) and Node.js built-in test runner (`node:test`) with zero external dependencies.

```bash
npm test
npm run check
```

## Project Structure

- `manifest.json` — Chrome Extension Manifest V3
- `src/rules.js` — Global & domain-specific tracking parameter definitions
- `src/cleaner.js` — Pure URL cleaning, Amazon normalization, canonical resolution, Markdown formatter
- `src/storage.js` — `chrome.storage.sync` settings helper
- `src/background.js` — Service Worker (context menus, shortcuts, toast notifications, badge feedback)
- `src/offscreen.html` / `src/offscreen.js` — Clipboard fallback for restricted browser pages
- `src/popup.html` / `src/popup.css` / `src/popup.js` — Toolbar popup UI
- `src/options.html` / `src/options.css` / `src/options.js` — Options & live tester UI
- `tests/cleaner.test.js` — Unit test suite
- `PRIVACY.md` — Privacy policy (English / Japanese)

## License

[MIT](LICENSE)
