/**
 * ID CMF Studio V4.1 — Main Application Controller
 * Global state management (incl. lockedAspectRatio), UI binding,
 * Color ID linkage, Before/After slider, API orchestration & History restore.
 */

import {
  validateImagePair,
  detectBestAspectRatio,
  padImageToAspectRatio,
  detectColorIdParts,
  createManualPartFromHex,
  sampleColorAtNormalizedPoint,
  findClosestPartIndex,
  generateBinaryMask,
  compressPayloadForApi,
  generateDemoImages,
  loadImageFromSource,
  readFileAsDataUrl,
  formatBytes
} from './colorIdEngine.js';

import {
  HP_STANDARD_SWATCHES,
  PANTONE_COATED_LIST,
  PANTONE_FAMILIES,
  lookupPantoneHex,
  parsePaletteFile,
  loadCustomPaletteTabs,
  saveCustomPaletteTabs,
  exportExcelTemplate
} from './paletteManager.js';

import {
  MATERIALS,
  TEAM_PRESETS,
  getMaterialById,
  buildFullRenderPrompt,
  buildLocalEditPrompt
} from './promptBuilder.js';

import {
  composeWithCmfFooter,
  triggerDownload,
  exportHistoryBatchZip,
  sanitizeFilename
} from './canvasExporter.js';

const SETTINGS_STORAGE_KEY = 'id_cmf_studio_settings_v4';

function isStaticHost() {
  const host = String(location.hostname || '').toLowerCase();
  return host.endsWith('.github.io') || location.protocol === 'file:';
}

const DEFAULT_SETTINGS = {
  model: 'gemini-nano-banana-3',
  customModel: '',
  connMode: isStaticHost() ? 'gemini_web' : 'proxy', // 'gemini_web' | 'direct' | 'proxy'
  accessCode: '',
  proxyUrl: '',
  personalApiKey: '',
  logoDataUrl: '',
  projectCode: 'HP_OmniBook_Ultra_2027',
  watermark: 'CONFIDENTIAL - INTERNAL USE ONLY'
};

const CREO_CONFIG_PRO_TEMPLATE = `! =====================================================================
! ID CMF Studio V4.1 — PTC Creo 部門標準 config.pro 設定範例
! 用途：自動掛載無反光純色外觀庫，並提供 cid / aaon 一鍵輸出對應鍵
! =====================================================================

! 1. 自動掛載團隊共用 AI_ColorID.dmt 外觀庫（請替換為實際伺服器路徑）
global_appearance_file \\\\fileserver\\ID_Library\\Creo\\AI_ColorID.dmt

! 2. 預留啟動範本參考路徑（於範本內預建 AI_CAM_01 / AI_CLAY / AI_COLOR_ID）
! template_solidpart \\\\fileserver\\ID_Library\\Creo\\Templates\\start_part_id.prt
! template_designasm \\\\fileserver\\ID_Library\\Creo\\Templates\\start_asm_id.asm

! 3. 預設匯出影像品質建議
png_output_dpi 300
anti_alias_edge_display yes

! 4. Mapkey [cid]：一鍵切換 AI_CAM_01 + AI_COLOR_ID + 關閉反鋸齒 + 另存 4K PNG
! （註：不同 Creo 版本選單路徑可能微調，建議管理員於「選項 → 環境 → 對應鍵設定」錄製後覆寫此區）
mapkey cid @MAPKEY_NAME一鍵輸出 4K Color ID;@MAPKEY_LABELID ColorID Export;\\
 ~ Command \`ProCmdViewManager\`;\\
 ~ Activate \`view_mgr\` \`AI_CAM_01\`;\\
 ~ Select \`view_mgr\` \`TabControl\` 1 \`Appearances\`;\\
 ~ Activate \`view_mgr\` \`AI_COLOR_ID\`;\\
 ~ Close \`view_mgr\` \`view_mgr\`;\\
 ~ Command \`ProCmdRibbonOptionsDlg\`;\\
 ~ Select \`main_dlg_cur\` \`Options\` 1 \`EntityDisplay\`;\\
 ~ Activate \`main_dlg_cur\` \`AntiAliasingOff\`;\\
 ~ Activate \`main_dlg_cur\` \`OK\`;\\
 ~ Command \`ProCmdModelSaveAs\`;\\
 ~ Select \`file_saveas\` \`type_option\` 1 \`png\`;

! 5. Mapkey [aaon]：匯出完成後一鍵還原日常建模反鋸齒顯示
mapkey aaon @MAPKEY_NAME還原日常反鋸齒;@MAPKEY_LABELRestore Anti-Aliasing;\\
 ~ Command \`ProCmdRibbonOptionsDlg\`;\\
 ~ Select \`main_dlg_cur\` \`Options\` 1 \`EntityDisplay\`;\\
 ~ Activate \`main_dlg_cur\` \`AntiAliasingOn\`;\\
 ~ Activate \`main_dlg_cur\` \`OK\`;
`;

const CREO_DMT_SPEC_TEMPLATE = `! =====================================================================
! ID CMF Studio V4.1 — AI_ColorID.dmt 標準無反光純色球建置規範
! 於 Creo「檢視 → 外觀 → 外觀管理員」建立下列 6 顆純色球並另存為 AI_ColorID.dmt
! 共通參數：Ambient = 100 | Diffuse = 0 | Specular = 0 | Reflection = 0 | Shininess = 0
! 載入方式：使用「檔案 → 附加 (Append)」，切勿點選「開啟」以免覆蓋原有材質！
! =====================================================================

[CID_01_Red]      RGB = (255,   0,   0)  HEX = #FF0000  -> 上蓋 A 件 / 主要外殼
[CID_02_Blue]     RGB = (  0,   0, 255)  HEX = #0000FF  -> 中框 / 側邊飾條 / 鍵盤 C 件
[CID_03_Green]    RGB = (  0, 255,   0)  HEX = #00FF00  -> 底殼 D 件 / 後蓋
[CID_04_Yellow]   RGB = (255, 255,   0)  HEX = #FFFF00  -> 按鍵 / 轉軸 / CNC 鑽切亮邊
[CID_05_Cyan]     RGB = (  0, 255, 255)  HEX = #00FFFF  -> PMMA 導光件 / 品牌 Logo
[CID_06_Magenta]  RGB = (255,   0, 255)  HEX = #FF00FF  -> 橡膠腳墊 / 皮革或編織布區塊

! 場景設定 (AI_Flat_Scene.scn) 建議：
! 1. 檢視 → 模型顯示：取消勾選「陰影」、「反射」、「環境遮蔽 (AO)」
! 2. 場景 → 編輯場景 → 燈光：關閉所有方向光，僅保留 Ambient = 100%
! 3. 檔案 → 選項 → 圖元顯示：匯出 Color ID 前關閉反鋸齒 (Anti-Aliasing Off)
`;

// ==================== GLOBAL APP STATE ====================
const appState = {
  settings: loadSettings(),
  clayRawImg: null,
  clayRawDataUrl: '',
  colorIdRawImg: null,
  colorIdRawDataUrl: '',
  // Padded canvases (always used for viewport, Before/After, Color ID & API)
  clayPaddedCanvas: null,
  clayPaddedDataUrl: '',
  colorIdPaddedCanvas: null,
  colorIdPaddedDataUrl: '',
  padColorUsed: '#FFFFFF',
  validationOk: false,
  detectedRatio: '',
  wasAutoPadded: false,
  lockedAspectRatio: '', // Locked upon first full render for strict local-edit alignment
  parts: [],
  selectedPartId: null,
  activeView: 'clay', // 'clay' | 'colorId' | 'compare'
  eyedropperActive: false,
  resolution: '2K', // '1K' | '2K' | '4K'
  backgroundMode: 'studio', // 'studio' | 'transparent'
  attachFooter: true,
  isRendering: false,
  currentRenderDataUrl: '',
  currentRenderMeta: null,
  activePaletteTab: 'hp', // 'hp' | 'pantone' | customTab.id
  customPaletteTabs: loadCustomPaletteTabs(),
  pantoneSearch: '',
  pqFamily: 'all',
  pqSearch: '',
  pmFamily: 'all',
  pmSearch: '',
  history: [], // [{ id, imageDataUrl, resolution, aspectRatio, backgroundMode, model, createdAt, partsSnapshot, isLocalEdit, selected }]
  activeHistoryId: null,
  comparePercent: 50,
  compareMode: 'slider', // 'slider' | 'overlay'
  extensionReady: false,
  extensionJob: null
};

// ==================== DOM HELPERS ====================
const $ = (id) => document.getElementById(id);

