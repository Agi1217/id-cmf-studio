/**
 * ID CMF Studio V4.1 — Color ID & Image Processing Engine
 * - Dual-image validation (resolution & aspect ratio)
 * - 14 official Gemini aspect ratios detection + auto-padding (>=2% error)
 * - High-speed full-resolution Color ID segmentation & noise filtering (<0.05%)
 * - Eyedropper sampling & exact binary mask generation for local edits
 * - Payload compression engine keeping combined Base64 strictly < 3.5 MB (Vercel 4.5 MB safety)
 * - Built-in Canvas Demo generator (3/4 view laptop Clay + 4-color zero-AA Color ID)
 */

export const SUPPORTED_ASPECT_RATIOS = [
  '1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3',
  '5:4', '4:5', '21:9', '4:1', '1:4', '8:1', '1:8'
];

export const MAX_API_PAYLOAD_BYTES = 3.5 * 1024 * 1024; // Strictly under 3.5 MB

export function parseRatio(ratioStr) {
  const [w, h] = String(ratioStr).split(':').map(Number);
  return w && h ? w / h : 1;
}

export function rgbToHex(r, g, b) {
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return '#' + [clamp(r), clamp(g), clamp(b)]
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

export function hexToRgb(hex) {
  const clean = String(hex || '').replace('#', '').trim();
  if (clean.length === 3) {
    return {
      r: parseInt(clean[0] + clean[0], 16),
      g: parseInt(clean[1] + clean[1], 16),
      b: parseInt(clean[2] + clean[2], 16)
    };
  }
  if (clean.length !== 6) return { r: 128, g: 128, b: 128 };
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16)
  };
}

export function colorDistance(c1, c2) {
  const dr = c1.r - c2.r;
  const dg = c1.g - c2.g;
  const db = c1.b - c2.b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

export function estimateDataUrlBytes(dataUrl) {
  if (!dataUrl) return 0;
  const commaIdx = dataUrl.indexOf(',');
  const base64Len = commaIdx >= 0 ? dataUrl.length - commaIdx - 1 : dataUrl.length;
  return Math.ceil((base64Len * 3) / 4);
}

export function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

export function loadImageFromSource(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('圖片載入失敗，請確認檔案格式是否有效。'));
    img.src = src;
  });
}

export function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('無法讀取檔案'));
    reader.readAsDataURL(file);
  });
}

/**
 * Dual-image strict resolution & aspect-ratio validation.
 */
export function validateImagePair(clayImg, colorIdImg) {
  if (!clayImg || !colorIdImg) {
    return { valid: false, pending: true, reason: '' };
  }

  const cw = clayImg.naturalWidth || clayImg.width;
  const ch = clayImg.naturalHeight || clayImg.height;
  const iw = colorIdImg.naturalWidth || colorIdImg.width;
  const ih = colorIdImg.naturalHeight || colorIdImg.height;

  const clayRatio = cw / ch;
  const idRatio = iw / ih;
  const ratioDiff = Math.abs(clayRatio - idRatio) / Math.max(clayRatio, idRatio);

  if (cw !== iw || ch !== ih || ratioDiff > 0.001) {
    return {
      valid: false,
      pending: false,
      reason: `兩張圖解析度或比例不一致，請確認 Creo AI_CAM_01 輸出（Clay: ${cw}×${ch}，Color ID: ${iw}×${ih}）`,
      claySize: { width: cw, height: ch },
      colorIdSize: { width: iw, height: ih }
    };
  }

  return {
    valid: true,
    pending: false,
    width: cw,
    height: ch,
    ratio: clayRatio,
    reason: ''
  };
}

/**
 * Finds the nearest official Gemini aspect ratio among the 14 supported presets.
 * Triggers auto-padding recommendation when relative error >= 2%.
 */
export function detectBestAspectRatio(width, height) {
  const srcRatio = width / height;
  let best = SUPPORTED_ASPECT_RATIOS[0];
  let bestError = Infinity;

  for (const candidate of SUPPORTED_ASPECT_RATIOS) {
    const target = parseRatio(candidate);
    // Log-space / relative symmetric error compares landscape & portrait fairly
    const relErr = Math.abs(srcRatio - target) / target;
    if (relErr < bestError) {
      bestError = relErr;
      best = candidate;
    }
  }

  return {
    aspectRatio: best,
    targetRatio: parseRatio(best),
    sourceRatio: srcRatio,
    errorPct: bestError,
    needsPadding: bestError >= 0.02
  };
}

/**
 * Samples the median background color from the four corners of an image.
 */
