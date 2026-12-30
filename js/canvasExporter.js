/**
 * ID CMF Studio V4.1 — Offscreen Canvas CMF Spec Footer Compositor & JSZip Batch Exporter
 * - Resolution-invariant scaling: scale = img.width / 1920 (consistent across 1K/2K/4K)
 * - Footer bar (#141417):
 *   - Left 75%: swatch cards (up to 4 per row, auto-wrap), 135° diagonal metallic gradient for isMetallic,
 *              #HEX badge, part name, PANTONE code & CMF craft
 *   - Right 25%: right-aligned proportional Base64 department logo, red confidential badge,
 *               project code, date & resolution/ratio
 * - Preserves transparency on transparent PNG renders
 * - Batch ZIP export named: {project}_{YYYYMMDD}_{resolution}_{index}.png
 */

import { loadImageFromSource } from './colorIdEngine.js';
import { getMaterialById } from './promptBuilder.js';

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function truncateText(ctx, text, maxWidth) {
  const str = String(text || '');
  if (ctx.measureText(str).width <= maxWidth) return str;
  let clipped = str;
  while (clipped.length > 0 && ctx.measureText(`${clipped}…`).width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return `${clipped}…`;
}

function formatDateYMD(dateInput = new Date()) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function sanitizeFilename(str) {
  return String(str || 'PROJECT')
    .trim()
    .replace(/[\\/:*?"<>|\s]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '') || 'PROJECT';
}

function drawSwatchBox(ctx, x, y, w, h, hex, isMetallic, scale) {
  const r = 6 * scale;
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, r);
  ctx.clip();

  // Base fill
  ctx.fillStyle = hex || '#808080';
  ctx.fillRect(x, y, w, h);

  // 135° diagonal metallic specular sheen gradient
  if (isMetallic) {
    const grad = ctx.createLinearGradient(x, y, x + w, y + h);
    grad.addColorStop(0.0, 'rgba(255,255,255,0.04)');
    grad.addColorStop(0.24, 'rgba(255,255,255,0.28)');
    grad.addColorStop(0.46, 'rgba(0,0,0,0.26)');
    grad.addColorStop(0.62, 'rgba(255,255,255,0.58)');
    grad.addColorStop(0.78, 'rgba(255,255,255,0.14)');
    grad.addColorStop(1.0, 'rgba(0,0,0,0.32)');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);
  } else {
    const subtle = ctx.createLinearGradient(x, y, x, y + h);
    subtle.addColorStop(0, 'rgba(255,255,255,0.08)');
    subtle.addColorStop(1, 'rgba(0,0,0,0.18)');
    ctx.fillStyle = subtle;
    ctx.fillRect(x, y, w, h);
  }

  ctx.restore();

  // Outer crisp border
  drawRoundedRect(ctx, x, y, w, h, r);
  ctx.strokeStyle = isMetallic ? 'rgba(255,255,255,0.34)' : 'rgba(255,255,255,0.16)';
  ctx.lineWidth = Math.max(1, 1.2 * scale);
  ctx.stroke();

  // Draw HEX pill inside bottom-left of swatch
  const pillFont = Math.max(10, Math.round(11 * scale));
  ctx.font = `600 ${pillFont}px "Inter", "Consolas", monospace`;
  const hexLabel = String(hex || '#808080').toUpperCase();
  const tw = ctx.measureText(hexLabel).width;
  const px = x + 6 * scale;
  const py = y + 6 * scale;
  drawRoundedRect(ctx, px, py, tw + 10 * scale, pillFont + 6 * scale, 4 * scale);
  ctx.fillStyle = 'rgba(11, 13, 16, 0.72)';
  ctx.fill();
  ctx.fillStyle = '#F3F6FA';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(hexLabel, px + 5 * scale, py + (pillFont + 6 * scale) / 2 + 0.5 * scale);

  if (isMetallic) {
    const badgeText = 'MET';
    const bw = ctx.measureText(badgeText).width;
    const bx = x + w - bw - 16 * scale;
    drawRoundedRect(ctx, bx, py, bw + 10 * scale, pillFont + 6 * scale, 4 * scale);
    ctx.fillStyle = 'rgba(34, 211, 238, 0.22)';
    ctx.fill();
    ctx.fillStyle = '#7CEEFF';
    ctx.fillText(badgeText, bx + 5 * scale, py + (pillFont + 6 * scale) / 2 + 0.5 * scale);
  }
}

/**
 * Composites the rendered image with an integrated dark CMF specification footer bar.
 */
export async function composeWithCmfFooter(imageDataUrl, options = {}) {
  const {
    parts = [],
    logoDataUrl = '',
    watermark = 'CONFIDENTIAL - INTERNAL USE ONLY',
    projectCode = 'ID_PROJECT',
    resolution = '2K',
    aspectRatio = '16:9',
    date = new Date(),
    attachFooter = true
  } = options;

  const img = await loadImageFromSource(imageDataUrl);
  const imgW = img.naturalWidth || img.width;
  const imgH = img.naturalHeight || img.height;

  if (!attachFooter) {
    const cleanCanvas = document.createElement('canvas');
    cleanCanvas.width = imgW;
    cleanCanvas.height = imgH;
    cleanCanvas.getContext('2d').drawImage(img, 0, 0);
    return {
      canvas: cleanCanvas,
      dataUrl: cleanCanvas.toDataURL('image/png'),
      blob: await new Promise((resolve) => cleanCanvas.toBlob(resolve, 'image/png'))
    };
  }

  const scale = imgW / 1920;
  const padX = Math.round(38 * scale);
  const padTop = Math.round(24 * scale);
  const padBottom = Math.round(26 * scale);
  const headerH = Math.round(26 * scale);
  const cols = 4;
  const displayParts = parts.length > 0 ? parts : [{
    name: '預設機身',
    colorName: 'HP Natural Silver',
    pantone: 'PANTONE 877 C',
    colorHex: '#C0C2C4',
    isMetallic: true,
    materialId: 'sandblasted_alu'
  }];
  const rows = Math.max(1, Math.ceil(displayParts.length / cols));
  const cardH = Math.round(118 * scale);
  const rowGap = Math.round(14 * scale);
  const gridH = rows * cardH + (rows - 1) * rowGap;
  const minRightH = Math.round(144 * scale);
  const footerH = Math.max(padTop + headerH + gridH + padBottom, padTop + minRightH + padBottom);

  const canvas = document.createElement('canvas');
  canvas.width = imgW;
  canvas.height = imgH + footerH;
  const ctx = canvas.getContext('2d');

  // Draw main rendered image (preserves alpha if transparent PNG!)
  ctx.drawImage(img, 0, 0, imgW, imgH);

  // Dark specification footer bar (#141417)
  const fy = imgH;
  ctx.fillStyle = '#141417';
  ctx.fillRect(0, fy, imgW, footerH);

  // Top hairline accent
  ctx.fillStyle = '#2A2F37';
  ctx.fillRect(0, fy, imgW, Math.max(1, Math.round(2 * scale)));

  // Left 75% / Right 25% split
  const leftZoneW = Math.round(imgW * 0.75);
  const rightX = leftZoneW;
  const rightZoneW = imgW - leftZoneW;

  // Vertical divider
  ctx.fillStyle = '#2A2E36';
  ctx.fillRect(rightX, fy + padTop, Math.max(1, Math.round(1.5 * scale)), footerH - padTop - padBottom);

  // Section header on Left
  const headerFont = Math.max(11, Math.round(13 * scale));
  ctx.font = `700 ${headerFont}px "Inter", "Noto Sans TC", sans-serif`;
  ctx.fillStyle = '#9CA7B8';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('INTEGRATED CMF SPECIFICATION FOOTER', padX, fy + padTop);

  // Left Grid — max 4 cards per row, auto-wrap
  const gridStartX = padX;
  const gridStartY = fy + padTop + headerH + Math.round(6 * scale);
  const gridAvailW = leftZoneW - padX * 2;
  const colGap = Math.round(14 * scale);
  const cardW = (gridAvailW - colGap * (cols - 1)) / cols;

  displayParts.forEach((part, idx) => {
    const rIdx = Math.floor(idx / cols);
    const cIdx = idx % cols;
    const cx = gridStartX + cIdx * (cardW + colGap);
    const cy = gridStartY + rIdx * (cardH + rowGap);
    const mat = getMaterialById(part.materialId);

    // Subtle card bg
    drawRoundedRect(ctx, cx, cy, cardW, cardH, 8 * scale);
    ctx.fillStyle = '#1B1D22';
    ctx.fill();
    ctx.strokeStyle = '#2B303A';
    ctx.lineWidth = Math.max(1, 1 * scale);
    ctx.stroke();

    // Swatch bar inside card
    const swH = Math.round(50 * scale);
    drawSwatchBox(
      ctx,
      cx + 8 * scale,
      cy + 8 * scale,
      cardW - 16 * scale,
      swH,
      part.colorHex || '#808080',
      Boolean(part.isMetallic),
      scale
    );

    const textX = cx + 10 * scale;
    const maxTW = cardW - 20 * scale;

    // Part name + Color Name
    const titleFont = Math.max(11, Math.round(13 * scale));
    ctx.font = `700 ${titleFont}px "Inter", "Noto Sans TC", "Microsoft JhengHei", sans-serif`;
    ctx.fillStyle = '#EDF2F7';
    ctx.textBaseline = 'top';
    const line1 = `分件 ${idx + 1}：${part.name || ''}`;
    ctx.fillText(truncateText(ctx, line1, maxTW), textX, cy + swH + 16 * scale);

    // PANTONE / Color label
    const subFont = Math.max(10, Math.round(11.5 * scale));
    ctx.font = `600 ${subFont}px "Inter", "Noto Sans TC", sans-serif`;
    ctx.fillStyle = '#67E8F9';
    const line2 = [part.colorName, part.pantone].filter(Boolean).join(' · ');
    ctx.fillText(truncateText(ctx, line2, maxTW), textX, cy + swH + 34 * scale);

    // CMF Craft
    const craftFont = Math.max(9, Math.round(10.5 * scale));
    ctx.font = `400 ${craftFont}px "Inter", "Noto Sans TC", "Microsoft JhengHei", sans-serif`;
    ctx.fillStyle = '#9BA6B5';
    const finishTag = mat.hasFinish ? (part.finish === 'glossy' ? ' Glossy' : ' Matte') : '';
    const line3 = `${mat.zhName} (${mat.enName}${finishTag})`;
    ctx.fillText(truncateText(ctx, line3, maxTW), textX, cy + swH + 51 * scale);
  });

  // Right 25% — Department Logo, Red Confidential Badge, Project Code & Date
  const rightPad = Math.round(36 * scale);
  const rightAnchorX = imgW - rightPad;
  const maxLogoW = rightZoneW - rightPad * 2;
  const maxLogoH = Math.round(48 * scale);
  let cursorY = fy + padTop;

  // "DEPARTMENT" micro header
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.font = `700 ${Math.max(10, Math.round(11 * scale))}px "Inter", sans-serif`;
  ctx.fillStyle = '#7E8796';
  ctx.fillText('DEPARTMENT', rightAnchorX, cursorY);
  cursorY += Math.round(18 * scale);

  if (logoDataUrl) {
    try {
      const logoImg = await loadImageFromSource(logoDataUrl);
      const lw = logoImg.naturalWidth || logoImg.width;
      const lh = logoImg.naturalHeight || logoImg.height;
      const fitScale = Math.min(maxLogoW / lw, maxLogoH / lh);
      const drawW = Math.round(lw * fitScale);
      const drawH = Math.round(lh * fitScale);
      ctx.drawImage(logoImg, rightAnchorX - drawW, cursorY, drawW, drawH);
      cursorY += drawH + Math.round(12 * scale);
    } catch {
      ctx.font = `700 ${Math.max(13, Math.round(17 * scale))}px "Inter", sans-serif`;
      ctx.fillStyle = '#E6EDF3';
      ctx.fillText('ID CMF STUDIO', rightAnchorX, cursorY + 6 * scale);
      cursorY += Math.round(36 * scale);
    }
  } else {
    ctx.font = `700 ${Math.max(13, Math.round(16 * scale))}px "Inter", "Noto Sans TC", sans-serif`;
    ctx.fillStyle = '#E6EDF3';
    ctx.fillText('INDUSTRIAL DESIGN STUDIO', rightAnchorX, cursorY + Math.round(4 * scale));
    cursorY += Math.round(32 * scale);
  }

  // Red confidential watermark badge
  const wmText = String(watermark || 'CONFIDENTIAL - INTERNAL USE ONLY').toUpperCase();
  const wmFont = Math.max(9.5, Math.round(11 * scale));
  ctx.font = `700 ${wmFont}px "Inter", sans-serif`;
  const clippedWm = truncateText(ctx, wmText, maxLogoW - 18 * scale);
  const wmW = ctx.measureText(clippedWm).width + 18 * scale;
  const wmH = Math.round(23 * scale);
  drawRoundedRect(ctx, rightAnchorX - wmW, cursorY, wmW, wmH, 4 * scale);
  ctx.fillStyle = 'rgba(220, 38, 38, 0.20)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(239, 68, 68, 0.65)';
  ctx.lineWidth = Math.max(1, 1 * scale);
  ctx.stroke();

  ctx.fillStyle = '#FCA5A5';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(clippedWm, rightAnchorX - 9 * scale, cursorY + wmH / 2 + 0.5 * scale);
  cursorY += wmH + Math.round(12 * scale);

  // Project / Date / Resolution line
  const metaFont = Math.max(10, Math.round(11.5 * scale));
  ctx.font = `500 ${metaFont}px "Inter", "Consolas", monospace`;
  ctx.fillStyle = '#9BA6B5';
  ctx.textBaseline = 'top';
  const dateStr = formatDateYMD(date);
  ctx.fillText(truncateText(ctx, `Project: ${projectCode || 'ID_PROJECT'}`, maxLogoW), rightAnchorX, cursorY);
  cursorY += Math.round(17 * scale);
  ctx.fillText(truncateText(ctx, `Date: ${dateStr}  |  ${resolution} (${aspectRatio})`, maxLogoW), rightAnchorX, cursorY);

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  return {
    canvas,
    dataUrl: canvas.toDataURL('image/png'),
    blob
  };
}

export function triggerDownload(blobOrDataUrl, filename) {
  const link = document.createElement('a');
  let revokeUrl = null;
  if (blobOrDataUrl instanceof Blob) {
    revokeUrl = URL.createObjectURL(blobOrDataUrl);
    link.href = revokeUrl;
  } else {
    link.href = blobOrDataUrl;
  }
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  if (revokeUrl) {
    setTimeout(() => URL.revokeObjectURL(revokeUrl), 3000);
  }
}

/**
 * Packages selected history items into a single ZIP via JSZip.
 * Filenames follow: {專案代號}_{日期}_{解析度}_{編號}.png
 */
export async function exportHistoryBatchZip(items, globalOptions = {}, onProgress = null) {
  if (!window.JSZip) {
    throw new Error('JSZip 尚未載入，請確認網路連線或重新整理頁面。');
  }
  if (!items || items.length === 0) {
    throw new Error('請先勾選至少一張歷史渲染圖。');
  }

  const zip = new window.JSZip();
  const safeProject = sanitizeFilename(globalOptions.projectCode || 'ID_PROJECT');
  const todayCompact = formatDateYMD(new Date()).replace(/-/g, '');

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (onProgress) onProgress(i + 1, items.length);

    const resTag = item.resolution || globalOptions.resolution || '2K';
    const seq = String(i + 1).padStart(2, '0');
    const fileName = `${safeProject}_${todayCompact}_${resTag}_${seq}.png`;

    const composed = await composeWithCmfFooter(item.imageDataUrl, {
      parts: item.partsSnapshot || [],
      logoDataUrl: globalOptions.logoDataUrl || '',
      watermark: globalOptions.watermark || 'CONFIDENTIAL - INTERNAL USE ONLY',
      projectCode: globalOptions.projectCode || 'ID_PROJECT',
      resolution: resTag,
      aspectRatio: item.aspectRatio || '16:9',
      date: item.createdAt ? new Date(item.createdAt) : new Date(),
      attachFooter: globalOptions.attachFooter !== false
    });

    zip.file(fileName, composed.blob);
  }

  const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  const zipName = `${safeProject}_${todayCompact}_CMF_Batch_${items.length}pics.zip`;
  triggerDownload(zipBlob, zipName);
  return { zipName, count: items.length };
}