function showToast(message, type = 'info') {
  const container = $('toastContainer');
  const colors = {
    info: 'bg-[#161e29] border-cyan-500/45 text-cyan-100',
    success: 'bg-emerald-950/95 border-emerald-500/50 text-emerald-100',
    warn: 'bg-amber-950/95 border-amber-400/50 text-amber-100',
    error: 'bg-red-950/95 border-red-500/55 text-red-100'
  };
  const el = document.createElement('div');
  el.className = `pointer-events-auto modal-panel px-3.5 py-2 rounded-lg border shadow-xl text-xs font-medium max-w-xs ${colors[type] || colors.info}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.transition = 'opacity 0.25s ease';
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 260);
  }, 3200);
}

function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    const merged = { ...DEFAULT_SETTINGS, ...parsed };
    // Auto-migrate visitors on static hosts (GitHub Pages) away from broken default '/api/generate'
    if (isStaticHost() && merged.connMode === 'proxy' && !String(merged.proxyUrl || '').trim()) {
      merged.connMode = 'gemini_web';
    }
    return merged;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings(next) {
  appState.settings = { ...appState.settings, ...next };
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(appState.settings));
  } catch (err) {
    showToast('localStorage 空間不足（可能因 Logo 檔案過大），請壓縮 Logo 後重試。', 'warn');
    console.warn(err);
  }
}

function getEffectiveModel() {
  if (appState.settings.model === '__custom__') {
    return appState.settings.customModel.trim() || 'gemini-nano-banana-3';
  }
  return appState.settings.model || 'gemini-nano-banana-3';
}

function getEffectiveAspectRatio() {
  return appState.lockedAspectRatio || appState.detectedRatio || '16:9';
}

function getSelectedPart() {
  return appState.parts.find((p) => p.id === appState.selectedPartId) || null;
}

function clonePartsSnapshot() {
  return JSON.parse(JSON.stringify(appState.parts));
}

// ==================== TOP BAR & ERROR BANNER ====================
function syncHeaderBadges() {
  const model = getEffectiveModel();
  $('activeModelLabel').textContent = model;
  $('renderOverlayModel').textContent = model;
  const pill = $('connModePill');
  if (appState.settings.connMode === 'gemini_web') {
    if (appState.extensionReady) {
      pill.textContent = '⚡ Gemini Pro 橋接已連線';
      pill.className = 'hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-cyan-500/20 text-cyan-200 border border-cyan-400/55 hover:brightness-110 transition cursor-pointer';
    } else {
      pill.textContent = '🌐 網頁版 Gemini';
      pill.className = 'hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-sky-500/15 text-sky-300 border border-sky-400/35 hover:brightness-110 transition cursor-pointer';
    }
  } else if (appState.settings.connMode === 'direct') {
    pill.textContent = '🔑 個人直連';
    pill.className = 'hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-500/15 text-amber-300 border border-amber-400/35 hover:brightness-110 transition cursor-pointer';
  } else {
    pill.textContent = '🏢 團隊代理';
    pill.className = 'hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/10 text-emerald-300 border border-emerald-500/30 hover:brightness-110 transition cursor-pointer';
  }
}

function showErrorBanner(title, message, { showQuickSwitch = false, showBillingLink = false, rawDetails = '' } = {}) {
  $('errorTitle').textContent = title;
  $('errorMessage').textContent = message;
  if (rawDetails) {
    $('errorRawText').textContent = rawDetails;
    $('errorRawDetails').classList.remove('hidden');
    $('errorRawDetails').open = false;
  } else {
    $('errorRawDetails').classList.add('hidden');
    $('errorRawText').textContent = '';
  }
  $('btnErrOpenBilling').classList.toggle('hidden', !showBillingLink);
  $('errorActions').classList.toggle('hidden', !showQuickSwitch && !showBillingLink);
  $('errorBanner').classList.remove('hidden');
}

function hideErrorBanner() {
  $('errorBanner').classList.add('hidden');
}

// ==================== IMAGE UPLOAD, VALIDATION & AUTO-PADDING ====================
async function handleUploadFile(slot, file) {
  if (!file) return;
  if (!file.type.startsWith('image/')) {
    showToast('請上傳有效的 PNG / JPG / WebP 圖片檔案。', 'warn');
    return;
  }
  try {
    const dataUrl = await readFileAsDataUrl(file);
    const img = await loadImageFromSource(dataUrl);
    if (slot === 'clay') {
      appState.clayRawImg = img;
      appState.clayRawDataUrl = dataUrl;
    } else {
      appState.colorIdRawImg = img;
      appState.colorIdRawDataUrl = dataUrl;
    }
    await runDualImagePipeline({ autoDetect: true });
  } catch (err) {
    showToast(`載入失敗：${err.message}`, 'error');
  }
}

async function runDualImagePipeline({ autoDetect = true } = {}) {
  hideErrorBanner();

  const clayDz = $('clayDropzone');
  const idDz = $('colorIdDropzone');
  const valBox = $('validationBox');
  const aspectBox = $('aspectBadgeBox');
  const padBox = $('paddingBadgeBox');

  // Update thumbnails
  if (appState.clayRawImg) {
    $('clayThumb').src = appState.clayRawDataUrl;
    $('clayThumb').classList.remove('hidden');
    $('clayPlaceholder').classList.add('hidden');
    $('claySizeTag').textContent = `${appState.clayRawImg.naturalWidth}×${appState.clayRawImg.naturalHeight}`;
    $('claySizeTag').classList.remove('hidden');
  }
  if (appState.colorIdRawImg) {
    $('colorIdThumb').src = appState.colorIdRawDataUrl;
    $('colorIdThumb').classList.remove('hidden');
    $('colorIdPlaceholder').classList.add('hidden');
    $('colorIdSizeTag').textContent = `${appState.colorIdRawImg.naturalWidth}×${appState.colorIdRawImg.naturalHeight}`;
    $('colorIdSizeTag').classList.remove('hidden');
  }

  // Validate pair
  const check = validateImagePair(appState.clayRawImg, appState.colorIdRawImg);

  clayDz.classList.remove('dropzone-error', 'dropzone-ok');
  idDz.classList.remove('dropzone-error', 'dropzone-ok');
  $('clayCheckIcon').classList.add('hidden');
  $('colorIdCheckIcon').classList.add('hidden');

  if (check.pending) {
    appState.validationOk = false;
    valBox.classList.add('hidden');
    aspectBox.classList.add('hidden');
    padBox.classList.add('hidden');
    updateActionButtons();
    renderViewport();
    return;
  }

  if (!check.valid) {
    appState.validationOk = false;
    appState.clayPaddedCanvas = null;
    appState.colorIdPaddedCanvas = null;
    clayDz.classList.add('dropzone-error');
    idDz.classList.add('dropzone-error');
    valBox.className = 'rounded-lg p-2.5 text-[11px] leading-snug border bg-red-950/70 border-red-500/60 text-red-200';
    valBox.textContent = `⚠ ${check.reason}`;
    valBox.classList.remove('hidden');
    aspectBox.classList.add('hidden');
    padBox.classList.add('hidden');
    $('outputRatioBadge').textContent = '比例不一致';
    $('lockedRatioChip').classList.add('hidden');
    updateActionButtons();
    renderViewport();
    return;
  }

  // Valid match!
  appState.validationOk = true;
  appState.lockedAspectRatio = ''; // Reset lock when a fresh pair is loaded
  appState.currentRenderDataUrl = '';
  clayDz.classList.add('dropzone-ok');
  idDz.classList.add('dropzone-ok');
  $('clayCheckIcon').classList.remove('hidden');
  $('colorIdCheckIcon').classList.remove('hidden');
  valBox.classList.add('hidden');

  // Detect best aspect ratio among 14 official presets
  const detection = detectBestAspectRatio(check.width, check.height);
  appState.detectedRatio = detection.aspectRatio;
  appState.wasAutoPadded = detection.needsPadding;

  const clayPad = padImageToAspectRatio(appState.clayRawImg, detection.aspectRatio, {
    isColorId: false,
    forcePad: detection.needsPadding
  });
  const idPad = padImageToAspectRatio(appState.colorIdRawImg, detection.aspectRatio, {
    isColorId: true,
    padColor: '#FFFFFF',
    forcePad: detection.needsPadding
  });

  appState.clayPaddedCanvas = clayPad.canvas;
  appState.clayPaddedDataUrl = clayPad.dataUrl;
  appState.colorIdPaddedCanvas = idPad.canvas;
  appState.colorIdPaddedDataUrl = idPad.dataUrl;
  appState.padColorUsed = idPad.fillHex;

  // Update preview thumbs to padded images so everything stays 100% consistent
  $('clayThumb').src = appState.clayPaddedDataUrl;
  $('colorIdThumb').src = appState.colorIdPaddedDataUrl;
  if (clayPad.padded) {
    $('claySizeTag').textContent = `${clayPad.width}×${clayPad.height}`;
    $('colorIdSizeTag').textContent = `${idPad.width}×${idPad.height}`;
  }

  $('aspectBadgeText').textContent = `已鎖定比例：${detection.aspectRatio}（自動偵測）`;
  aspectBox.classList.remove('hidden');

  if (detection.needsPadding) {
    $('paddingBadgeText').textContent = `已自動補邊至 ${detection.aspectRatio}（確保零拉伸，原誤差 ${(detection.errorPct * 100).toFixed(1)}%）`;
    padBox.classList.remove('hidden');
  } else {
    padBox.classList.add('hidden');
  }

  $('outputRatioBadge').textContent = `比例鎖定 ${detection.aspectRatio}`;
  $('lockedRatioChip').textContent = `${detection.aspectRatio} · ${clayPad.width}×${clayPad.height}`;
  $('lockedRatioChip').classList.remove('hidden');

  if (autoDetect) {
    runAutoDetectParts();
  }

  updateActionButtons();
  setActiveView(appState.activeView === 'compare' ? 'colorId' : appState.activeView);
  updatePayloadEstimateBadge();
}

async function updatePayloadEstimateBadge() {
  if (!appState.clayPaddedCanvas || !appState.colorIdPaddedCanvas) {
    $('payloadSizeLabel').textContent = '—';
    return;
  }
  const roughBytes = Math.round((appState.clayPaddedDataUrl.length + appState.colorIdPaddedDataUrl.length) * 0.75);
  $('payloadSizeLabel').textContent = `原始 ${formatBytes(roughBytes)}`;
}

// ==================== DEMO MODE ====================
async function handleLoadDemo() {
  try {
    showToast('正在生成 3/4 視角筆電 Clay 與 4 色 Color ID 範例檔…', 'info');
    const demo = generateDemoImages();
    appState.clayRawDataUrl = demo.clayDataUrl;
    appState.colorIdRawDataUrl = demo.colorIdDataUrl;
    appState.clayRawImg = await loadImageFromSource(demo.clayDataUrl);
    appState.colorIdRawImg = await loadImageFromSource(demo.colorIdDataUrl);
    await runDualImagePipeline({ autoDetect: true });
    setActiveView('colorId');
    showToast(`Demo 範例載入完成！已自動拆出 ${appState.parts.length} 個標準分件。`, 'success');
  } catch (err) {
    showToast(`載入 Demo 失敗：${err.message}`, 'error');
  }
}

// ==================== AUTO-DETECT & PARTS MANAGEMENT ====================
function runAutoDetectParts() {
  if (!appState.colorIdPaddedCanvas) return;
  const detected = detectColorIdParts(appState.colorIdPaddedCanvas, {
    padColor: appState.padColorUsed || '#FFFFFF',
    minCoverageRatio: 0.0005, // < 0.05% noise filtered
    clusterThreshold: 30
  });
  appState.parts = detected;
  appState.selectedPartId = detected.length > 0 ? detected[0].id : null;
  renderPartsList();
  syncRightPanelFromSelectedPart();
  updateActionButtons();
}

function renderPartsList() {
  const list = $('partsList');
  $('partCountBadge').textContent = String(appState.parts.length);

  if (appState.parts.length === 0) {
    list.innerHTML = `
      <div class="rounded-lg border border-dashed border-[#2b3443] bg-[#151a22] p-4 text-center text-[11px] text-slate-500">
        尚未偵測到高飽和純色分件。可點擊「自動拆件偵測」或使用「吸色管」於畫布手動點選。
      </div>`;
    return;
  }

  list.innerHTML = '';
  appState.parts.forEach((part, idx) => {
    const mat = getMaterialById(part.materialId);
    const isActive = part.id === appState.selectedPartId;

    const card = document.createElement('div');
    card.className = `part-card rounded-lg border p-2 flex items-center gap-2 cursor-pointer transition ${
      isActive
        ? 'active border-cyan-400/70'
        : 'border-[#283241] bg-[#171c24] hover:border-[#3c4a5f]'
    }`;

    const idDot = document.createElement('div');
    idDot.className = 'w-6 h-6 rounded border border-white/25 shrink-0';
    idDot.style.backgroundColor = part.idHex;
    idDot.title = `Color ID: ${part.idHex}`;

    const body = document.createElement('div');
    body.className = 'flex-1 min-w-0';

    const titleRow = document.createElement('div');
    titleRow.className = 'flex items-center gap-1.5 min-w-0';

    const nameEl = document.createElement('span');
    nameEl.className = 'text-[11.5px] font-semibold text-slate-100 truncate';
    nameEl.textContent = part.name;
    nameEl.title = '雙擊修改分件名稱';
    nameEl.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      startInlineRename(nameEl, part);
    });

    titleRow.appendChild(nameEl);

    const metaRow = document.createElement('div');
    metaRow.className = 'flex items-center gap-1.5 text-[9.5px] text-slate-400 mt-0.5 truncate';
    metaRow.innerHTML = `
      <span class="font-mono text-slate-300">${part.idHex}</span>
      <span>·</span>
      <span class="truncate">${mat.shortName}</span>
      ${part.manual ? '<span class="px-1 rounded bg-amber-500/20 text-amber-300">吸色</span>' : `<span class="text-slate-500">${part.coveragePct}%</span>`}
    `;

    body.appendChild(titleRow);
    body.appendChild(metaRow);

    const cmfDot = document.createElement('div');
    cmfDot.className = `w-4 h-4 rounded-sm border border-white/20 shrink-0 ${part.isMetallic ? 'swatch-metallic' : 'swatch-flat'}`;
    cmfDot.style.backgroundColor = part.colorHex;
    cmfDot.title = `${part.colorName || ''} ${part.pantone || ''}`;

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'text-slate-500 hover:text-red-400 px-1 text-xs leading-none transition';
    delBtn.textContent = '✕';
    delBtn.title = '刪除此分件';
    delBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      appState.parts = appState.parts.filter((p) => p.id !== part.id);
      if (appState.selectedPartId === part.id) {
        appState.selectedPartId = appState.parts[0]?.id || null;
      }
      renderPartsList();
      syncRightPanelFromSelectedPart();
      updateActionButtons();
    });

    card.appendChild(idDot);
    card.appendChild(body);
    card.appendChild(cmfDot);
    card.appendChild(delBtn);

    card.addEventListener('click', () => {
      appState.selectedPartId = part.id;
      renderPartsList();
      syncRightPanelFromSelectedPart();
      updateActionButtons();
    });

    list.appendChild(card);
  });
}

function startInlineRename(nameEl, part) {
  const input = document.createElement('input');
  input.type = 'text';
  input.value = part.name;
  input.className = 'w-full px-1.5 py-0.5 rounded bg-[#0c1016] border border-cyan-400 text-[11px] text-white focus:outline-none';
  nameEl.replaceWith(input);
  input.focus();
  input.select();

  const commit = () => {
    const val = input.value.trim();
    if (val) part.name = val;
    renderPartsList();
    syncRightPanelFromSelectedPart();
  };
  input.addEventListener('blur', commit);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') input.blur();
    if (e.key === 'Escape') {
      input.value = part.name;
      input.blur();
    }
  });
}

// ==================== VIEWPORT & BEFORE/AFTER SLIDER ====================
function setActiveView(view) {
  appState.activeView = view;
  document.querySelectorAll('.view-tab').forEach((btn) => {
    const active = btn.dataset.view === view;
    btn.className = active
      ? 'view-tab whitespace-nowrap px-2.5 py-1 rounded-md text-[11px] font-semibold transition bg-cyan-500/20 text-cyan-200 border border-cyan-500/35'
      : 'view-tab whitespace-nowrap px-2.5 py-1 rounded-md text-[11px] font-semibold transition text-slate-400 hover:text-slate-200 border border-transparent';
  });
  renderViewport();
}

function renderViewport() {
  const empty = $('viewportEmpty');
  const singleWrap = $('singleImageWrap');
  const compareWrap = $('compareWrap');
  const canvas = $('viewportCanvas');
  const hint = $('viewportHint');

  if (!appState.clayRawImg && !appState.colorIdRawImg && !appState.currentRenderDataUrl) {
    empty.classList.remove('hidden');
    singleWrap.classList.add('hidden');
    compareWrap.classList.add('hidden');
    return;
  }

  empty.classList.add('hidden');

  if (appState.activeView === 'compare' && appState.currentRenderDataUrl) {
    singleWrap.classList.add('hidden');
    compareWrap.classList.remove('hidden');
    const baContainer = $('baContainer');
    baContainer.classList.toggle('checkerboard-bg', appState.backgroundMode === 'transparent');
    $('baBeforeImg').src = appState.clayPaddedDataUrl || appState.clayRawDataUrl;
    $('baAfterImg').src = appState.currentRenderDataUrl;
    applyCompareMode(appState.compareMode);
    hint.textContent = '左右拖曳分隔線或切換 50% 疊圖驗收幾何零變形';
    return;
  }

  compareWrap.classList.add('hidden');
  singleWrap.classList.remove('hidden');

  const sourceCanvas = appState.activeView === 'colorId'
    ? appState.colorIdPaddedCanvas
    : appState.clayPaddedCanvas;
  const fallbackImg = appState.activeView === 'colorId'
    ? appState.colorIdRawImg
    : appState.clayRawImg;

  canvas.classList.toggle('crisp-pixels', appState.activeView === 'colorId');
  canvas.classList.toggle('eyedropper-active', appState.eyedropperActive && appState.activeView === 'colorId');

  const ctx = canvas.getContext('2d');
  if (sourceCanvas) {
    canvas.width = sourceCanvas.width;
    canvas.height = sourceCanvas.height;
    ctx.imageSmoothingEnabled = appState.activeView !== 'colorId';
    ctx.drawImage(sourceCanvas, 0, 0);
  } else if (fallbackImg) {
    canvas.width = fallbackImg.naturalWidth || fallbackImg.width;
    canvas.height = fallbackImg.naturalHeight || fallbackImg.height;
    ctx.imageSmoothingEnabled = appState.activeView !== 'colorId';
    ctx.drawImage(fallbackImg, 0, 0);
  } else {
    singleWrap.classList.add('hidden');
    empty.classList.remove('hidden');
  }

  if (appState.activeView === 'colorId') {
    hint.textContent = appState.eyedropperActive
      ? '吸色管模式啟用中：點擊極細色塊（如 CNC 亮邊）加入分件，按 Esc 退出'
      : '點擊產品任一色塊即可聯動選取分件與右側 CMF 面板';
  } else if (appState.activeView === 'compare') {
    hint.textContent = '尚未產生 AI 渲染圖，請點擊右側「開始渲染（全圖）」';
    // Show Clay cleanly when compare has no render yet
    if (appState.clayPaddedCanvas) {
      canvas.width = appState.clayPaddedCanvas.width;
      canvas.height = appState.clayPaddedCanvas.height;
      ctx.drawImage(appState.clayPaddedCanvas, 0, 0);
    }
  } else {
    hint.textContent = appState.wasAutoPadded
      ? `已顯示自動補邊後 Clay 圖（${appState.detectedRatio}）`
      : '檢視 Creo 灰模光影與結構倒角';
  }
}

function applyCompareMode(mode) {
  appState.compareMode = mode === 'overlay' ? 'overlay' : 'slider';
  const isOverlay = appState.compareMode === 'overlay';
  const afterLayer = $('baAfterLayer');
  const divider = $('baDivider');
  if (isOverlay) {
    afterLayer.style.clipPath = 'inset(0 0 0 0)';
    afterLayer.style.opacity = '0.5';
    divider.classList.add('hidden');
  } else {
    afterLayer.style.opacity = '1';
    divider.classList.remove('hidden');
    applyCompareSlider(appState.comparePercent);
  }
  $('btnCompareSliderMode').className = !isOverlay
    ? 'px-2.5 py-0.5 rounded-full font-semibold bg-cyan-500/20 text-cyan-200 border border-cyan-400/40 transition'
    : 'px-2.5 py-0.5 rounded-full font-semibold text-slate-400 hover:text-white border border-transparent transition';
  $('btnCompareOverlayMode').className = isOverlay
    ? 'px-2.5 py-0.5 rounded-full font-semibold bg-emerald-500/20 text-emerald-200 border border-emerald-400/40 transition'
    : 'px-2.5 py-0.5 rounded-full font-semibold text-slate-400 hover:text-white border border-transparent transition';
}

function applyCompareSlider(percent) {
  const clamped = Math.max(0, Math.min(100, percent));
  appState.comparePercent = clamped;
  if (appState.compareMode === 'overlay') return;
  $('baAfterLayer').style.clipPath = `inset(0 0 0 ${clamped}%)`;
  $('baDivider').style.left = `${clamped}%`;
}

function initCompareSliderDrag() {
  const container = $('baContainer');
  let dragging = false;

  const updateFromEvent = (clientX) => {
    const rect = container.getBoundingClientRect();
    if (rect.width <= 0) return;
    applyCompareSlider(((clientX - rect.left) / rect.width) * 100);
  };

  container.addEventListener('pointerdown', (e) => {
    dragging = true;
    container.setPointerCapture(e.pointerId);
    updateFromEvent(e.clientX);
  });
  container.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    updateFromEvent(e.clientX);
  });
  container.addEventListener('pointerup', () => { dragging = false; });
  container.addEventListener('pointercancel', () => { dragging = false; });
}

function setEyedropperActive(enabled) {
  appState.eyedropperActive = enabled;
  const btn = $('btnEyedropper');
  if (enabled) {
    if (appState.colorIdPaddedCanvas) setActiveView('colorId');
    btn.className = 'py-1.5 px-2.5 rounded-md text-[11px] font-semibold bg-cyan-500/25 text-cyan-200 border border-cyan-400 transition flex items-center justify-center gap-1 whitespace-nowrap shadow shadow-cyan-500/25';
  } else {
    btn.className = 'py-1.5 px-2.5 rounded-md text-[11px] font-semibold bg-[#1c232e] hover:bg-[#252f3e] disabled:opacity-40 disabled:cursor-not-allowed text-slate-100 border border-[#313c4e] transition flex items-center justify-center gap-1 whitespace-nowrap';
    $('eyedropperHud').classList.add('hidden');
  }
  renderViewport();
}

function initViewportCanvasInteraction() {
  const canvas = $('viewportCanvas');
  const hud = $('eyedropperHud');

  canvas.addEventListener('pointermove', (e) => {
    if (!appState.eyedropperActive || appState.activeView !== 'colorId' || !appState.colorIdPaddedCanvas) {
      hud.classList.add('hidden');
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    if (nx < 0 || nx > 1 || ny < 0 || ny > 1) {
      hud.classList.add('hidden');
      return;
    }
    const sample = sampleColorAtNormalizedPoint(appState.colorIdPaddedCanvas, nx, ny);
    $('eyedropperSwatch').style.backgroundColor = sample.hex;
    $('eyedropperHex').textContent = sample.hex;
    hud.style.left = `${e.clientX + 16}px`;
    hud.style.top = `${e.clientY - 12}px`;
    hud.classList.remove('hidden');
  });

  canvas.addEventListener('pointerleave', () => hud.classList.add('hidden'));

  canvas.addEventListener('click', (e) => {
    if (appState.activeView !== 'colorId' || !appState.colorIdPaddedCanvas) return;
    const rect = canvas.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    const sample = sampleColorAtNormalizedPoint(appState.colorIdPaddedCanvas, nx, ny);

    const matchIdx = findClosestPartIndex(appState.parts, sample.hex, appState.eyedropperActive ? 20 : 42);

    if (appState.eyedropperActive) {
      if (matchIdx >= 0) {
        appState.selectedPartId = appState.parts[matchIdx].id;
        showToast(`已定位現有分件：${appState.parts[matchIdx].name} (${appState.parts[matchIdx].idHex})`, 'info');
      } else {
        const newPart = createManualPartFromHex(sample.hex, appState.parts.length);
        appState.parts.push(newPart);
        appState.selectedPartId = newPart.id;
        showToast(`吸色成功！已新增分件 ${sample.hex}`, 'success');
      }
      setEyedropperActive(false);
      renderPartsList();
      syncRightPanelFromSelectedPart();
      updateActionButtons();
      return;
    }

    // Normal Color ID click-to-select linkage
    if (matchIdx >= 0) {
      appState.selectedPartId = appState.parts[matchIdx].id;
      renderPartsList();
      syncRightPanelFromSelectedPart();
      updateActionButtons();
    }
  });
}

// ==================== RIGHT PANEL: 9 MATERIALS, OPTICAL SLIDERS & PRESETS ====================
function renderMaterialGrid() {
  const grid = $('materialGrid');
  grid.innerHTML = '';
  for (const mat of MATERIALS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.matId = mat.id;
    btn.className = 'mat-card';
    btn.innerHTML = `
      <div class="mat-thumb ${mat.thumbClass}">
        <div class="mat-orb"></div>
        <span class="absolute top-1 left-1 px-1 py-0.2 rounded bg-black/65 text-[8.5px] font-mono text-slate-300">${mat.index}</span>
      </div>
      <div class="mt-1.5 px-0.5">
        <p class="text-[10.5px] font-bold text-slate-100 leading-tight truncate">${mat.shortName}</p>
        <p class="text-[8.5px] text-slate-400 truncate mt-0.5">${mat.enName}</p>
      </div>
    `;
    btn.addEventListener('click', () => {
      const part = getSelectedPart();
      if (!part) {
        showToast('請先在左側選取一個分件。', 'warn');
        return;
      }
      part.materialId = mat.id;
      part.roughness = mat.defaults.roughness;
      part.specular = mat.defaults.specular;
      part.anisotropy = mat.defaults.anisotropy;
      if (!mat.hasFinish) part.finish = 'matte';
      renderPartsList();
      syncRightPanelFromSelectedPart();
    });
    grid.appendChild(btn);
  }
}

function renderTeamPresets() {
  const wrap = $('presetList');
  wrap.innerHTML = '';
  for (const preset of TEAM_PRESETS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'p-2 rounded-lg bg-[#171c24] hover:bg-[#202835] border border-[#2a3444] hover:border-cyan-400/45 text-left transition';
    btn.innerHTML = `
      <div class="flex items-center justify-between gap-1">
        <span class="text-[10px] font-bold text-slate-100 truncate">${preset.label}</span>
      </div>
      <p class="text-[9px] text-slate-400 mt-0.5 line-clamp-1">${preset.desc}</p>
    `;
    btn.addEventListener('click', () => applyTeamPreset(preset));
    wrap.appendChild(btn);
  }
}

function applyTeamPreset(preset) {
  if (appState.parts.length === 0) {
    showToast('請先上傳雙圖或載入 Demo 分件後再套用團隊配方。', 'warn');
    return;
  }

  const ruleMap = Object.fromEntries(preset.rules.map((r) => [r.match, r]));
  appState.parts.forEach((part, idx) => {
    const nameLower = `${part.name} ${part.idHex}`.toLowerCase();
    let rule = preset.rules[idx % preset.rules.length];
    if (nameLower.includes('cnc') || nameLower.includes('轉軸') || part.idHex === '#FFFF00') rule = ruleMap.cnc;
    else if (nameLower.includes('鍵盤') || nameLower.includes('觸控') || part.idHex === '#0000FF') rule = ruleMap.kb;
    else if (nameLower.includes('底殼') || nameLower.includes('掌托') || part.idHex === '#00FF00') rule = ruleMap.base;
    else if (nameLower.includes('上蓋') || nameLower.includes('a 件') || part.idHex === '#FF0000') rule = ruleMap.lid;

    if (rule) {
      part.materialId = rule.materialId;
      part.finish = rule.finish;
      part.colorName = rule.colorName;
      part.pantone = rule.pantone;
      part.colorHex = rule.colorHex;
      part.isMetallic = rule.isMetallic;
      part.roughness = rule.roughness;
      part.specular = rule.specular;
      part.anisotropy = rule.anisotropy;
    }
  });

  renderPartsList();
  syncRightPanelFromSelectedPart();
  renderPaletteSwatches();
  showToast(`已一鍵套用「${preset.label}」配方！`, 'success');
}

function syncRightPanelFromSelectedPart() {
  const part = getSelectedPart();
  const idSw = $('selectedPartIdSwatch');
  const assignedSw = $('selectedPartAssignedSwatch');

  if (!part) {
    $('selectedPartName').textContent = '尚未選取分件';
    $('selectedPartMeta').textContent = '上傳或點擊 Demo 後選取左側分件以指派 CMF';
    idSw.style.backgroundColor = '#334155';
    assignedSw.style.backgroundColor = '#475569';
    assignedSw.className = 'w-7 h-7 rounded-md border border-white/20 shrink-0 swatch-flat';
    document.querySelectorAll('.mat-card').forEach((c) => c.classList.remove('active'));
    $('finishControlBox').classList.add('hidden');
    syncPantoneQuickWindow();
    return;
  }

  const mat = getMaterialById(part.materialId);
  $('selectedPartName').textContent = part.name;
  $('selectedPartMeta').textContent = `${part.idHex} → ${part.colorName || part.pantone || part.colorHex} · ${mat.shortName}`;
  idSw.style.backgroundColor = part.idHex;
  assignedSw.style.backgroundColor = part.colorHex || '#808080';
  assignedSw.className = `w-7 h-7 rounded-md border border-white/25 shrink-0 ${part.isMetallic ? 'swatch-metallic' : 'swatch-flat'}`;

  document.querySelectorAll('.mat-card').forEach((c) => {
    c.classList.toggle('active', c.dataset.matId === part.materialId);
  });

  // Conditional finish toggle (PCR / Spray Paint)
  if (mat.hasFinish) {
    $('finishControlBox').classList.remove('hidden');
    document.querySelectorAll('.finish-btn').forEach((b) => {
      const active = b.dataset.finish === (part.finish || 'matte');
      b.className = active
        ? 'finish-btn px-2.5 py-1 text-[10.5px] font-semibold bg-cyan-500/25 text-cyan-200 transition'
        : 'finish-btn px-2.5 py-1 text-[10.5px] font-semibold bg-[#13171e] text-slate-400 hover:text-white transition';
    });
    if (mat.hasPantoneInput) {
      $('sprayPantoneRow').classList.remove('hidden');
      $('sprayPantoneInput').value = part.pantone || '';
    } else {
      $('sprayPantoneRow').classList.add('hidden');
    }
  } else {
    $('finishControlBox').classList.add('hidden');
  }

  // Optical sliders
  $('sliderRoughness').value = part.roughness;
  $('valRoughness').textContent = Number(part.roughness).toFixed(2);
  $('sliderSpecular').value = part.specular;
  $('valSpecular').textContent = Number(part.specular).toFixed(2);
  $('sliderAnisotropy').value = part.anisotropy;
  $('valAnisotropy').textContent = Number(part.anisotropy).toFixed(2);

  syncPantoneQuickWindow();
  renderPaletteSwatches();
}

// ==================== DEDICATED PANTONE COLOR PICKER (COLOR ONLY) ====================
function isLightHex(hex) {
  const clean = String(hex || '#808080').replace('#', '').trim();
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (r * 0.299 + g * 0.587 + b * 0.114) > 165;
}

/**
 * Strictly updates ONLY the selected part's rendered target color (PANTONE / HEX / isMetallic).
 * Leaves materialId, finish, roughness, specular, and anisotropy untouched!
 */
function assignPantoneColorOnly(part, { pantone, colorName, colorHex, isMetallic }) {
  if (!part) {
    showToast('請先在左側選取一個零件，再點選 PANTONE 顏色。', 'warn');
    return;
  }
  const mat = getMaterialById(part.materialId);
  part.pantone = pantone || part.pantone;
  part.colorName = colorName || pantone || colorHex;
  part.colorHex = String(colorHex || '#808080').toUpperCase();
  if (typeof isMetallic === 'boolean') part.isMetallic = isMetallic;

  renderPartsList();
  syncRightPanelFromSelectedPart();
  if (!$('pantonePickerModal').classList.contains('hidden')) {
    renderPantonePickerModal();
  }
  showToast(`已將「${part.name}」顏色設為 ${part.pantone}（保留「${mat.shortName}」工藝質感）`, 'success');
}

function filterPantoneList(family, query) {
  const q = String(query || '').trim().toLowerCase();
  return PANTONE_COATED_LIST.filter((p) => {
    const familyOk = !family || family === 'all' || p.family === family;
    if (!familyOk) return false;
    if (!q) return true;
    return (
      p.pantone.toLowerCase().includes(q) ||
      (p.note || '').toLowerCase().includes(q) ||
      p.hex.toLowerCase().includes(q)
    );
  });
}

function renderFamilyPills(containerEl, activeFamily, onSelect) {
  containerEl.innerHTML = '';
  PANTONE_FAMILIES.forEach((fam) => {
    const active = fam.id === activeFamily;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = fam.label;
    btn.className = active
      ? 'shrink-0 px-2 py-0.5 rounded-full text-[9.5px] font-bold bg-cyan-500/25 text-cyan-200 border border-cyan-400/55 transition whitespace-nowrap'
      : 'shrink-0 px-2 py-0.5 rounded-full text-[9.5px] font-medium bg-[#11161d] text-slate-400 border border-[#2a3342] hover:text-white transition whitespace-nowrap';
    btn.addEventListener('click', () => onSelect(fam.id));
    containerEl.appendChild(btn);
  });
}

function syncPantoneQuickWindow() {
  const part = getSelectedPart();
  const swEl = $('pqCurrentSwatch');
  if (!part) {
    $('pqPartLabel').textContent = '請先選取左側分件';
    $('pqColorCode').textContent = '—';
    $('pqKeepMatBadge').textContent = '保留工藝';
    swEl.style.backgroundColor = '#475569';
    swEl.className = 'w-8 h-8 rounded border border-white/25 shrink-0 swatch-flat';
  } else {
    const mat = getMaterialById(part.materialId);
    $('pqPartLabel').textContent = `${part.name} (${part.idHex})`;
    $('pqColorCode').textContent = `${part.pantone || 'Custom'} · ${(part.colorHex || '#808080').toUpperCase()}`;
    $('pqKeepMatBadge').textContent = `質感：${mat.shortName}`;
    swEl.style.backgroundColor = part.colorHex || '#808080';
    swEl.className = `w-8 h-8 rounded border border-white/25 shrink-0 ${part.isMetallic ? 'swatch-metallic' : 'swatch-flat'}`;
  }

  renderFamilyPills($('pqFamilyBar'), appState.pqFamily, (famId) => {
    appState.pqFamily = famId;
    syncPantoneQuickWindow();
  });

  const grid = $('pqSwatchGrid');
  grid.innerHTML = '';
  const items = filterPantoneList(appState.pqFamily, appState.pqSearch);
  if (items.length === 0) {
    grid.innerHTML = `<div class="col-span-6 text-center py-3 text-[10px] text-slate-500">無符合色票，可直接按「套用色碼」</div>`;
    return;
  }

  items.forEach((p) => {
    const isSel = part &&
      String(part.pantone || '').toLowerCase() === p.pantone.toLowerCase() &&
      String(part.colorHex || '').toUpperCase() === p.hex.toUpperCase();
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.title = `${p.pantone}\nHEX: ${p.hex}${p.isMetallic ? ' (金屬)' : ''}${p.note ? `\n${p.note}` : ''}\n點擊僅更改零件顏色（保留上方工藝質感）`;
    chip.className = `relative h-8 rounded-md border transition cursor-pointer ${
      p.isMetallic ? 'swatch-metallic' : 'swatch-flat'
    } ${
      isSel
        ? 'border-cyan-300 ring-2 ring-cyan-400/60 scale-[1.06] z-10'
        : 'border-white/15 hover:border-white/60 hover:scale-[1.06]'
    }`;
    chip.style.backgroundColor = p.hex;

    const shortCode = p.pantone
      .replace(/^PANTONE\s*/i, '')
      .replace(/Cool Gray\s*/i, 'CG')
      .replace(/Warm Gray\s*/i, 'WG')
      .replace(/\s*C$/i, '');
    const lbl = document.createElement('span');
    lbl.className = `text-[7.5px] font-bold font-mono leading-none px-0.5 pointer-events-none ${
      isLightHex(p.hex) ? 'text-slate-900/90' : 'text-white/95 drop-shadow'
    }`;
    lbl.textContent = shortCode;
    chip.appendChild(lbl);

    chip.addEventListener('click', () => {
      assignPantoneColorOnly(part, {
        pantone: p.pantone,
        colorName: p.note ? p.note.split('/')[0].trim() : p.pantone,
        colorHex: p.hex,
        isMetallic: Boolean(p.isMetallic)
      });
    });
    grid.appendChild(chip);
  });
}

function renderPantonePickerModal() {
  const part = getSelectedPart();
  const pillsWrap = $('pmPartPills');
  pillsWrap.innerHTML = '';

  if (appState.parts.length === 0) {
    pillsWrap.innerHTML = `<span class="text-[11px] text-amber-300">尚未載入分件，請先上傳 Clay / Color ID 雙圖或點擊「載入範例檔 (Demo)」。</span>`;
  } else {
    appState.parts.forEach((p) => {
      const mat = getMaterialById(p.materialId);
      const active = p.id === appState.selectedPartId;
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = `shrink-0 flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-left transition ${
        active
          ? 'bg-cyan-500/20 border-cyan-400 text-white shadow shadow-cyan-500/20'
          : 'bg-[#1a212c] border-[#2d3849] text-slate-300 hover:border-slate-500'
      }`;
      pill.innerHTML = `
        <span class="w-4 h-4 rounded border border-white/30 shrink-0" style="background:${p.idHex}"></span>
        <span class="w-4 h-4 rounded border border-white/25 shrink-0 ${p.isMetallic ? 'swatch-metallic' : 'swatch-flat'}" style="background:${p.colorHex || '#808080'}"></span>
        <span class="min-w-0">
          <span class="block text-[11px] font-bold leading-tight whitespace-nowrap">${p.name}</span>
          <span class="block text-[9px] text-slate-400 whitespace-nowrap">${p.pantone || p.colorHex} · 保留 ${mat.shortName}</span>
        </span>
      `;
      pill.addEventListener('click', () => {
        appState.selectedPartId = p.id;
        renderPartsList();
        syncRightPanelFromSelectedPart();
        renderPantonePickerModal();
      });
      pillsWrap.appendChild(pill);
    });
  }

  $('pmMetallicToggle').checked = Boolean(part?.isMetallic);
  $('pmCustomHex').value = /^#[0-9a-fA-F]{6}$/.test(part?.colorHex || '') ? part.colorHex : '#C0C2C4';

  renderFamilyPills($('pmFamilyBar'), appState.pmFamily, (famId) => {
    appState.pmFamily = famId;
    renderPantonePickerModal();
  });

  const grid = $('pmSwatchGrid');
  grid.innerHTML = '';
  const items = filterPantoneList(appState.pmFamily, appState.pmSearch);
  if (items.length === 0) {
    grid.innerHTML = `<div class="col-span-full text-center py-8 text-xs text-slate-400">找不到符合的 PANTONE 色票，可直接於右上方輸入色碼或使用調色盤點選「套用自訂」。</div>`;
  } else {
    items.forEach((p) => {
      const isSel = part &&
        String(part.pantone || '').toLowerCase() === p.pantone.toLowerCase() &&
        String(part.colorHex || '').toUpperCase() === p.hex.toUpperCase();
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `group rounded-lg overflow-hidden border text-left transition bg-[#171d27] cursor-pointer ${
        isSel
          ? 'border-cyan-400 ring-2 ring-cyan-400/50 scale-[1.02]'
          : 'border-[#2c3647] hover:border-cyan-300/70 hover:-translate-y-0.5'
      }`;
      card.innerHTML = `
        <div class="h-16 w-full relative ${p.isMetallic ? 'swatch-metallic' : 'swatch-flat'}" style="background:${p.hex}">
          ${p.isMetallic ? '<span class="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/60 text-[8.5px] font-bold text-cyan-200 border border-cyan-300/40">金屬</span>' : ''}
          ${isSel ? '<span class="absolute top-1.5 left-1.5 w-4 h-4 rounded-full bg-cyan-400 text-slate-950 text-[10px] font-bold flex items-center justify-center shadow">✓</span>' : ''}
        </div>
        <div class="p-2 bg-[#161b23]">
          <p class="text-[10.5px] font-bold text-white leading-tight truncate">${p.pantone.replace(/^PANTONE\s*/i, '')}</p>
          <div class="flex items-center justify-between gap-1 mt-0.5">
            <span class="text-[9px] font-mono text-cyan-300">${p.hex}</span>
            <span class="text-[8.5px] text-slate-400 truncate">${p.note || ''}</span>
          </div>
        </div>
      `;
      card.addEventListener('click', () => {
        assignPantoneColorOnly(part, {
          pantone: p.pantone,
          colorName: p.note ? p.note.split('/')[0].trim() : p.pantone,
          colorHex: p.hex,
          isMetallic: Boolean(p.isMetallic)
        });
      });
      grid.appendChild(card);
    });
  }

  $('pmStatusFooter').textContent = part
    ? `目前編輯：${part.name} → ${part.pantone || part.colorHex}（保留工藝：${getMaterialById(part.materialId).zhName}）`
    : '請先點選上方零件標籤後選擇顏色';
}

function openPantonePickerModal() {
  if (!getSelectedPart() && appState.parts.length > 0) {
    appState.selectedPartId = appState.parts[0].id;
  }
  renderPantonePickerModal();
  $('pantonePickerModal').classList.remove('hidden');
}

// ==================== MULTI-PROJECT PALETTE TABS ====================
function renderPaletteTabs() {
  const bar = $('paletteTabsBar');
  bar.innerHTML = '';

  const fixedTabs = [
    { id: 'hp', name: 'HP 常用標準色票 ★', locked: true },
    { id: 'pantone', name: 'PANTONE Coated (C)', locked: true }
  ];

  const allTabs = [...fixedTabs, ...appState.customPaletteTabs];

  for (const tab of allTabs) {
    const active = appState.activePaletteTab === tab.id;
    const btn = document.createElement('div');
    btn.className = `shrink-0 flex items-center gap-1 px-2.5 py-1 rounded-md text-[10.5px] font-semibold cursor-pointer border transition ${
      active
        ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50'
        : 'bg-[#171c24] text-slate-400 border-[#293241] hover:text-slate-200'
    }`;

    const label = document.createElement('span');
    label.className = 'whitespace-nowrap max-w-[140px] truncate';
    label.textContent = tab.name;
    btn.appendChild(label);

    if (!tab.locked) {
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.textContent = '×';
      closeBtn.title = '刪除此專案分頁';
      closeBtn.className = 'ml-0.5 text-slate-400 hover:text-red-400 text-xs leading-none';
      closeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        appState.customPaletteTabs = appState.customPaletteTabs.filter((t) => t.id !== tab.id);
        saveCustomPaletteTabs(appState.customPaletteTabs);
        if (appState.activePaletteTab === tab.id) appState.activePaletteTab = 'hp';
        renderPaletteTabs();
        renderPaletteSwatches();
        showToast(`已刪除分頁「${tab.name}」`, 'info');
      });
      btn.appendChild(closeBtn);
    }

    btn.addEventListener('click', () => {
      appState.activePaletteTab = tab.id;
      renderPaletteTabs();
      renderPaletteSwatches();
    });

    bar.appendChild(btn);
  }

  $('pantoneSearchWrap').classList.toggle('hidden', appState.activePaletteTab !== 'pantone');
}

function getActiveSwatches() {
  if (appState.activePaletteTab === 'hp') return { list: HP_STANDARD_SWATCHES, customTab: null };
  if (appState.activePaletteTab === 'pantone') {
    const q = appState.pantoneSearch.trim().toLowerCase();
    const list = PANTONE_COATED_LIST
      .filter((p) => !q || p.pantone.toLowerCase().includes(q) || (p.note || '').toLowerCase().includes(q) || p.hex.toLowerCase().includes(q))
      .map((p) => ({ code: p.pantone, pantone: p.pantone, hex: p.hex, isMetallic: p.isMetallic, note: p.note }));
    return { list, customTab: null };
  }
  const customTab = appState.customPaletteTabs.find((t) => t.id === appState.activePaletteTab);
  return { list: customTab ? customTab.swatches : [], customTab };
}

function renderPaletteSwatches() {
  const grid = $('swatchesGrid');
  grid.innerHTML = '';
  const selectedPart = getSelectedPart();
  const { list, customTab } = getActiveSwatches();

  if (list.length === 0) {
    grid.innerHTML = `<div class="col-span-2 text-center py-4 text-[11px] text-slate-500">無符合色票</div>`;
    return;
  }

  list.forEach((sw, idx) => {
    const isSel = selectedPart &&
      (selectedPart.colorHex || '').toUpperCase() === (sw.hex || '').toUpperCase() &&
      (selectedPart.pantone || '') === (sw.pantone || '');

    const card = document.createElement('div');
    card.className = `swatch-item rounded-lg border p-1.5 bg-[#161b23] hover:bg-[#1e2632] cursor-pointer transition flex flex-col gap-1.5 ${
      isSel ? 'selected border-cyan-400' : 'border-[#293342]'
    }`;

    const preview = document.createElement('div');
    preview.className = `h-9 rounded-md border border-white/15 relative ${sw.isMetallic ? 'swatch-metallic' : 'swatch-flat'}`;
    preview.style.backgroundColor = sw.hex || '#808080';

    const hexPill = document.createElement('span');
    hexPill.className = 'absolute bottom-1 left-1 px-1 py-0.2 rounded bg-black/70 text-[8.5px] font-mono text-slate-100';
    hexPill.textContent = (sw.hex || '#808080').toUpperCase();
    preview.appendChild(hexPill);

    if (sw.isMetallic) {
      const metBadge = document.createElement('span');
      metBadge.className = 'absolute top-1 right-1 px-1 py-0.2 rounded bg-cyan-500/25 border border-cyan-300/40 text-[8px] font-bold text-cyan-100';
      metBadge.textContent = '135° 金屬';
      preview.appendChild(metBadge);
    }

    const info = document.createElement('div');
    info.className = 'px-0.5 min-w-0';
    info.innerHTML = `
      <p class="text-[10px] font-bold text-slate-100 truncate" title="${sw.code || sw.pantone}">${sw.code || sw.pantone}</p>
      <p class="text-[8.5px] text-cyan-300/90 truncate">${sw.pantone || ''}</p>
      ${sw.note ? `<p class="text-[8.5px] text-slate-500 truncate">${sw.note}</p>` : ''}
    `;

    card.appendChild(preview);
    card.appendChild(info);

    // Mini color picker for unmatched PANTONE codes in imported Excel/CSV tabs
    if (customTab && sw.needsManualHex) {
      const pickerRow = document.createElement('div');
      pickerRow.className = 'flex items-center justify-between gap-1 px-0.5 pt-0.5 border-t border-[#26303e]';
      const hintTxt = document.createElement('span');
      hintTxt.className = 'text-[8px] text-amber-300 truncate';
      hintTxt.textContent = '未收錄色碼·手動補色';
      const picker = document.createElement('input');
      picker.type = 'color';
      picker.value = sw.hex || '#808080';
      picker.className = 'w-5 h-4 p-0 border-0 bg-transparent cursor-pointer shrink-0';
      picker.title = '調整預覽色 HEX（不影響送給 AI 的原始 PANTONE 文字）';
      picker.addEventListener('click', (e) => e.stopPropagation());
      picker.addEventListener('input', (e) => {
        sw.hex = e.target.value.toUpperCase();
        preview.style.backgroundColor = sw.hex;
        hexPill.textContent = sw.hex;
        saveCustomPaletteTabs(appState.customPaletteTabs);
        if (selectedPart && selectedPart.pantone === sw.pantone) {
          selectedPart.colorHex = sw.hex;
          syncRightPanelFromSelectedPart();
        }
      });
      pickerRow.appendChild(hintTxt);
      pickerRow.appendChild(picker);
      card.appendChild(pickerRow);
    }

    card.addEventListener('click', () => {
      const part = getSelectedPart();
      if (!part) {
        showToast('請先在左側選取一個分件。', 'warn');
        return;
      }
      part.colorName = sw.code || sw.pantone;
      part.pantone = sw.pantone;
      part.colorHex = sw.hex;
      part.isMetallic = Boolean(sw.isMetallic);
      renderPartsList();
      syncRightPanelFromSelectedPart();
    });

    grid.appendChild(card);
  });
}

async function handlePaletteImportFile(file) {
  if (!file) return;
  try {
    const newTab = await parsePaletteFile(file);
    appState.customPaletteTabs.push(newTab);
    saveCustomPaletteTabs(appState.customPaletteTabs);
    appState.activePaletteTab = newTab.id;
    renderPaletteTabs();
    renderPaletteSwatches();
    const unmatched = newTab.swatches.filter((s) => s.needsManualHex).length;
    showToast(
      `已匯入「${newTab.name}」（共 ${newTab.swatches.length} 色${unmatched > 0 ? `，其中 ${unmatched} 色待手動補 HEX` : ''}）`,
      unmatched > 0 ? 'warn' : 'success'
    );
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ==================== ACTION BUTTONS STATE ====================
function updateActionButtons() {
  const ready = appState.validationOk && Boolean(appState.clayPaddedCanvas) && Boolean(appState.colorIdPaddedCanvas);
  $('btnAutoDetect').disabled = !ready;
  $('btnEyedropper').disabled = !ready;
  $('btnRenderFull').disabled = !ready || appState.isRendering;

  const localReady = ready && Boolean(appState.currentRenderDataUrl) && Boolean(getSelectedPart()) && !appState.isRendering;
  $('btnRenderLocal').disabled = !localReady;

  $('btnDownloadCurrent').disabled = !appState.currentRenderDataUrl;
  const selectedHist = appState.history.filter((h) => h.selected).length;
  $('btnExportZip').disabled = selectedHist === 0;
  $('btnExportZip').textContent = selectedHist > 0 ? `打包下載 (${selectedHist} ZIP)` : '打包下載 (ZIP)';
}

// ==================== AI RENDERING ENGINE ====================
function setRenderProgress(visible, title = '', detail = '', pct = 15) {
  const ov = $('renderOverlay');
  ov.classList.toggle('hidden', !visible);
  if (visible) {
    $('renderStageTitle').textContent = title;
    $('renderStageDetail').textContent = detail;
    $('renderProgressBar').style.width = `${pct}%`;
  }
}

async function callDirectGemini({ model, apiKey, prompt, aspectRatio, resolution, backgroundMode, clayImage, colorIdImage, prevRenderImage, maskImage }) {
  const parsePart = (dataUrl, fallbackMime = 'image/png') => {
    const m = String(dataUrl || '').match(/^data:([^;]+);base64,(.+)$/s);
    if (m) return { mimeType: m[1], data: m[2] };
    return { mimeType: fallbackMime, data: dataUrl };
  };

  const parts = [{ text: prompt }];
  const clayP = parsePart(clayImage, 'image/webp');
  parts.push({ text: 'Reference Image 1 — MASTER Clay Geometry, Camera Angle, Scale & Micro-Detail Template (CRITICAL: output MUST match Image 1 1:1 pixel-for-pixel in angle, zoom, margins, silhouette, hinge opening, ports, keys, vents, seams, fillets, and chamfers):' });
  parts.push({ inlineData: { mimeType: clayP.mimeType, data: clayP.data } });

  if (colorIdImage) {
    const idP = parsePart(colorIdImage, 'image/png');
    parts.push({ text: 'Reference Image 2 — Flat Color ID Segmentation Map ONLY (maps exact regions to assigned PANTONE colors and CMF materials; NEVER bleed raw mask colors into output):' });
    parts.push({ inlineData: { mimeType: idP.mimeType, data: idP.data } });
  }
  if (prevRenderImage) {
    const prevP = parsePart(prevRenderImage, 'image/png');
    parts.push({ text: 'Reference Image 3 — Previous Approved Render (preserve 100% of every pixel outside the WHITE mask area identically):' });
    parts.push({ inlineData: { mimeType: prevP.mimeType, data: prevP.data } });
  }
  if (maskImage) {
    const maskP = parsePart(maskImage, 'image/png');
    parts.push({ text: 'Reference Image 4 — Binary Edit Mask (WHITE #FFFFFF = ONLY region to update, BLACK #000000 = strictly frozen untouched region):' });
    parts.push({ inlineData: { mimeType: maskP.mimeType, data: maskP.data } });
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey
    },
    body: JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig: {
        responseModalities: ['IMAGE'],
        imageConfig: {
          aspectRatio,
          imageSize: resolution,
          background: backgroundMode === 'transparent' ? 'TRANSPARENT' : 'OPAQUE'
        }
      }
    })
  });

  const data = await resp.json().catch(() => null);
  if (!resp.ok) {
    const err = new Error(data?.error?.message || `Gemini API 錯誤 (HTTP ${resp.status})`);
    err.status = resp.status;
    throw err;
  }

  const candidates = data?.candidates || [];
  for (const cand of candidates) {
    for (const part of cand?.content?.parts || []) {
      const inline = part.inlineData || part.inline_data;
      if (inline?.data) {
        const mime = inline.mimeType || inline.mime_type || 'image/png';
        return { dataUrl: `data:${mime};base64,${inline.data}`, mimeType: mime };
      }
    }
  }
  const blockReason = data?.promptFeedback?.blockReason || '';
  const finishReason = candidates[0]?.finishReason || '';
  throw new Error(blockReason ? `模型拒絕生成 (${blockReason})` : `模型未回傳影像 (${finishReason || 'NO_IMAGE'})`);
}

// ==================== GEMINI WEB DIRECT BRIDGE ====================
let activeGeminiWebRefs = [];
let activeGeminiWebContext = null;

function dataUrlToBlob(dataUrl) {
  const m = String(dataUrl || '').match(/^data:([^;]+);base64,(.+)$/s);
  if (!m) return null;
  const mime = m[1];
  const bin = atob(m[2]);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

async function copyImageDataUrlToClipboard(dataUrl, label) {
  try {
    if (!navigator.clipboard || typeof window.ClipboardItem === 'undefined') {
      throw new Error('瀏覽器不支援直接複製圖片，請改用「下載」');
    }
    const blob = dataUrlToBlob(dataUrl);
    if (!blob) throw new Error('圖片格式異常');
    // Ensure PNG MIME for maximum clipboard compatibility across Chrome/Edge
    let pngBlob = blob;
    if (blob.type !== 'image/png') {
      const img = await loadImageFromSource(dataUrl);
      const c = document.createElement('canvas');
      c.width = img.naturalWidth || img.width;
      c.height = img.naturalHeight || img.height;
      c.getContext('2d').drawImage(img, 0, 0);
      pngBlob = await new Promise((resolve) => c.toBlob(resolve, 'image/png'));
    }
    await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': pngBlob })]);
    showToast(`已複製「${label}」至剪貼簿！切換至 Gemini 按 Ctrl+V 即可貼上`, 'success');
  } catch (err) {
    showToast(`複製失敗：${err.message}（建議直接點擊下載按鈕）`, 'warn');
  }
}

function applyRenderedResult({ dataUrl, mimeType = 'image/png', model, targetAspectRatio, localEdit = false, selectedPart = null }) {
  if (!localEdit) {
    appState.lockedAspectRatio = targetAspectRatio;
  }

  appState.currentRenderDataUrl = dataUrl;
  appState.currentRenderMeta = {
    model,
    mimeType,
    resolution: appState.resolution,
    aspectRatio: targetAspectRatio,
    backgroundMode: appState.backgroundMode,
    isLocalEdit: localEdit,
    createdAt: new Date().toISOString()
  };

  const historyItem = {
    id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    imageDataUrl: dataUrl,
    resolution: appState.resolution,
    aspectRatio: targetAspectRatio,
    backgroundMode: appState.backgroundMode,
    model,
    isLocalEdit: localEdit,
    targetPartName: localEdit ? (selectedPart?.name || '') : '',
    createdAt: new Date().toISOString(),
    partsSnapshot: clonePartsSnapshot(),
    selected: true
  };
  appState.history.unshift(historyItem);
  appState.activeHistoryId = historyItem.id;

  $('outputRatioBadge').textContent = `已鎖定 ${appState.lockedAspectRatio || targetAspectRatio}`;
  renderHistoryStrip();
  setActiveView('compare');
  applyCompareSlider(50);
  updateActionButtons();
}

async function handleImportRenderedFile(file) {
  if (!file || !file.type.startsWith('image/')) {
    showToast('請貼上或選擇有效的圖片檔（PNG / JPG / WebP）。', 'warn');
    return;
  }
  try {
    const dataUrl = await readFileAsDataUrl(file);
    const ctx = activeGeminiWebContext || {
      localEdit: false,
      targetAspectRatio: getEffectiveAspectRatio(),
      selectedPart: getSelectedPart()
    };
    applyRenderedResult({
      dataUrl,
      mimeType: file.type || 'image/png',
      model: `${getEffectiveModel()} (Web)`,
      targetAspectRatio: ctx.targetAspectRatio,
      localEdit: ctx.localEdit,
      selectedPart: ctx.selectedPart
    });
    $('geminiWebModal').classList.add('hidden');
    showToast('已匯入 Gemini 網頁版生成結果！可拖曳 Before/After 滑桿檢視幾何對齊。', 'success');
  } catch (err) {
    showToast(`匯入失敗：${err.message}`, 'error');
  }
}

function openGeminiWebWorkflowModal({ localEdit = false, prompt, targetAspectRatio, maskCanvas = null, selectedPart = null }) {
  const safeProj = sanitizeFilename(appState.settings.projectCode || 'ID_CMF');
  activeGeminiWebContext = { localEdit, targetAspectRatio, selectedPart };

  const refs = [
    {
      label: '1. Clay 灰模圖',
      filename: `${safeProj}_01_Clay.png`,
      dataUrl: appState.clayPaddedDataUrl,
      isPixel: false
    },
    {
      label: '2. Color ID 色塊圖',
      filename: `${safeProj}_02_ColorID.png`,
      dataUrl: appState.colorIdPaddedDataUrl,
      isPixel: true
    }
  ];

  if (localEdit && appState.currentRenderDataUrl) {
    refs.push({
      label: '3. 上一次渲染圖',
      filename: `${safeProj}_03_PrevRender.png`,
      dataUrl: appState.currentRenderDataUrl,
      isPixel: false
    });
  }
  if (localEdit && maskCanvas) {
    refs.push({
      label: '4. 局部二值遮罩 Mask',
      filename: `${safeProj}_04_Mask.png`,
      dataUrl: maskCanvas.toDataURL('image/png'),
      isPixel: true
    });
  }
  activeGeminiWebRefs = refs;

  $('gwModeBadge').textContent = localEdit
    ? `局部微調 · 鎖定 ${targetAspectRatio}`
    : `全圖渲染 · 鎖定 ${targetAspectRatio} · ${appState.resolution}`;

  const grid = $('gwRefImagesGrid');
  grid.innerHTML = '';
  refs.forEach((ref) => {
    const card = document.createElement('div');
    card.className = 'rounded-lg border border-[#2a3444] bg-[#161c25] p-2 flex flex-col gap-2';

    const imgWrap = document.createElement('div');
    imgWrap.className = 'h-24 rounded bg-[#0c1016] border border-[#242e3c] flex items-center justify-center overflow-hidden';
    const img = document.createElement('img');
    img.src = ref.dataUrl;
    img.alt = ref.label;
    img.className = `max-w-full max-h-full object-contain ${ref.isPixel ? 'crisp-pixels' : ''}`;
    imgWrap.appendChild(img);

    const lbl = document.createElement('p');
    lbl.className = 'text-[10.5px] font-bold text-slate-200 truncate';
    lbl.textContent = ref.label;

    const btns = document.createElement('div');
    btns.className = 'grid grid-cols-2 gap-1';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'py-1 rounded text-[10px] font-semibold bg-sky-500/20 hover:bg-sky-500/30 text-sky-200 border border-sky-400/35';
    copyBtn.textContent = '複製圖片';
    copyBtn.addEventListener('click', () => copyImageDataUrlToClipboard(ref.dataUrl, ref.label));

    const dlBtn = document.createElement('button');
    dlBtn.type = 'button';
    dlBtn.className = 'py-1 rounded text-[10px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600';
    dlBtn.textContent = '下載';
    dlBtn.addEventListener('click', () => triggerDownload(ref.dataUrl, ref.filename));

    btns.appendChild(copyBtn);
    btns.appendChild(dlBtn);
    card.appendChild(imgWrap);
    card.appendChild(lbl);
    card.appendChild(btns);
    grid.appendChild(card);
  });

  $('gwPromptText').value = prompt;
  $('geminiWebModal').classList.remove('hidden');
}

async function handleDownloadAllGwRefs() {
  if (!activeGeminiWebRefs.length) return;
  try {
    if (window.JSZip) {
      const zip = new window.JSZip();
      activeGeminiWebRefs.forEach((ref) => {
        const b64 = String(ref.dataUrl || '').replace(/^data:[^;]+;base64,/, '');
        zip.file(ref.filename, b64, { base64: true });
      });
      const blob = await zip.generateAsync({ type: 'blob' });
      const proj = sanitizeFilename(appState.settings.projectCode || 'ID_CMF');
      triggerDownload(blob, `${proj}_GeminiWeb_Refs.zip`);
      showToast('已打包下載全部參考圖 (.zip)', 'success');
    } else {
      activeGeminiWebRefs.forEach((ref, i) => {
        setTimeout(() => triggerDownload(ref.dataUrl, ref.filename), i * 250);
      });
      showToast('已依序觸發參考圖下載', 'info');
    }
  } catch (err) {
    showToast(`下載參考圖失敗：${err.message}`, 'error');
  }
}

async function runRender({ localEdit = false } = {}) {
  if (appState.isRendering) return;
  hideErrorBanner();

  if (!appState.validationOk || !appState.clayPaddedCanvas || !appState.colorIdPaddedCanvas) {
    showToast('請先上傳解析度一致的 Clay 與 Color ID 雙圖。', 'warn');
    return;
  }

  const model = getEffectiveModel();
  const selectedPart = getSelectedPart();
  if (localEdit && (!selectedPart || !appState.currentRenderDataUrl)) {
    showToast('局部微調需先完成一次全圖渲染並選取目標分件。', 'warn');
    return;
  }

  const targetAspectRatio = localEdit
    ? (appState.lockedAspectRatio || appState.detectedRatio || '16:9')
    : (appState.detectedRatio || '16:9');

  const prompt = localEdit
    ? buildLocalEditPrompt({
        targetPart: selectedPart,
        allParts: appState.parts,
        aspectRatio: targetAspectRatio,
        backgroundMode: appState.backgroundMode
      })
    : buildFullRenderPrompt({
        parts: appState.parts,
        aspectRatio: targetAspectRatio,
        backgroundMode: appState.backgroundMode,
        resolution: appState.resolution
      });

  // Mode 1: Gemini Web Direct Workflow (no API key — auto-uses Chrome Extension Bridge if installed!)
  if (appState.settings.connMode === 'gemini_web') {
    let maskCanvas = null;
    if (localEdit) {
      const maskResult = generateBinaryMask(appState.colorIdPaddedCanvas, selectedPart.idHex, 32);
      if (maskResult.whitePixels === 0) {
        showToast(`在 Color ID 圖中找不到與 ${selectedPart.idHex} 相符的遮罩區域。`, 'error');
        return;
      }
      maskCanvas = maskResult.canvas;
    }

    if (appState.extensionReady) {
      const safeProj = sanitizeFilename(appState.settings.projectCode || 'ID_CMF');
      const images = [
        { filename: `${safeProj}_01_Clay.png`, dataUrl: appState.clayPaddedDataUrl },
        { filename: `${safeProj}_02_ColorID.png`, dataUrl: appState.colorIdPaddedDataUrl }
      ];
      if (localEdit && appState.currentRenderDataUrl) {
        images.push({ filename: `${safeProj}_03_PrevRender.png`, dataUrl: appState.currentRenderDataUrl });
      }
      if (localEdit && maskCanvas) {
        images.push({ filename: `${safeProj}_04_Mask.png`, dataUrl: maskCanvas.toDataURL('image/png') });
      }

      const jobId = `job_${Date.now()}`;
      appState.extensionJob = { jobId, localEdit, targetAspectRatio, selectedPart };
      appState.isRendering = true;
      updateActionButtons();
      setRenderProgress(true, '已透過橋接器送出至 Gemini Pro…', '正在切換至您已登入的 gemini.google.com 分頁，完成後將自動傳回結果', 45);
      window.postMessage({
        source: 'ID_CMF_STUDIO_PAGE',
        type: 'BRIDGE_START_RENDER',
        jobId,
        prompt,
        images,
        aspectRatio: targetAspectRatio,
        resolution: appState.resolution
      }, '*');
      return;
    }

    openGeminiWebWorkflowModal({ localEdit, prompt, targetAspectRatio, maskCanvas, selectedPart });
    return;
  }

  if (appState.settings.connMode === 'direct' && !appState.settings.personalApiKey.trim()) {
    showErrorBanner(
      '尚未填寫個人 Gemini API Key',
      '請輸入個人 Gemini API Key，或直接切換至「網頁版 Gemini 生圖（免 Key・登入 Google 帳號即用）」。',
      { showQuickSwitch: true }
    );
    return;
  }

  appState.isRendering = true;
  updateActionButtons();

  try {
    setRenderProgress(true, localEdit ? '正在建立局部二值遮罩…' : '正在分析 CMF 與鎖定比例…', `鎖定輸出比例 ${targetAspectRatio} · 解析度 ${appState.resolution}`, 18);

    let maskCanvas = null;
    if (localEdit) {
      const maskResult = generateBinaryMask(appState.colorIdPaddedCanvas, selectedPart.idHex, 32);
      if (maskResult.whitePixels === 0) {
        throw new Error(`在 Color ID 圖中找不到與 ${selectedPart.idHex} 相符的遮罩區域，請重新吸色後再試。`);
      }
      maskCanvas = maskResult.canvas;
    }

    setRenderProgress(true, '正在壓縮傳輸封包（防 Vercel 413）…', '本機保留 4K 原圖 · 送檢封包自動限制 < 3.5 MB', 38);

    const packed = await compressPayloadForApi({
      clayCanvas: appState.clayPaddedCanvas,
      colorIdCanvas: appState.colorIdPaddedCanvas,
      prevRenderDataUrl: localEdit ? appState.currentRenderDataUrl : null,
      maskCanvas
    });

    $('payloadSizeLabel').textContent = `送出 ${formatBytes(packed.totalBytes)}${packed.compressed ? ' (已壓縮)' : ''}`;

    setRenderProgress(
      true,
      localEdit ? `正在局部更新「${selectedPart.name}」…` : `正在呼叫 ${model} 進行擬真渲染…`,
      `封包大小 ${formatBytes(packed.totalBytes)} · ${appState.backgroundMode === 'transparent' ? '透明去背 PNG' : '純白棚拍含接觸陰影'}`,
      68
    );

    let result;
    if (appState.settings.connMode === 'direct') {
      result = await callDirectGemini({
        model,
        apiKey: appState.settings.personalApiKey.trim(),
        prompt,
        aspectRatio: targetAspectRatio,
        resolution: appState.resolution,
        backgroundMode: appState.backgroundMode,
        ...packed
      });
    } else {
      const proxyEndpoint = String(appState.settings.proxyUrl || '').trim() || '/api/generate';
      const resp = await fetch(proxyEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Access-Code': appState.settings.accessCode || ''
        },
        body: JSON.stringify({
          accessCode: appState.settings.accessCode || '',
          model,
          prompt,
          aspectRatio: targetAspectRatio,
          resolution: appState.resolution,
          backgroundMode: appState.backgroundMode,
          clayImage: packed.clayImage,
          colorIdImage: packed.colorIdImage,
          prevRenderImage: packed.prevRenderImage,
          maskImage: packed.maskImage
        })
      });

      if (resp.status === 413) {
        const err = new Error('請求檔案超過 Vercel 4.5MB 請求上限（HTTP 413），請縮小原圖後重試。');
        err.status = 413;
        throw err;
      }

      const json = await resp.json().catch(() => null);
      if (!resp.ok) {
        const err = new Error(json?.error || `伺服器回應錯誤 (HTTP ${resp.status})`);
        err.status = resp.status;
        throw err;
      }
      result = {
        dataUrl: json.dataUrl || `data:${json.mimeType || 'image/png'};base64,${json.imageBase64}`,
        mimeType: json.mimeType || 'image/png'
      };
    }

    setRenderProgress(true, '渲染完成，正在更新對比視窗…', '寫入歷史紀錄與 CMF 快照', 96);

    applyRenderedResult({
      dataUrl: result.dataUrl,
      mimeType: result.mimeType,
      model,
      targetAspectRatio,
      localEdit,
      selectedPart
    });
    showToast(localEdit ? `局部更新「${selectedPart.name}」完成！` : 'AI 擬真渲染完成！', 'success');
  } catch (err) {
    const status = err?.status || 0;
    if (status === 429) {
      const rawMsg = String(err.message || '');
      const isFreeTierZero = /free_tier|limit:\s*0/i.test(rawMsg);
      if (isFreeTierZero) {
        showErrorBanner(
          '429 API 配額為 0（免費方案不支援此生圖模型）',
          `您的 Gemini API Key 目前位於免費層 (Free Tier)，Google 官方限制「${model}」在免費 API 的呼叫上限為 0。建議直接改用下方免費的「網頁版 Gemini 生圖」，或前往 Google AI Studio 綁定帳單後再試（約 $0.034/1K、$0.050/2K、$0.113/4K）。`,
          { showQuickSwitch: true, showBillingLink: true, rawDetails: rawMsg }
        );
      } else {
        showErrorBanner(
          '429 API 呼叫頻率或配額超限',
          '目前已達 Google Gemini API 速率或當日配額上限，請稍候重試、檢查 AI Studio 用量，或暫時切換至「網頁版 Gemini 生圖」。',
          { showQuickSwitch: true, showBillingLink: true, rawDetails: rawMsg }
        );
      }
    } else if (status === 405 || status === 404) {
      showErrorBanner(
        `此網址不支援後端代理 POST（HTTP ${status}）`,
        'GitHub Pages 屬於純靜態空間，無法執行 /api/generate。請直接點下方按鈕改用「網頁版 Gemini 生圖（免 API Key・登入 Google 帳號）」或填入個人 Gemini API Key！',
        { showQuickSwitch: true }
      );
    } else if (status === 401) {
      showErrorBanner('401 通行碼驗證失敗', err.message || '請點擊右上角「API 與品牌設定」確認團隊通行碼 (Access Code)。');
    } else if (status === 413) {
      showErrorBanner('413 檔案超過上限', err.message || '雙圖封包超過 Vercel 4.5MB 限制，建議輸出 JPEG/較小尺寸後再試。');
    } else {
      showErrorBanner(
        status ? `API 異常 (HTTP ${status})` : '渲染請求異常',
        err.message || '請確認網路連線、模型 ID 或改用「網頁版 Gemini 生圖」。',
        { showQuickSwitch: true, rawDetails: status ? String(err.message || '') : '' }
      );
    }
  } finally {
    setRenderProgress(false);
    appState.isRendering = false;
    updateActionButtons();
  }
}

// ==================== HISTORY & BATCH ZIP ====================
function renderHistoryStrip() {
  const strip = $('historyStrip');
  $('historyCount').textContent = String(appState.history.length);

  if (appState.history.length === 0) {
    strip.innerHTML = `<div class="text-[11px] text-slate-500 px-3">尚未產生渲染紀錄。完成首次 AI 渲染後，縮圖與完整 CMF 快照將自動顯示於此。</div>`;
    updateActionButtons();
    return;
  }

  strip.innerHTML = '';
  appState.history.forEach((item, idx) => {
    const card = document.createElement('div');
    card.className = `history-card shrink-0 w-[132px] h-[88px] rounded-lg border relative overflow-hidden cursor-pointer bg-[#171c24] transition ${
      item.id === appState.activeHistoryId ? 'active border-cyan-400' : 'border-[#2c3646] hover:border-slate-500'
    }`;

    const img = document.createElement('img');
    img.src = item.imageDataUrl;
    img.className = `w-full h-full object-cover ${item.backgroundMode === 'transparent' ? 'checkerboard-bg' : ''}`;
    img.alt = `Render ${idx + 1}`;
    card.appendChild(img);

    // Checkbox for batch ZIP
    const chk = document.createElement('input');
    chk.type = 'checkbox';
    chk.checked = Boolean(item.selected);
    chk.className = 'absolute top-1.5 left-1.5 w-3.5 h-3.5 accent-cyan-400 cursor-pointer z-10';
    chk.addEventListener('click', (e) => {
      e.stopPropagation();
      item.selected = chk.checked;
      updateActionButtons();
    });
    card.appendChild(chk);

    // Resolution / local-edit badge
    const badge = document.createElement('span');
    badge.className = `absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded text-[8.5px] font-bold ${
      item.isLocalEdit ? 'bg-amber-500/85 text-slate-950' : 'bg-black/75 text-cyan-200'
    }`;
    badge.textContent = item.isLocalEdit ? `局部·${item.resolution}` : item.resolution;
    card.appendChild(badge);

    // Time & index bottom bar
    const timeStr = new Date(item.createdAt).toLocaleTimeString('zh-TW', { hour12: false, hour: '2-digit', minute: '2-digit' });
    const foot = document.createElement('div');
    foot.className = 'absolute bottom-0 inset-x-0 px-1.5 py-0.5 bg-gradient-to-t from-black/90 to-transparent text-[8.5px] text-slate-200 flex justify-between font-mono';
    foot.innerHTML = `<span>#${appState.history.length - idx}</span><span>${timeStr}</span>`;
    card.appendChild(foot);

    card.addEventListener('click', () => restoreHistoryItem(item));
    strip.appendChild(card);
  });

  updateActionButtons();
}