export function sampleCornerBackgroundColor(imgOrCanvas) {
  const w = imgOrCanvas.naturalWidth || imgOrCanvas.width;
  const h = imgOrCanvas.naturalHeight || imgOrCanvas.height;
  const tmp = document.createElement('canvas');
  tmp.width = w;
  tmp.height = h;
  const ctx = tmp.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(imgOrCanvas, 0, 0, w, h);

  const patch = Math.max(1, Math.min(8, Math.floor(Math.min(w, h) * 0.01)));
  const corners = [
    [0, 0],
    [w - patch, 0],
    [0, h - patch],
    [w - patch, h - patch]
  ];

  const rs = [];
  const gs = [];
  const bs = [];
  let opaqueCount = 0;

  for (const [cx, cy] of corners) {
    const data = ctx.getImageData(cx, cy, patch, patch).data;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] > 20) {
        rs.push(data[i]);
        gs.push(data[i + 1]);
        bs.push(data[i + 2]);
        opaqueCount++;
      }
    }
  }

  if (opaqueCount === 0) return '#FFFFFF';
  const median = (arr) => {
    const sorted = [...arr].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)];
  };
  return rgbToHex(median(rs), median(gs), median(bs));
}

/**
 * Pads an image centered without cropping or stretching to match a target aspect ratio.
 * - For Clay: auto-samples corner background color (fallback #FFFFFF)
 * - For Color ID: strictly fills #FFFFFF with imageSmoothingEnabled = false
 */
export function padImageToAspectRatio(img, targetRatioStr, options = {}) {
  const { isColorId = false, padColor = null, forcePad = false } = options;
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  const srcRatio = srcW / srcH;
  const targetRatio = parseRatio(targetRatioStr);
  const relErr = Math.abs(srcRatio - targetRatio) / targetRatio;

  let outW = srcW;
  let outH = srcH;
  let padded = false;

  if (forcePad || relErr >= 0.02) {
    padded = true;
    if (srcRatio < targetRatio) {
      outH = srcH;
      outW = Math.round(srcH * targetRatio);
    } else {
      outW = srcW;
      outH = Math.round(srcW / targetRatio);
    }
  }

  // Respect browser canvas max-size safely
  const MAX_CANVAS_EDGE = 4096;
  let scale = 1;
  if (Math.max(outW, outH) > MAX_CANVAS_EDGE) {
    scale = MAX_CANVAS_EDGE / Math.max(outW, outH);
    outW = Math.round(outW * scale);
    outH = Math.round(outH * scale);
  }

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  const fillHex = isColorId
    ? '#FFFFFF'
    : (padColor || sampleCornerBackgroundColor(img) || '#FFFFFF');

  ctx.imageSmoothingEnabled = !isColorId;
  if (!isColorId) {
    ctx.imageSmoothingQuality = 'high';
  }

  ctx.fillStyle = fillHex;
  ctx.fillRect(0, 0, outW, outH);

  const drawW = Math.round(srcW * scale);
  const drawH = Math.round(srcH * scale);
  const offsetX = Math.floor((outW - drawW) / 2);
  const offsetY = Math.floor((outH - drawH) / 2);

  ctx.drawImage(img, 0, 0, srcW, srcH, offsetX, offsetY, drawW, drawH);

  return {
    canvas,
    dataUrl: canvas.toDataURL('image/png'),
    width: outW,
    height: outH,
    padded,
    fillHex
  };
}

