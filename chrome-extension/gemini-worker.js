/**
 * ID CMF Studio × Gemini Pro Bridge — Gemini Web Tab Worker
 * Automates the user's own signed-in https://gemini.google.com/app tab:
 * 1. Attaches Clay + Color ID (and optional Prev Render / Mask) images in order
 * 2. Inserts the 100% geometry-locked CMF prompt into the composer
 * 3. Submits the message
 * 4. Watches for the newly generated high-res image and sends it back to ID CMF Studio
 * 5. Always shows a floating manual "傳回最後一張生成圖" safety bar on screen!
 */

(() => {
  if (window.__ID_CMF_GEMINI_WORKER_LOADED__) return;
  window.__ID_CMF_GEMINI_WORKER_LOADED__ = true;

  let currentJobId = null;
  let resultObserver = null;
  let baselineImgSrcs = new Set();

  function reportStatus(stage, message) {
    chrome.runtime.sendMessage({ type: 'GEMINI_STATUS', jobId: currentJobId, stage, message }).catch(() => {});
    updateHud(message);
  }

  function dataUrlToFile(dataUrl, filename) {
    const match = String(dataUrl || '').match(/^data:([^;]+);base64,(.+)$/s);
    if (!match) return null;
    const mime = match[1];
    const bin = atob(match[2]);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new File([arr], filename, { type: mime });
  }

  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  // ==================== FLOATING STATUS & MANUAL RETURN BAR ====================
  let hudEl = null;
  let hudMsgEl = null;

  function ensureHud() {
    if (hudEl && document.body.contains(hudEl)) return;
    hudEl = document.createElement('div');
    hudEl.id = 'id-cmf-bridge-hud';
    hudEl.style.cssText = [
      'position:fixed',
      'right:18px',
      'bottom:18px',
      'z-index:2147483647',
      'background:rgba(15,20,28,0.96)',
      'color:#e6edf3',
      'border:1px solid rgba(34,211,238,0.55)',
      'border-radius:12px',
      'padding:10px 14px',
      'font:12px/1.4 "Inter","Noto Sans TC",system-ui,sans-serif',
      'box-shadow:0 12px 36px rgba(0,0,0,0.55)',
      'max-width:340px',
      'display:flex',
      'flex-direction:column',
      'gap:8px'
    ].join(';');

    const title = document.createElement('div');
    title.style.cssText = 'display:flex;align-items:center;justify-content:space-between;font-weight:700;color:#67e8f9;font-size:11.5px;';
    title.innerHTML = '<span>⚡ ID CMF Studio 橋接器</span>';

    const closeBtn = document.createElement('button');
    closeBtn.textContent = '×';
    closeBtn.style.cssText = 'background:none;border:none;color:#94a3b8;font-size:16px;cursor:pointer;line-height:1;padding:0 2px;';
    closeBtn.onclick = () => {
      stopWatching();
      hudEl.remove();
      hudEl = null;
    };
    title.appendChild(closeBtn);

    hudMsgEl = document.createElement('div');
    hudMsgEl.style.cssText = 'color:#cbd5e1;font-size:11px;';
    hudMsgEl.textContent = '已連線，待命中…';

    const sendBackBtn = document.createElement('button');
    sendBackBtn.textContent = '📤 手動傳回最新生成圖至 ID CMF Studio';
    sendBackBtn.style.cssText = [
      'background:linear-gradient(90deg,#06b6d4,#0ea5e9)',
      'color:#020617',
      'font-weight:700',
      'border:none',
      'border-radius:7px',
      'padding:6px 10px',
      'font-size:11px',
      'cursor:pointer'
    ].join(';');
    sendBackBtn.onclick = () => sendLatestGeneratedImage(true);

    hudEl.appendChild(title);
    hudEl.appendChild(hudMsgEl);
    hudEl.appendChild(sendBackBtn);
    document.body.appendChild(hudEl);
  }

  function updateHud(text) {
    ensureHud();
    if (hudMsgEl) hudMsgEl.textContent = text;
  }

  // ==================== COMPOSER & DOM HELPERS ====================
  function findComposer() {
    const selectors = [
      'rich-textarea [contenteditable="true"]',
      'div.ql-editor[contenteditable="true"]',
      'div[contenteditable="true"][role="textbox"]',
      'div[contenteditable="true"]',
      'textarea'
    ];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el && el.offsetParent !== null) return el;
    }
    return null;
  }

  function findSendButton() {
    const candidates = Array.from(document.querySelectorAll('button'));
    return candidates.find((btn) => {
      if (btn.disabled || btn.offsetParent === null) return false;
      const aria = `${btn.getAttribute('aria-label') || ''} ${btn.title || ''} ${btn.className || ''}`.toLowerCase();
      return (
        aria.includes('send message') ||
        aria.includes('傳送訊息') ||
        aria.includes('傳送') ||
        aria.includes('submit') ||
        btn.classList.contains('send-button')
      );
    }) || null;
  }

  function findFileInput() {
    const inputs = Array.from(document.querySelectorAll('input[type="file"]'));
    return inputs.find((i) => !i.disabled) || null;
  }

  async function attachImages(images, composer) {
    const files = images
      .map((img, idx) => dataUrlToFile(img.dataUrl, img.filename || `ref_${idx + 1}.png`))
      .filter(Boolean);
    if (files.length === 0) return false;

    // Strategy 1: Paste DataTransfer directly into Gemini composer (works seamlessly for ordered uploads)
    if (composer) {
      composer.focus();
      for (const file of files) {
        const dt = new DataTransfer();
        dt.items.add(file);
        const pasteEvt = new ClipboardEvent('paste', {
          bubbles: true,
          cancelable: true,
          clipboardData: dt
        });
        composer.dispatchEvent(pasteEvt);
        await sleep(550);
      }
      // Verify if upload chips appeared; if not, fall back to input[type=file]
      const hasPreviewChip = document.querySelector('uploader-file-preview, .file-preview, img[src^="blob:"], button[aria-label*="移除"], button[aria-label*="Remove"]');
      if (hasPreviewChip) return true;
    }

    // Strategy 2: Hidden file input fallback
    const input = findFileInput();
    if (input) {
      const dt = new DataTransfer();
      files.forEach((f) => dt.items.add(f));
      input.files = dt.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      await sleep(1200);
      return true;
    }

    return false;
  }

  function insertPrompt(composer, prompt) {
    if (!composer) return false;
    composer.focus();
    if (composer.tagName === 'TEXTAREA') {
      composer.value = prompt;
      composer.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    }

    // Use execCommand('insertText') so Quill / rich-textarea internal Angular state stays synced
    try {
      const sel = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(composer);
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);
      const ok = document.execCommand('insertText', false, prompt);
      if (ok && (composer.textContent || '').trim().length > 10) {
        composer.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      }
    } catch {}

    composer.textContent = prompt;
    composer.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: prompt }));
    return true;
  }

  // ==================== RESULT IMAGE CAPTURE ====================
  function collectCandidateImages() {
    return Array.from(document.querySelectorAll('img')).filter((img) => {
      if (!img.complete) return false;
      const w = img.naturalWidth || 0;
      const h = img.naturalHeight || 0;
      if (w < 400 || h < 400) return false;
      const src = img.currentSrc || img.src || '';
      if (!src) return false;
      // Ignore user avatar / icons / uploaded input previews inside composer
      if (img.closest('uploader-file-preview, user-query, .user-query-container, .input-area-container')) return false;
      return src.startsWith('https://lh3.googleusercontent.com') || src.startsWith('blob:') || src.startsWith('data:image/');
    });
  }

  async function imageElToDataUrl(img) {
    const src = img.currentSrc || img.src || '';
    if (src.startsWith('data:image/')) {
      return { dataUrl: src, mimeType: 'image/png' };
    }
    try {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const dataUrl = c.toDataURL('image/png');
      if (dataUrl && dataUrl.length > 500) return { dataUrl, mimeType: 'image/png' };
    } catch {
      // Tainted canvas -> ask background service worker to fetch via host_permissions
    }
    const resp = await chrome.runtime.sendMessage({ type: 'FETCH_IMAGE_AS_DATA_URL', url: src });
    if (resp?.ok && resp.dataUrl) return { dataUrl: resp.dataUrl, mimeType: resp.mimeType || 'image/png' };
    throw new Error('無法讀取生成圖片像素，請在圖片上按右鍵「複製圖片」並回 ID CMF Studio 按 Ctrl+V。');
  }

  function stopWatching() {
    if (resultObserver) {
      resultObserver.disconnect();
      resultObserver = null;
    }
  }

  async function sendLatestGeneratedImage(manual = false) {
    const imgs = collectCandidateImages();
    const candidates = manual
      ? imgs
      : imgs.filter((img) => !baselineImgSrcs.has(img.currentSrc || img.src));

    if (candidates.length === 0) {
      if (manual) updateHud('目前畫面上尚未找到尺寸 >= 400px 的生成圖，請稍候再按。');
      return false;
    }

    const latest = candidates[candidates.length - 1];
    try {
      const { dataUrl, mimeType } = await imageElToDataUrl(latest);
      stopWatching();
      await chrome.runtime.sendMessage({
        type: 'GEMINI_RESULT_IMAGE',
        jobId: currentJobId,
        dataUrl,
        mimeType
      });
      updateHud('✅ 已成功傳回 ID CMF Studio！');
      return true;
    } catch (err) {
      updateHud(err.message);
      if (manual) {
        chrome.runtime.sendMessage({ type: 'GEMINI_ERROR', jobId: currentJobId, error: err.message }).catch(() => {});
      }
      return false;
    }
  }

  function startWatchingForResult() {
    stopWatching();
    let busy = false;
    resultObserver = new MutationObserver(() => {
      if (busy) return;
      const newImgs = collectCandidateImages().filter((img) => !baselineImgSrcs.has(img.currentSrc || img.src));
      if (newImgs.length > 0) {
        busy = true;
        // Brief settle delay so high-res image finishes decoding
        setTimeout(async () => {
          const ok = await sendLatestGeneratedImage(false);
          if (!ok) busy = false;
        }, 1200);
      }
    });
    resultObserver.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['src', 'currentSrc']
    });
  }

  // ==================== MAIN EXECUTION ====================
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || msg.type !== 'GEMINI_EXECUTE_RENDER') return false;
    currentJobId = msg.jobId;
    sendResponse({ ok: true });

    (async () => {
      try {
        ensureHud();
        baselineImgSrcs = new Set(collectCandidateImages().map((i) => i.currentSrc || i.src));
        reportStatus('finding_composer', '正在尋找 Gemini 輸入框（如未登入請先登入您的 Gemini Pro 帳號）…');

        let composer = null;
        for (let i = 0; i < 20; i++) {
          composer = findComposer();
          if (composer) break;
          await sleep(500);
        }

        if (!composer) {
          throw new Error('找不到 Gemini 輸入框，請確認您已登入 Gemini Pro 帳號並停留在對話頁面，再重試一次。');
        }

        reportStatus('attaching', `正在依序附加 ${msg.images.length} 張參考圖（Clay → Color ID）…`);
        const attached = await attachImages(msg.images || [], composer);

        reportStatus('typing', '正在寫入 100% 幾何鎖定 CMF 提示詞…');
        insertPrompt(composer, msg.prompt || '');
        await sleep(900);

        // Give image previews a moment to finish uploading before clicking Send
        if (attached) await sleep(1600);

        startWatchingForResult();

        const sendBtn = findSendButton();
        if (sendBtn) {
          sendBtn.click();
          reportStatus('generating', '已自動送出至 Gemini Pro！正在等候 Nano Banana 生成渲染圖（完成後自動傳回）…');
        } else {
          reportStatus('waiting_manual_send', '已填妥參考圖與提示詞！請確認畫面後點擊「送出」，生成後將自動傳回 ID CMF Studio。');
        }
      } catch (err) {
        chrome.runtime.sendMessage({ type: 'GEMINI_ERROR', jobId: currentJobId, error: err?.message || String(err) }).catch(() => {});
        updateHud(`⚠️ ${err?.message || String(err)}`);
      }
    })();

    return true;
  });
})();