function restoreHistoryItem(item) {
  appState.activeHistoryId = item.id;
  appState.currentRenderDataUrl = item.imageDataUrl;
  appState.lockedAspectRatio = item.aspectRatio || appState.lockedAspectRatio;
  appState.backgroundMode = item.backgroundMode || 'studio';
  appState.resolution = item.resolution || '2K';
  appState.parts = JSON.parse(JSON.stringify(item.partsSnapshot || []));
  appState.selectedPartId = appState.parts[0]?.id || null;

  syncResolutionButtons();
  syncBackgroundButtons();
  renderPartsList();
  syncRightPanelFromSelectedPart();
  renderHistoryStrip();
  setActiveView('compare');
  showToast('已還原該筆渲染影像與完整 CMF / 光學參數快照。', 'info');
}

async function handleDownloadCurrent() {
  if (!appState.currentRenderDataUrl) return;
  try {
    const projectCode = appState.settings.projectCode || 'ID_PROJECT';
    const safeProject = sanitizeFilename(projectCode);
    const d = new Date();
    const dateCompact = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    const filename = `${safeProject}_${dateCompact}_${appState.resolution}_CMF.png`;

    const composed = await composeWithCmfFooter(appState.currentRenderDataUrl, {
      parts: appState.parts,
      logoDataUrl: appState.settings.logoDataUrl,
      watermark: appState.settings.watermark,
      projectCode,
      resolution: appState.resolution,
      aspectRatio: getEffectiveAspectRatio(),
      date: d,
      attachFooter: appState.attachFooter
    });

    triggerDownload(composed.blob, filename);
    showToast(`已下載 ${filename}`, 'success');
  } catch (err) {
    showToast(`下載合成失敗：${err.message}`, 'error');
  }
}