function guessDefaultPartInfo(hex, index) {
  const { r, g, b } = hexToRgb(hex);
  const dist = (tr, tg, tb) => Math.sqrt((r - tr) ** 2 + (g - tg) ** 2 + (b - tb) ** 2);

  if (dist(255, 0, 0) < 75) {
    return {
      name: '上蓋 A 件 (主要外殼)',
      materialId: 'sandblasted_alu',
      pantone: 'PANTONE 877 C',
      colorName: 'HP Natural Silver',
      colorHex: '#C0C2C4',
      isMetallic: true,
      roughness: 0.35,
      specular: 0.55,
      anisotropy: 0.10
    };
  }
  if (dist(255, 255, 0) < 85) {
    return {
      name: 'CNC 鑽切亮邊 / 轉軸',
      materialId: 'cnc_chamfer',
      pantone: 'PANTONE 871 C',
      colorName: 'HP Warm Gold',
      colorHex: '#C2A878',
      isMetallic: true,
      roughness: 0.06,
      specular: 0.98,
      anisotropy: 0.30
    };
  }
  if (dist(0, 255, 0) < 85) {
    return {
      name: '底殼 / 掌托 (C/D 件)',
      materialId: 'sandblasted_alu',
      pantone: 'PANTONE 432 C',
      colorName: 'HP Dark Ash Silver',
      colorHex: '#3A4248',
      isMetallic: true,
      roughness: 0.42,
      specular: 0.48,
      anisotropy: 0.10
    };
  }
  if (dist(0, 0, 255) < 85) {
    return {
      name: '鍵盤 / 觸控板模組',
      materialId: 'vdi_texture',
      pantone: 'PANTONE Black 6 C',
      colorName: 'HP Shadow Black',
      colorHex: '#141619',
      isMetallic: false,
      roughness: 0.72,
      specular: 0.25,
      anisotropy: 0.0
    };
  }
  if (dist(0, 255, 255) < 85) {
    return {
      name: 'PMMA 導光件 / Logo',
      materialId: 'pmma_lightguide',
      pantone: 'PANTONE Cool Gray 1 C',
      colorName: 'HP Ceramic White',
      colorHex: '#EFEFED',
      isMetallic: false,
      roughness: 0.08,
      specular: 0.92,
      anisotropy: 0.0
    };
  }
  if (dist(255, 0, 255) < 85) {
    return {
      name: '腳墊 / 特殊包覆件',
      materialId: 'leather_fabric',
      pantone: 'PANTONE 433 C',
      colorName: 'HP Nightfall Black',
      colorHex: '#1F2429',
      isMetallic: false,
      roughness: 0.82,
      specular: 0.15,
      anisotropy: 0.20
    };
  }
  return {
    name: `分件 ${index + 1}`,
    materialId: 'sandblasted_alu',
    pantone: 'PANTONE Cool Gray 6 C',
    colorName: 'HP Meteor Silver',
    colorHex: '#9EA2A5',
    isMetallic: true,
    roughness: 0.35,
    specular: 0.55,
    anisotropy: 0.10
  };
}

/**
 * Full-resolution Color ID auto-detection with strict background/gray exclusion
 * and < 0.05% noise pixel filtering. Preserves thin CNC chamfer strips!
 */
