chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.target !== 'offscreen' || message?.type !== 'copy-to-clipboard') {
    return false;
  }

  try {
    const textarea = document.getElementById('clipboard-buffer');
    textarea.value = String(message.text ?? '');
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    sendResponse({ ok });
  } catch (error) {
    sendResponse({ ok: false, error: String(error) });
  }
  return false;
});