async function handleBatchZip() {
  const selected = appState.history.filter((h) => h.selected);
  if (selected.length === 0) return;

  const btn = $('btnExportZip');
  btn.disabled = true;
  try {
    const result = await exportHistoryBatchZip(
      selected,
      {
        logoDataUrl: appState.settings.logoDataUrl,
        watermark: appState.settings.watermark,
        projectCode: appState.settings.projectCode || 'ID_PROJECT',
        resolution: appState.resolution,
        attachFooter: appState.attachFooter
      },
      (done, total) => {
        btn.textContent = `打包中 ${done}/${total}…`;
      }
    );
    showToast(`ZIP 打包完成：${result.zipName}（${result.count} 張）`, 'success');
  } catch (err) {
    showToast(`ZIP 打包失敗：${err.message}`, 'error');
  } finally {
    updateActionButtons();
  }
}

// ==================== OUTPUT TOGGLE HELPERS ====================
function syncResolutionButtons() {
  document.querySelectorAll('.res-btn').forEach((btn) => {
    const active = btn.dataset.res === appState.resolution;
    btn.className = active
      ? 'res-btn px-2.5 py-1 rounded text-[11px] font-semibold bg-cyan-500/20 text-cyan-200 border border-cyan-400/50 transition'
      : 'res-btn px-2.5 py-1 rounded text-[11px] font-semibold bg-[#181e27] text-slate-400 border border-[#2c3543] hover:text-white transition';
  });
}

