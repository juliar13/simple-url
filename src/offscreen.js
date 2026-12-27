chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!chrome.runtime.id || !(sender?.id === chrome.runtime.id && !sender?.tab)) {
    return false;
  }
  if (message?.target !== 'offscreen' || message?.type !== 'copy-to-clipboard') {
    return false;
  }

  const textarea = document.getElementById('clipboard-buffer');
  if (!textarea) {
    sendResponse({ ok: false, error: 'Clipboard buffer element not found' });
    return false;
  }

  let response;
  try {
    textarea.value = String(message.text ?? '');
    textarea.focus();
    textarea.select();
    const ok = Boolean(document.execCommand('copy'));
    response = { ok };
  } catch (error) {
    response = { ok: false, error: String(error) };
  } finally {
    textarea.value = '';
    textarea.blur();
  }

  sendResponse(response);
  return false;
});
