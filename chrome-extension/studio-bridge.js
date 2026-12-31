/**
 * ID CMF Studio × Gemini Pro Bridge — Studio Content Script
 * Runs on ID CMF Studio page to relay messages between page JS (window.postMessage)
 * and the local extension service worker (chrome.runtime).
 */

(() => {
  if (window.__ID_CMF_STUDIO_BRIDGE_LOADED__) return;
  window.__ID_CMF_STUDIO_BRIDGE_LOADED__ = true;

  const TO_PAGE = 'ID_CMF_EXTENSION';
  const FROM_PAGE = 'ID_CMF_STUDIO_PAGE';

  function announceReady() {
    window.postMessage({ source: TO_PAGE, type: 'BRIDGE_READY', version: '1.0.0' }, '*');
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data || event.data.source !== FROM_PAGE) return;
    const msg = event.data;

    if (msg.type === 'BRIDGE_PING') {
      chrome.runtime.sendMessage({ type: 'STUDIO_PING' }, () => {
        announceReady();
      });
      return;
    }

    if (msg.type === 'BRIDGE_START_RENDER') {
      chrome.runtime.sendMessage({
        type: 'STUDIO_START_RENDER',
        jobId: msg.jobId,
        prompt: msg.prompt,
        images: msg.images,
        aspectRatio: msg.aspectRatio,
        resolution: msg.resolution
      });
    }
  });

  chrome.runtime.onMessage.addListener((msg) => {
    if (!msg || !msg.type) return;
    if (['BRIDGE_STATUS', 'BRIDGE_RESULT', 'BRIDGE_ERROR'].includes(msg.type)) {
      window.postMessage({ source: TO_PAGE, ...msg }, '*');
    }
  });

  announceReady();
  setTimeout(announceReady, 800);
})();