function syncBackgroundButtons() {
  document.querySelectorAll('.bg-btn').forEach((btn) => {
    const active = btn.dataset.bg === appState.backgroundMode;
    btn.className = active
      ? 'bg-btn px-2 py-1.5 rounded-md text-[10px] font-semibold leading-tight text-center bg-cyan-500/20 text-cyan-200 border border-cyan-400/45 transition'
      : 'bg-btn px-2 py-1.5 rounded-md text-[10px] font-semibold leading-tight text-center bg-[#181e27] text-slate-400 border border-[#2c3543] hover:text-slate-200 transition';
  });
}

// ==================== MODALS: SETTINGS & CREO ====================
let draftLogoDataUrl = '';

function syncConnModeFields(mode) {
  $('geminiWebInfoWrap').classList.toggle('hidden', mode !== 'gemini_web');
  $('proxyAccessWrap').classList.toggle('hidden', mode !== 'proxy');
  $('directKeyWrap').classList.toggle('hidden', mode !== 'direct');
}

function openSettingsModal() {
  const s = appState.settings;
  $('setModelSelect').value = s.model;
  $('customModelWrap').classList.toggle('hidden', s.model !== '__custom__');
  $('setCustomModel').value = s.customModel || '';

  const radio = document.querySelector(`input[name="connMode"][value="${s.connMode}"]`);
  if (radio) radio.checked = true;
  syncConnModeFields(s.connMode);

  $('setAccessCode').value = s.accessCode || '';
  $('setProxyUrl').value = s.proxyUrl || '';
  $('setPersonalApiKey').value = s.personalApiKey || '';
  $('setProjectCode').value = s.projectCode || '';
  $('setWatermark').value = s.watermark || DEFAULT_SETTINGS.watermark;

  draftLogoDataUrl = s.logoDataUrl || '';
  syncLogoPreview();
  $('settingsModal').classList.remove('hidden');
}

