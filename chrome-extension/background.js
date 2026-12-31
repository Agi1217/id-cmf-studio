/**
 * ID CMF Studio × Gemini Pro Bridge — Background Service Worker
 * Coordinates messages strictly between the user's open ID CMF Studio tab
 * and their own signed-in gemini.google.com/app tab.
 * Zero API keys, zero cookie/token reading, zero external servers.
 */

let lastStudioTabId = null;
let lastGeminiTabId = null;

function notifyStudio(payload) {
  if (lastStudioTabId === null) return;
  chrome.tabs.sendMessage(lastStudioTabId, payload).catch(() => {});
}

async function getOrOpenGeminiTab() {
  const tabs = await chrome.tabs.query({ url: 'https://gemini.google.com/*' });
  if (tabs && tabs.length > 0) {
    const target = tabs[0];
    lastGeminiTabId = target.id;
    await chrome.tabs.update(target.id, { active: true });
    if (target.windowId !== undefined) {
      await chrome.windows.update(target.windowId, { focused: true }).catch(() => {});
    }
    return target;
  }

  const created = await chrome.tabs.create({ url: 'https://gemini.google.com/app', active: true });
  lastGeminiTabId = created.id;

  // Wait for initial tab load completion (max 25s)
  await new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      chrome.tabs.onUpdated.removeListener(onUpdated);
      resolve();
    };
    const onUpdated = (tabId, changeInfo) => {
      if (tabId === created.id && changeInfo.status === 'complete') {
        setTimeout(finish, 1800);
      }
    };
    chrome.tabs.onUpdated.addListener(onUpdated);
    setTimeout(finish, 25000);
  });

  return created;
}

async function sendToGeminiWithRetry(tabId, message, attempts = 8) {
  for (let i = 0; i < attempts; i++) {
    try {
      const resp = await chrome.tabs.sendMessage(tabId, message);
      return resp;
    } catch {
      if (i === 1) {
        // Attempt clean dynamic injection if tab existed prior to extension install
        await chrome.scripting.executeScript({
          target: { tabId },
          files: ['gemini-worker.js']
        }).catch(() => {});
      }
      await new Promise((r) => setTimeout(r, 900));
    }
  }
  throw new Error('無法連線至 Gemini 網頁版分頁，請確認已開啟 https://gemini.google.com/app 並重新整理後再試。');
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || !msg.type) return false;

  if (msg.type === 'STUDIO_PING') {
    if (sender.tab?.id) lastStudioTabId = sender.tab.id;
    sendResponse({ ok: true, version: '1.0.0' });
    return true;
  }

  if (msg.type === 'STUDIO_START_RENDER') {
    if (sender.tab?.id) lastStudioTabId = sender.tab.id;
    (async () => {
      try {
        notifyStudio({
          type: 'BRIDGE_STATUS',
          stage: 'opening',
          message: '正在開啟／切換至您的 Gemini Pro 網頁版分頁…'
        });

        const geminiTab = await getOrOpenGeminiTab();
        await sendToGeminiWithRetry(geminiTab.id, {
          type: 'GEMINI_EXECUTE_RENDER',
          jobId: msg.jobId,
          prompt: msg.prompt,
          images: msg.images || [],
          aspectRatio: msg.aspectRatio || '16:9',
          resolution: msg.resolution || '2K'
        });
        sendResponse({ ok: true });
      } catch (err) {
        notifyStudio({
          type: 'BRIDGE_ERROR',
          jobId: msg.jobId,
          error: err?.message || String(err)
        });
        sendResponse({ ok: false, error: err?.message || String(err) });
      }
    })();
    return true;
  }

  if (msg.type === 'GEMINI_STATUS') {
    notifyStudio({
      type: 'BRIDGE_STATUS',
      jobId: msg.jobId,
      stage: msg.stage,
      message: msg.message
    });
    sendResponse({ ok: true });
    return true;
  }

  if (msg.type === 'GEMINI_RESULT_IMAGE') {
    notifyStudio({
      type: 'BRIDGE_RESULT',
      jobId: msg.jobId,
      dataUrl: msg.dataUrl,
      mimeType: msg.mimeType || 'image/png'
    });
    if (lastStudioTabId !== null) {
      chrome.tabs.update(lastStudioTabId, { active: true }).catch(() => {});
    }
    sendResponse({ ok: true });
    return true;
  }

  if (msg.type === 'GEMINI_ERROR') {
    notifyStudio({
      type: 'BRIDGE_ERROR',
      jobId: msg.jobId,
      error: msg.error
    });
    sendResponse({ ok: true });
    return true;
  }

  // Fallback helper: convert cross-origin generated googleusercontent image URL to DataURL
  if (msg.type === 'FETCH_IMAGE_AS_DATA_URL') {
    (async () => {
      try {
        const res = await fetch(msg.url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        const reader = new FileReader();
        const dataUrl = await new Promise((resolve, reject) => {
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error('讀取圖片失敗'));
          reader.readAsDataURL(blob);
        });
        sendResponse({ ok: true, dataUrl, mimeType: blob.type || 'image/png' });
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || String(err) });
      }
    })();
    return true;
  }

  return false;
});