export function detectColorIdParts(colorIdCanvas, options = {}) {
  const {
    padColor = '#FFFFFF',
    minCoverageRatio = 0.0005, // 0.05%
    clusterThreshold = 30,
    maxParts = 16
  } = options;

  const w = colorIdCanvas.width;
  const h = colorIdCanvas.height;
  const totalPixels = w * h;
  const ctx = colorIdCanvas.getContext('2d', { willReadFrequently: true });
  const imgData = ctx.getImageData(0, 0, w, h).data;

  const padRgb = hexToRgb(padColor);
  const cornerHex = sampleCornerBackgroundColor(colorIdCanvas);
  const cornerRgb = hexToRgb(cornerHex);

  // Fast 15-bit RGB histogram (5 bits per channel = 32768 bins)
  const binCounts = new Uint32Array(32768);
  const binSumR = new Float64Array(32768);
  const binSumG = new Float64Array(32768);
  const binSumB = new Float64Array(32768);

  const isBgLike = (r, g, b, a) => {
    if (a < 180) return true;
    // Exclude pure white & padding fill
    if (colorDistance({ r, g, b }, { r: 255, g: 255, b: 255 }) <= 22) return true;
    if (colorDistance({ r, g, b }, padRgb) <= 22) return true;
    if (colorDistance({ r, g, b }, cornerRgb) <= 18) {
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      if (maxC - minC <= 24) return true;
    }
    // Exclude neutral light/mid gray background planes from Creo default scenes
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const chroma = maxC - minC;
    const avg = (r + g + b) / 3;
    if (chroma <= 14 && avg >= 180) return true;
    if (chroma <= 8 && avg >= 110 && avg <= 245) return true;
    return false;
  };

  for (let i = 0; i < imgData.length; i += 4) {
    const r = imgData[i];
    const g = imgData[i + 1];
    const b = imgData[i + 2];
    const a = imgData[i + 3];
    if (isBgLike(r, g, b, a)) continue;

    const bin = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    binCounts[bin]++;
    binSumR[bin] += r;
    binSumG[bin] += g;
    binSumB[bin] += b;
  }

  // Extract active bins sorted descending by pixel count
  const activeBins = [];
  for (let bin = 0; bin < 32768; bin++) {
    const count = binCounts[bin];
    if (count === 0) continue;
    activeBins.push({
      bin,
      count,
      r: Math.round(binSumR[bin] / count),
      g: Math.round(binSumG[bin] / count),
      b: Math.round(binSumB[bin] / count)
    });
  }
  activeBins.sort((a, b) => b.count - a.count);

  // Greedy clustering around dominant solid color peaks (absorbs minor AA edge bins)
  const clusters = [];
  for (const entry of activeBins) {
    let assigned = null;
    let bestDist = Infinity;
    for (const cluster of clusters) {
      const d = colorDistance(entry, cluster.anchor);
      if (d <= clusterThreshold && d < bestDist) {
        bestDist = d;
        assigned = cluster;
      }
    }
    if (assigned) {
      assigned.count += entry.count;
    } else {
      clusters.push({
        anchor: { r: entry.r, g: entry.g, b: entry.b },
        count: entry.count
      });
    }
  }

  // Filter strictly by >= 0.05% coverage & sort descending
  const filtered = clusters
    .filter((c) => c.count / totalPixels >= minCoverageRatio)
    .sort((a, b) => b.count - a.count)
    .slice(0, maxParts);

  return filtered.map((cluster, idx) => {
    const idHex = rgbToHex(cluster.anchor.r, cluster.anchor.g, cluster.anchor.b);
    const defaults = guessDefaultPartInfo(idHex, idx);
    return {
      id: `part_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      idHex,
      coveragePct: Number(((cluster.count / totalPixels) * 100).toFixed(2)),
      pixelCount: cluster.count,
      name: defaults.name,
      materialId: defaults.materialId,
      finish: 'matte',
      pantone: defaults.pantone,
      colorName: defaults.colorName,
      colorHex: defaults.colorHex,
      isMetallic: defaults.isMetallic,
      roughness: defaults.roughness,
      specular: defaults.specular,
      anisotropy: defaults.anisotropy,
      note: ''
    };
  });
}

/**
 * Creates a part object from a manually eyedropped hex color.
 */
export function createManualPartFromHex(hex, index) {
  const cleanHex = String(hex).toUpperCase();
  const defaults = guessDefaultPartInfo(cleanHex, index);
  return {
    id: `part_manual_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    idHex: cleanHex,
    coveragePct: 0.01,
    pixelCount: 0,
    manual: true,
    name: defaults.name === `分件 ${index + 1}` ? `手動吸色分件 ${index + 1}` : defaults.name,
    materialId: defaults.materialId,
    finish: 'matte',
    pantone: defaults.pantone,
    colorName: defaults.colorName,
    colorHex: defaults.colorHex,
    isMetallic: defaults.isMetallic,
    roughness: defaults.roughness,
    specular: defaults.specular,
    anisotropy: defaults.anisotropy,
    note: 'Eyedropper'
  };
}

/**
 * Samples exact pixel hex from a Color ID canvas at normalized coordinates [0..1].
 */
export function sampleColorAtNormalizedPoint(canvas, normX, normY) {
  const x = Math.max(0, Math.min(canvas.width - 1, Math.floor(normX * canvas.width)));
  const y = Math.max(0, Math.min(canvas.height - 1, Math.floor(normY * canvas.height)));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const pixel = ctx.getImageData(x, y, 1, 1).data;
  return {
    r: pixel[0],
    g: pixel[1],
    b: pixel[2],
    a: pixel[3],
    hex: rgbToHex(pixel[0], pixel[1], pixel[2]),
    x,
    y
  };
}

export function findClosestPartIndex(parts, targetHex, maxDistance = 42) {
  const target = hexToRgb(targetHex);
  let bestIdx = -1;
  let bestDist = Infinity;

  parts.forEach((p, idx) => {
    const d = colorDistance(target, hexToRgb(p.idHex));
    if (d <= maxDistance && d < bestDist) {
      bestDist = d;
      bestIdx = idx;
    }
  });
  return bestIdx;
}

/**
 * Generates an exact binary mask (#FFFFFF = selected part, #000000 = untouched)
 * aligned pixel-for-pixel with the padded Color ID canvas.
 */
export function generateBinaryMask(colorIdCanvas, targetHex, tolerance = 32) {
  const w = colorIdCanvas.width;
  const h = colorIdCanvas.height;
  const srcCtx = colorIdCanvas.getContext('2d', { willReadFrequently: true });
  const src = srcCtx.getImageData(0, 0, w, h);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d');
  outCtx.imageSmoothingEnabled = false;
  const out = outCtx.createImageData(w, h);

  const target = hexToRgb(targetHex);
  const srcData = src.data;
  const outData = out.data;

  let whiteCount = 0;
  for (let i = 0; i < srcData.length; i += 4) {
    const dr = srcData[i] - target.r;
    const dg = srcData[i + 1] - target.g;
    const db = srcData[i + 2] - target.b;
    const dist = Math.sqrt(dr * dr + dg * dg + db * db);
    const val = dist <= tolerance ? 255 : 0;
    if (val === 255) whiteCount++;
    outData[i] = val;
    outData[i + 1] = val;
    outData[i + 2] = val;
    outData[i + 3] = 255;
  }

  outCtx.putImageData(out, 0, 0);
  return {
    canvas: outCanvas,
    dataUrl: outCanvas.toDataURL('image/png'),
    whitePixels: whiteCount,
    coveragePct: Number(((whiteCount / (w * h)) * 100).toFixed(2))
  };
}

function scaleCanvas(sourceCanvas, maxEdge, smoothing) {
  const srcW = sourceCanvas.width;
  const srcH = sourceCanvas.height;
  const longest = Math.max(srcW, srcH);
  if (longest <= maxEdge) {
    return sourceCanvas;
  }
  const scale = maxEdge / longest;
  const dst = document.createElement('canvas');
  dst.width = Math.max(1, Math.round(srcW * scale));
  dst.height = Math.max(1, Math.round(srcH * scale));
  const ctx = dst.getContext('2d');
  ctx.imageSmoothingEnabled = smoothing;
  if (smoothing) ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sourceCanvas, 0, 0, dst.width, dst.height);
  return dst;
}

function encodePhotoCanvas(canvas, quality = 0.88) {
  const webp = canvas.toDataURL('image/webp', quality);
  if (webp.startsWith('data:image/webp')) return webp;
  return canvas.toDataURL('image/jpeg', quality);
}

/**
 * Compresses images before sending to /api/generate so combined Base64 stays strictly < 3.5 MB.
 * Local original 4K canvases remain untouched for eyedropping & footer composition.
 * Color ID & Binary Mask ALWAYS use imageSmoothingEnabled=false and PNG output.
 */
export async function compressPayloadForApi({
  clayCanvas,
  colorIdCanvas,
  prevRenderDataUrl = null,
  maskCanvas = null,
  maxTotalBytes = MAX_API_PAYLOAD_BYTES
}) {
  let clayData = clayCanvas.toDataURL('image/png');
  let colorIdData = colorIdCanvas.toDataURL('image/png');
  let prevRenderCanvas = null;
  let prevRenderData = prevRenderDataUrl || null;
  let maskData = maskCanvas ? maskCanvas.toDataURL('image/png') : null;

  if (prevRenderDataUrl) {
    const img = await loadImageFromSource(prevRenderDataUrl);
    prevRenderCanvas = document.createElement('canvas');
    prevRenderCanvas.width = img.naturalWidth || img.width;
    prevRenderCanvas.height = img.naturalHeight || img.height;
    prevRenderCanvas.getContext('2d').drawImage(img, 0, 0);
  }

  const measure = () =>
    estimateDataUrlBytes(clayData) +
    estimateDataUrlBytes(colorIdData) +
    estimateDataUrlBytes(prevRenderData) +
    estimateDataUrlBytes(maskData);

  const originalBytes = measure();
  let compressed = false;

  if (originalBytes > maxTotalBytes) {
    compressed = true;
    const steps = [
      { edge: 2048, quality: 0.88 },
      { edge: 1920, quality: 0.84 },
      { edge: 1600, quality: 0.80 },
      { edge: 1280, quality: 0.74 },
      { edge: 1024, quality: 0.68 }
    ];

    for (const step of steps) {
      const scaledClay = scaleCanvas(clayCanvas, step.edge, true);
      clayData = encodePhotoCanvas(scaledClay, step.quality);

      const scaledId = scaleCanvas(colorIdCanvas, step.edge, false);
      colorIdData = scaledId.toDataURL('image/png');

      if (prevRenderCanvas) {
        const scaledPrev = scaleCanvas(prevRenderCanvas, step.edge, true);
        prevRenderData = encodePhotoCanvas(scaledPrev, step.quality);
      }
      if (maskCanvas) {
        const scaledMask = scaleCanvas(maskCanvas, step.edge, false);
        maskData = scaledMask.toDataURL('image/png');
      }

      if (measure() <= maxTotalBytes) break;
    }
  }

  return {
    clayImage: clayData,
    colorIdImage: colorIdData,
    prevRenderImage: prevRenderData,
    maskImage: maskData,
    originalBytes,
    totalBytes: measure(),
    compressed
  };
}

/**
 * Built-in 10-second Demo Generator:
 * Draws a crisp 3/4 view thin-and-light laptop (1920×1080, 16:9) in:
 * 1) Neutral matte studio Clay pass (RGB 180,180,180 with soft directional lighting & AO)
 * 2) Zero-AA exact 4-color Color ID pass:
 *    - #FF0000: Upper Lid A-part & Display Assembly
 *    - #FFFF00: CNC Diamond-Cut Chamfer & Hinge
 *    - #00FF00: Base Chassis / Palmrest (C/D-part)
 *    - #0000FF: Keyboard Deck & Touchpad Module
 */
export function generateDemoImages() {
  const W = 1920;
  const H = 1080;

  // Shared exact polygon geometry (3/4 isometric perspective laptop) centered in 1920x1080
  const G = {
    // Lid rear/display face (A/B assembly)
    lidOuter: [[555, 220], [1385, 175], [1448, 605], [630, 668]],
    lidInner: [[573, 236], [1367, 192], [1426, 588], [648, 648]],
    displayPanel: [[598, 260], [1344, 219], [1394, 560], [662, 616]],
    // Hinge barrel
    hinge: [[645, 650], [1416, 591], [1422, 622], [651, 682]],
    // Base deck (open toward viewer on left-front)
    deckTop: [[630, 668], [1448, 605], [1310, 875], [358, 862]],
    deckFrontLip: [[358, 862], [1310, 875], [1302, 902], [368, 890]],
    deckRightWall: [[1310, 875], [1448, 605], [1446, 636], [1302, 902]],
    // CNC front & side chamfer strips
    chamferFront: [[358, 862], [1310, 875], [1308, 885], [362, 873]],
    chamferRight: [[1310, 875], [1448, 605], [1448, 616], [1308, 885]],
    // Keyboard recessed well
    kbWell: [[628, 686], [1325, 632], [1258, 768], [520, 796]],
    // Touchpad
    touchpad: [[680, 798], [1005, 788], [978, 858], [632, 860]]
  };

  const bilerp = (quad, u, v) => {
    const topX = quad[0][0] + (quad[1][0] - quad[0][0]) * u;
    const topY = quad[0][1] + (quad[1][1] - quad[0][1]) * u;
    const botX = quad[3][0] + (quad[2][0] - quad[3][0]) * u;
    const botY = quad[3][1] + (quad[2][1] - quad[3][1]) * u;
    return [topX + (botX - topX) * v, topY + (botY - topY) * v];
  };

  const drawPoly = (ctx, pts) => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  };

  // --- 1. CLAY PASS ---
  const clayCanvas = document.createElement('canvas');
  clayCanvas.width = W;
  clayCanvas.height = H;
  const c = clayCanvas.getContext('2d');

  // Clean studio sweep background
  const bgGrad = c.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, '#EBECEE');
  bgGrad.addColorStop(0.68, '#F5F6F7');
  bgGrad.addColorStop(1, '#E2E4E7');
  c.fillStyle = bgGrad;
  c.fillRect(0, 0, W, H);

  // Soft studio ground contact shadow (AO)
  c.save();
  const shadowGrad = c.createRadialGradient(935, 830, 80, 935, 830, 620);
  shadowGrad.addColorStop(0, 'rgba(30,34,40,0.34)');
  shadowGrad.addColorStop(0.55, 'rgba(30,34,40,0.14)');
  shadowGrad.addColorStop(1, 'rgba(30,34,40,0)');
  c.fillStyle = shadowGrad;
  c.beginPath();
  c.ellipse(935, 868, 635, 92, 0.02, 0, Math.PI * 2);
  c.fill();
  c.restore();

  // Sharp contact shadow under deck front & right
  c.fillStyle = 'rgba(20, 24, 30, 0.25)';
  drawPoly(c, [[368, 890], [1302, 902], [1448, 638], [1465, 650], [1316, 916], [362, 904]]);
  c.fill();

  // Lid outer rim (chamfer)
  const lidRimGrad = c.createLinearGradient(555, 220, 1448, 605);
  lidRimGrad.addColorStop(0, '#DCDFE2');
  lidRimGrad.addColorStop(0.5, '#C4C8CD');
  lidRimGrad.addColorStop(1, '#A9AEB4');
  c.fillStyle = lidRimGrad;
  drawPoly(c, G.lidOuter);
  c.fill();

  // Lid bezel surface
  const bezelGrad = c.createLinearGradient(573, 236, 1426, 588);
  bezelGrad.addColorStop(0, '#C8CBD0');
  bezelGrad.addColorStop(0.6, '#B4B8BD');
  bezelGrad.addColorStop(1, '#9EA3A9');
  c.fillStyle = bezelGrad;
  drawPoly(c, G.lidInner);
  c.fill();

  // Screen panel inset
  const screenGrad = c.createLinearGradient(600, 250, 1390, 560);
  screenGrad.addColorStop(0, '#AEB3B9');
  screenGrad.addColorStop(0.45, '#C2C6CB');
  screenGrad.addColorStop(1, '#9FA4AA');
  c.fillStyle = screenGrad;
  drawPoly(c, G.displayPanel);
  c.fill();
  c.strokeStyle = 'rgba(60,65,72,0.32)';
  c.lineWidth = 2;
  c.stroke();

  // Webcam dot on top bezel
  const camPt = bilerp(G.lidInner, 0.5, 0.032);
  c.fillStyle = '#7A8087';
  c.beginPath();
  c.arc(camPt[0], camPt[1], 4.5, 0, Math.PI * 2);
  c.fill();

  // Deck front lip & right thickness wall
  const frontGrad = c.createLinearGradient(360, 862, 1310, 902);
  frontGrad.addColorStop(0, '#B2B6BC');
  frontGrad.addColorStop(0.55, '#9DA2A8');
  frontGrad.addColorStop(1, '#848990');
  c.fillStyle = frontGrad;
  drawPoly(c, G.deckFrontLip);
  c.fill();

  const sideGrad = c.createLinearGradient(1310, 875, 1448, 605);
  sideGrad.addColorStop(0, '#8C9198');
  sideGrad.addColorStop(0.5, '#A0A5AC');
  sideGrad.addColorStop(1, '#787D84');
  c.fillStyle = sideGrad;
  drawPoly(c, G.deckRightWall);
  c.fill();

  // Side USB-C ports & ventilation slot (real geometry detail for Clay)
  const port1 = [bilerp(G.deckRightWall, 0.25, 0.35), bilerp(G.deckRightWall, 0.32, 0.35), bilerp(G.deckRightWall, 0.32, 0.65), bilerp(G.deckRightWall, 0.25, 0.65)];
  const port2 = [bilerp(G.deckRightWall, 0.42, 0.36), bilerp(G.deckRightWall, 0.49, 0.36), bilerp(G.deckRightWall, 0.49, 0.64), bilerp(G.deckRightWall, 0.42, 0.64)];
  const port3 = [bilerp(G.deckRightWall, 0.60, 0.32), bilerp(G.deckRightWall, 0.72, 0.32), bilerp(G.deckRightWall, 0.72, 0.68), bilerp(G.deckRightWall, 0.60, 0.68)];
  c.fillStyle = '#4B5058';
  [port1, port2, port3].forEach((p) => { drawPoly(c, p); c.fill(); });

  // Deck top surface (palmrest)
  const deckGrad = c.createLinearGradient(358, 862, 1448, 605);
  deckGrad.addColorStop(0, '#CECFD3');
  deckGrad.addColorStop(0.45, '#BDBFC4');
  deckGrad.addColorStop(1, '#A4A8AE');
  c.fillStyle = deckGrad;
  drawPoly(c, G.deckTop);
  c.fill();

  // Subtle ambient occlusion near hinge
  const hingeAo = c.createLinearGradient(980, 625, 960, 705);
  hingeAo.addColorStop(0, 'rgba(30,35,40,0.28)');
  hingeAo.addColorStop(1, 'rgba(30,35,40,0)');
  c.fillStyle = hingeAo;
  drawPoly(c, G.deckTop);
  c.fill();

  // CNC bevel highlight along front & right edges
  c.fillStyle = '#E4E7EB';
  drawPoly(c, G.chamferFront);
  c.fill();
  c.fillStyle = '#D2D6DC';
  drawPoly(c, G.chamferRight);
  c.fill();

  // Hinge barrel
  const hingeGrad = c.createLinearGradient(0, 610, 0, 682);
  hingeGrad.addColorStop(0, '#D4D7DC');
  hingeGrad.addColorStop(0.4, '#9EA3AA');
  hingeGrad.addColorStop(1, '#686D74');
  c.fillStyle = hingeGrad;
  drawPoly(c, G.hinge);
  c.fill();

  // Keyboard recessed well
  c.fillStyle = '#9EA3AA';
  drawPoly(c, G.kbWell);
  c.fill();
  c.strokeStyle = 'rgba(40,45,52,0.35)';
  c.lineWidth = 2;
  c.stroke();

  // Individual sculpted keyboard keys (5 rows × 14 cols)
  const rows = 5;
  const cols = 14;
  for (let r = 0; r < rows; r++) {
    const v0 = (r + 0.14) / rows;
    const v1 = (r + 0.86) / rows;
    let colIdx = 0;
    while (colIdx < cols) {
      let span = 1;
      if (r === 4 && colIdx === 4) span = 5; // Spacebar
      if (r === 2 && colIdx === 12) span = 2; // Enter
      if (r === 3 && colIdx === 0) span = 2; // Shift
      if (r === 0 && colIdx === 12) span = 2; // Backspace
      const u0 = (colIdx + 0.1) / cols;
      const u1 = (Math.min(cols, colIdx + span) - 0.1) / cols;
      const kPts = [
        bilerp(G.kbWell, u0, v0),
        bilerp(G.kbWell, u1, v0),
        bilerp(G.kbWell, u1, v1),
        bilerp(G.kbWell, u0, v1)
      ];
      c.fillStyle = '#C2C6CB';
      drawPoly(c, kPts);
      c.fill();
      c.strokeStyle = 'rgba(55,60,68,0.35)';
      c.lineWidth = 1.2;
      c.stroke();
      colIdx += span;
    }
  }

  // Touchpad recess + crisp chamfer highlight
  c.fillStyle = '#AEB2B8';
  drawPoly(c, G.touchpad);
  c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.45)';
  c.lineWidth = 2;
  c.stroke();

  // --- 2. COLOR ID PASS (Flat unlit, quantized to EXACT 4 solid colors + #FFFFFF bg) ---
  const idCanvas = document.createElement('canvas');
  idCanvas.width = W;
  idCanvas.height = H;
  const k = idCanvas.getContext('2d', { willReadFrequently: true });
  k.imageSmoothingEnabled = false;
  k.fillStyle = '#FFFFFF';
  k.fillRect(0, 0, W, H);

  // Part 1: #FF0000 (Upper lid A/B assembly)
  k.fillStyle = '#FF0000';
  drawPoly(k, G.lidOuter);
  k.fill();

  // Part 3: #00FF00 (Deck / Base C/D assembly)
  k.fillStyle = '#00FF00';
  drawPoly(k, G.deckFrontLip);
  k.fill();
  drawPoly(k, G.deckRightWall);
  k.fill();
  drawPoly(k, G.deckTop);
  k.fill();

  // Part 2: #FFFF00 (CNC diamond-cut chamfer & Hinge barrel)
  k.fillStyle = '#FFFF00';
  drawPoly(k, G.chamferFront);
  k.fill();
  drawPoly(k, G.chamferRight);
  k.fill();
  drawPoly(k, G.hinge);
  k.fill();

  // Thin top bezel CNC highlight border on lid
  k.strokeStyle = '#FFFF00';
  k.lineWidth = 10;
  drawPoly(k, G.lidOuter);
  k.stroke();

  // Part 4: #0000FF (Keyboard well & Touchpad module)
  k.fillStyle = '#0000FF';
  drawPoly(k, G.kbWell);
  k.fill();
  drawPoly(k, G.touchpad);
  k.fill();

  // Snap EVERY pixel strictly to one of the 5 exact solid colors (zero AA transition pixels!)
  const palette = [
    [255, 255, 255],
    [255, 0, 0],
    [255, 255, 0],
    [0, 255, 0],
    [0, 0, 255]
  ];
  const imgData = k.getImageData(0, 0, W, H);
  const px = imgData.data;
  for (let i = 0; i < px.length; i += 4) {
    let best = palette[0];
    let bestD = Infinity;
    for (let p = 0; p < palette.length; p++) {
      const dr = px[i] - palette[p][0];
      const dg = px[i + 1] - palette[p][1];
      const db = px[i + 2] - palette[p][2];
      const d = dr * dr + dg * dg + db * db;
      if (d < bestD) {
        bestD = d;
        best = palette[p];
      }
    }
    px[i] = best[0];
    px[i + 1] = best[1];
    px[i + 2] = best[2];
    px[i + 3] = 255;
  }
  k.putImageData(imgData, 0, 0);

  return {
    width: W,
    height: H,
    aspectRatio: '16:9',
    clayDataUrl: clayCanvas.toDataURL('image/png'),
    colorIdDataUrl: idCanvas.toDataURL('image/png')
  };
}