function syncLogoPreview() {
  if (draftLogoDataUrl) {
    $('setLogoPreview').src = draftLogoDataUrl;
    $('setLogoPreview').classList.remove('hidden');
    $('setLogoEmpty').classList.add('hidden');
  } else {
    $('setLogoPreview').classList.add('hidden');
    $('setLogoEmpty').classList.remove('hidden');
  }
}

function openCreoModal() {
  $('codeConfigPro').textContent = CREO_CONFIG_PRO_TEMPLATE;
  $('codeDmt').textContent = CREO_DMT_SPEC_TEMPLATE;
  $('creoModal').classList.remove('hidden');
}

function downloadTextFile(content, filename) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  triggerDownload(blob, filename);
}

// ==================== EVENT WIRING ====================
function bindDropzone(el, onFile) {
  el.addEventListener('dragover', (e) => {
    e.preventDefault();
    el.classList.add('dropzone-active');
  });
  el.addEventListener('dragleave', () => el.classList.remove('dropzone-active'));
  el.addEventListener('drop', (e) => {
    e.preventDefault();
    el.classList.remove('dropzone-active');
    const file = e.dataTransfer?.files?.[0];
    if (file) onFile(file);
  });
}

function initEvents() {
  // Top bar
  $('btnLoadDemo').addEventListener('click', handleLoadDemo);
  $('btnEmptyDemo').addEventListener('click', handleLoadDemo);
  $('btnCreoGuide').addEventListener('click', openCreoModal);
  $('btnOpenSettings').addEventListener('click', openSettingsModal);
  $('topModelBadge').addEventListener('click', openSettingsModal);
  $('connModePill').addEventListener('click', openSettingsModal);

  // Dedicated PANTONE Color Picker Window (inline + expanded modal)
  $('btnOpenPantoneModal').addEventListener('click', openPantonePickerModal);
  $('pqSearchInput').addEventListener('input', (e) => {
    appState.pqSearch = e.target.value;
    syncPantoneQuickWindow();
  });
  $('btnPqApplyCustom').addEventListener('click', () => {
    const raw = $('pqSearchInput').value.trim();
    if (!raw) {
      showToast('請先輸入 PANTONE 色碼（例如：2995 C、Cool Gray 6 C）', 'warn');
      return;
    }
    const hit = lookupPantoneHex(raw);
    assignPantoneColorOnly(getSelectedPart(), {
      pantone: hit.canonicalName || raw,
      colorName: hit.canonicalName || raw,
      colorHex: hit.hex,
      isMetallic: hit.isMetallic
    });
  });
  $('pmSearchInput').addEventListener('input', (e) => {
    appState.pmSearch = e.target.value;
    renderPantonePickerModal();
  });
  $('pmMetallicToggle').addEventListener('change', (e) => {
    const part = getSelectedPart();
    if (!part) return;
    part.isMetallic = e.target.checked;
    renderPartsList();
    syncRightPanelFromSelectedPart();
    renderPantonePickerModal();
  });
  $('btnPmApplyCustom').addEventListener('click', () => {
    const raw = $('pmSearchInput').value.trim();
    const pickedHex = $('pmCustomHex').value.toUpperCase();
    const hit = raw ? lookupPantoneHex(raw) : { matched: false, hex: pickedHex, canonicalName: '' };
    assignPantoneColorOnly(getSelectedPart(), {
      pantone: hit.canonicalName || raw || `Custom ${pickedHex}`,
      colorName: hit.canonicalName || raw || pickedHex,
      colorHex: hit.matched ? hit.hex : pickedHex,
      isMetallic: $('pmMetallicToggle').checked
    });
  });

  // Error banner quick-recovery buttons
  $('btnErrSwitchGeminiWeb').addEventListener('click', () => {
    saveSettings({ connMode: 'gemini_web' });
    syncHeaderBadges();
    hideErrorBanner();
    showToast('已切換為「網頁版 Gemini 生圖模式」，免 API Key 直接開始！', 'success');
    runRender({ localEdit: false });
  });
  $('btnErrOpenSettings').addEventListener('click', () => {
    hideErrorBanner();
    openSettingsModal();
    const directRadio = document.querySelector('input[name="connMode"][value="direct"]');
    if (directRadio) {
      directRadio.checked = true;
      syncConnModeFields('direct');
      $('setPersonalApiKey').focus();
    }
  });

  // Gemini Web workflow modal controls
  $('btnGwDownloadAllRefs').addEventListener('click', handleDownloadAllGwRefs);
  $('btnGwCopyPrompt').addEventListener('click', async () => {
    await navigator.clipboard.writeText($('gwPromptText').value);
    showToast('已複製 CMF 提示詞！', 'success');
  });
  $('btnGwOpenGemini').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('gwPromptText').value);
      showToast('已複製提示詞並開啟 Gemini 網頁版，請登入後按 Ctrl+V 貼上！', 'success');
    } catch {
      showToast('已開啟 Gemini 網頁版（請手動複製上方提示詞）', 'info');
    }
    window.open('https://gemini.google.com/app', '_blank', 'noopener');
  });
  $('btnGwSwitchDirect').addEventListener('click', () => {
    $('geminiWebModal').classList.add('hidden');
    openSettingsModal();
    const directRadio = document.querySelector('input[name="connMode"][value="direct"]');
    if (directRadio) {
      directRadio.checked = true;
      syncConnModeFields('direct');
      $('setPersonalApiKey').focus();
    }
  });

  $('gwResultDropzone').addEventListener('click', () => $('gwResultFileInput').click());
  $('gwResultFileInput').addEventListener('change', (e) => {
    const f = e.target.files?.[0];
    if (f) handleImportRenderedFile(f);
    e.target.value = '';
  });
  bindDropzone($('gwResultDropzone'), handleImportRenderedFile);

  // Global Ctrl+V image paste to import Gemini Web output directly into Before/After!
  window.addEventListener('paste', (e) => {
    const activeTag = document.activeElement?.tagName?.toLowerCase();
    if (activeTag === 'input' || activeTag === 'textarea') return;
    const items = Array.from(e.clipboardData?.items || []);
    const imgItem = items.find((item) => item.type && item.type.startsWith('image/'));
    if (!imgItem) return;
    const file = imgItem.getAsFile();
    if (!file) return;
    if (!appState.clayPaddedCanvas) {
      showToast('請先載入 Demo 或上傳 Clay / Color ID 雙圖，再貼上渲染結果。', 'warn');
      return;
    }
    e.preventDefault();
    handleImportRenderedFile(file);
  });

  // Dual upload dropzones
  $('clayDropzone').addEventListener('click', () => $('clayFileInput').click());
  $('colorIdDropzone').addEventListener('click', () => $('colorIdFileInput').click());
  $('clayFileInput').addEventListener('change', (e) => {
    handleUploadFile('clay', e.target.files?.[0]);
    e.target.value = '';
  });
  $('colorIdFileInput').addEventListener('change', (e) => {
    handleUploadFile('colorId', e.target.files?.[0]);
    e.target.value = '';
  });
  bindDropzone($('clayDropzone'), (file) => handleUploadFile('clay', file));
  bindDropzone($('colorIdDropzone'), (file) => handleUploadFile('colorId', file));

  // Auto-detect & Eyedropper
  $('btnAutoDetect').addEventListener('click', () => {
    runAutoDetectParts();
    showToast(`重新偵測完成，共 ${appState.parts.length} 個分件。`, 'success');
  });
  $('btnEyedropper').addEventListener('click', () => setEyedropperActive(!appState.eyedropperActive));

  // Viewport tabs & compare alignment mode
  document.querySelectorAll('.view-tab').forEach((btn) => {
    btn.addEventListener('click', () => setActiveView(btn.dataset.view));
  });
  $('btnCompareSliderMode').addEventListener('click', () => applyCompareMode('slider'));
  $('btnCompareOverlayMode').addEventListener('click', () => applyCompareMode('overlay'));

  // Error close
  $('btnCloseError').addEventListener('click', hideErrorBanner);

  // Finish buttons (PCR / Spray Paint)
  document.querySelectorAll('.finish-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const part = getSelectedPart();
      if (!part) return;
      part.finish = btn.dataset.finish;
      if (part.finish === 'glossy') {
        part.roughness = Math.min(part.roughness, 0.18);
        part.specular = Math.max(part.specular, 0.85);
      } else {
        part.roughness = Math.max(part.roughness, 0.50);
        part.specular = Math.min(part.specular, 0.42);
      }
      syncRightPanelFromSelectedPart();
    });
  });

  // Spray paint PANTONE reverse lookup
  $('btnLookupSprayPantone').addEventListener('click', () => {
    const part = getSelectedPart();
    if (!part) return;
    const raw = $('sprayPantoneInput').value.trim();
    if (!raw) return;
    const hit = lookupPantoneHex(raw);
    part.pantone = hit.canonicalName || raw;
    part.colorName = hit.canonicalName || raw;
    part.colorHex = hit.hex;
    if (hit.isMetallic !== undefined) part.isMetallic = hit.isMetallic;
    renderPartsList();
    syncRightPanelFromSelectedPart();
    showToast(hit.matched ? `已匹配 ${hit.canonicalName} → ${hit.hex}` : `未收錄色碼，已保留「${raw}」文字並顯示 #808080`, hit.matched ? 'success' : 'warn');
  });

  // Optical sliders
  const bindSlider = (id, key, labelId) => {
    $(id).addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      $(labelId).textContent = val.toFixed(2);
      const part = getSelectedPart();
      if (part) part[key] = val;
    });
  };
  bindSlider('sliderRoughness', 'roughness', 'valRoughness');
  bindSlider('sliderSpecular', 'specular', 'valSpecular');
  bindSlider('sliderAnisotropy', 'anisotropy', 'valAnisotropy');

  // Palette import & search
  $('paletteDropzone').addEventListener('click', () => $('paletteFileInput').click());
  $('paletteFileInput').addEventListener('change', (e) => {
    const f = e.target.files?.[0];
    if (f) handlePaletteImportFile(f);
    e.target.value = '';
  });
  bindDropzone($('paletteDropzone'), handlePaletteImportFile);

  $('btnDownloadTemplate').addEventListener('click', () => {
    try {
      exportExcelTemplate();
      showToast('已下載標準 Excel 色票範本 (.xlsx)', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  $('pantoneSearchInput').addEventListener('input', (e) => {
    appState.pantoneSearch = e.target.value;
    renderPaletteSwatches();
  });

  // Output controls
  document.querySelectorAll('.res-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      appState.resolution = btn.dataset.res;
      syncResolutionButtons();
    });
  });
  document.querySelectorAll('.bg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      appState.backgroundMode = btn.dataset.bg;
      syncBackgroundButtons();
      renderViewport();
    });
  });
  $('chkAttachFooter').addEventListener('change', (e) => {
    appState.attachFooter = e.target.checked;
  });

  $('btnRenderFull').addEventListener('click', () => runRender({ localEdit: false }));
  $('btnRenderLocal').addEventListener('click', () => runRender({ localEdit: true }));
  $('btnDownloadCurrent').addEventListener('click', handleDownloadCurrent);

  // History actions
  $('btnSelectAllHistory').addEventListener('click', () => {
    appState.history.forEach((h) => { h.selected = true; });
    renderHistoryStrip();
  });
  $('btnClearHistorySelection').addEventListener('click', () => {
    appState.history.forEach((h) => { h.selected = false; });
    renderHistoryStrip();
  });
  $('btnExportZip').addEventListener('click', handleBatchZip);

  // Modal close buttons
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => $(btn.dataset.closeModal).classList.add('hidden'));
  });
  ['creoModal', 'settingsModal', 'geminiWebModal', 'pantonePickerModal'].forEach((id) => {
    $(id).addEventListener('click', (e) => {
      if (e.target.id === id) $(id).classList.add('hidden');
    });
  });

  // Creo modal tabs & copy/download
  document.querySelectorAll('.creo-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.creoTab;
      document.querySelectorAll('.creo-tab').forEach((b) => {
        const active = b.dataset.creoTab === target;
        b.className = active
          ? 'creo-tab px-3 py-1.5 rounded-md text-xs font-semibold bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
          : 'creo-tab px-3 py-1.5 rounded-md text-xs font-semibold bg-[#1b222c] text-slate-400 border border-[#2c3747] hover:text-white';
      });
      $('creoTabConfigPro').classList.toggle('hidden', target !== 'configPro');
      $('creoTabColorIdDmt').classList.toggle('hidden', target !== 'colorIdDmt');
    });
  });

  $('btnCopyConfigPro').addEventListener('click', async () => {
    await navigator.clipboard.writeText(CREO_CONFIG_PRO_TEMPLATE);
    showToast('已複製 config.pro 內容', 'success');
  });
  $('btnDlConfigPro').addEventListener('click', () => downloadTextFile(CREO_CONFIG_PRO_TEMPLATE, 'config.pro'));
  $('btnCopyDmt').addEventListener('click', async () => {
    await navigator.clipboard.writeText(CREO_DMT_SPEC_TEMPLATE);
    showToast('已複製 AI_ColorID.dmt 規範', 'success');
  });
  $('btnDlDmt').addEventListener('click', () => downloadTextFile(CREO_DMT_SPEC_TEMPLATE, 'AI_ColorID.dmt'));

  // Settings modal controls
  $('setModelSelect').addEventListener('change', (e) => {
    $('customModelWrap').classList.toggle('hidden', e.target.value !== '__custom__');
  });
  document.querySelectorAll('input[name="connMode"]').forEach((r) => {
    r.addEventListener('change', (e) => {
      syncConnModeFields(e.target.value);
    });
  });
  $('btnUploadLogo').addEventListener('click', () => $('setLogoInput').click());
  $('setLogoInput').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      draftLogoDataUrl = await readFileAsDataUrl(file);
      syncLogoPreview();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
  $('btnClearLogo').addEventListener('click', () => {
    draftLogoDataUrl = '';
    $('setLogoInput').value = '';
    syncLogoPreview();
  });

  $('btnSaveSettings').addEventListener('click', () => {
    const connMode = document.querySelector('input[name="connMode"]:checked')?.value || (isStaticHost() ? 'gemini_web' : 'proxy');
    saveSettings({
      model: $('setModelSelect').value,
      customModel: $('setCustomModel').value.trim(),
      connMode,
      accessCode: $('setAccessCode').value.trim(),
      proxyUrl: $('setProxyUrl').value.trim(),
      personalApiKey: $('setPersonalApiKey').value.trim(),
      logoDataUrl: draftLogoDataUrl,
      projectCode: $('setProjectCode').value.trim() || DEFAULT_SETTINGS.projectCode,
      watermark: $('setWatermark').value.trim() || DEFAULT_SETTINGS.watermark
    });
    syncHeaderBadges();
    $('settingsModal').classList.add('hidden');
    showToast('已儲存 API 與品牌設定（本機記憶）', 'success');
  });

  // Escape exits eyedropper / closes modals
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (appState.eyedropperActive) setEyedropperActive(false);
      $('creoModal').classList.add('hidden');
      $('settingsModal').classList.add('hidden');
      $('geminiWebModal').classList.add('hidden');
      $('pantonePickerModal').classList.add('hidden');
    }
  });
}

// ==================== CHROME EXTENSION BRIDGE LISTENER ====================
function syncBridgeStatusBadge() {
  const badge = $('gwBridgeStatusBadge');
  if (!badge) return;
  if (appState.extensionReady) {
    badge.textContent = '已連線 ✓';
    badge.className = 'px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-200 text-[9.5px] border border-emerald-400/45 font-bold';
  } else {
    badge.textContent = '未安裝橋接器';
    badge.className = 'px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 text-[9.5px] border border-slate-600';
  }
}

function initExtensionBridge() {
  window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data || event.data.source !== 'ID_CMF_EXTENSION') return;
    const msg = event.data;

    if (msg.type === 'BRIDGE_READY') {
      if (!appState.extensionReady) {
        appState.extensionReady = true;
        syncHeaderBadges();
        syncBridgeStatusBadge();
        showToast('⚡ 已偵測到 Gemini Pro 橋接擴充功能，免 API Key 自動生圖已就緒！', 'success');
      }
      return;
    }

    if (msg.type === 'BRIDGE_STATUS') {
      setRenderProgress(true, 'Gemini Pro 網頁版橋接執行中…', msg.message || '處理中', msg.stage === 'generating' ? 78 : 52);
      return;
    }

    if (msg.type === 'BRIDGE_RESULT' && msg.dataUrl) {
      const job = appState.extensionJob || {
        localEdit: false,
        targetAspectRatio: getEffectiveAspectRatio(),
        selectedPart: getSelectedPart()
      };
      appState.extensionJob = null;
      appState.isRendering = false;
      setRenderProgress(false);
      applyRenderedResult({
        dataUrl: msg.dataUrl,
        mimeType: msg.mimeType || 'image/png',
        model: `${getEffectiveModel()} (Gemini Pro Web)`,
        targetAspectRatio: job.targetAspectRatio,
        localEdit: job.localEdit,
        selectedPart: job.selectedPart
      });
      $('geminiWebModal').classList.add('hidden');
      showToast('✅ 已從 Gemini Pro 分頁自動帶回渲染結果！可切換 50% 疊圖驗收零變形。', 'success');
      return;
    }

    if (msg.type === 'BRIDGE_ERROR') {
      appState.extensionJob = null;
      appState.isRendering = false;
      setRenderProgress(false);
      updateActionButtons();
      showErrorBanner('Gemini Pro 橋接器提醒', msg.error || '請確認已開啟並登入 https://gemini.google.com/app。', { showQuickSwitch: true });
    }
  });

  // Ping in case extension script injected before app.js ran
  window.postMessage({ source: 'ID_CMF_STUDIO_PAGE', type: 'BRIDGE_PING' }, '*');
}

// ==================== BOOTSTRAP ====================
function init() {
  syncHeaderBadges();
  syncBridgeStatusBadge();
  renderMaterialGrid();
  renderTeamPresets();
  syncPantoneQuickWindow();
  renderPaletteTabs();
  renderPaletteSwatches();
  renderPartsList();
  renderHistoryStrip();
  syncResolutionButtons();
  syncBackgroundButtons();
  initCompareSliderDrag();
  initViewportCanvasInteraction();
  initEvents();
  initExtensionBridge();
  updateActionButtons();
}

init();
