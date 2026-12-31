import crypto from 'node:crypto';

const ALLOWED_RESOLUTIONS = new Set(['1K', '2K', '4K']);
const ALLOWED_ASPECT_RATIOS = new Set([
  '1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3',
  '5:4', '4:5', '21:9', '4:1', '1:4', '8:1', '1:8'
]);
const SAFE_MODEL_RE = /^[a-zA-Z0-9._-]+$/;

function getEnv(name) {
  if (typeof globalThis.Netlify !== 'undefined' && globalThis.Netlify?.env?.get) {
    return (globalThis.Netlify.env.get(name) || '').trim();
  }
  return (process.env[name] || '').trim();
}

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,OPTIONS,POST',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Access-Code'
    }
  });
}

function timingSafeEqualStr(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function parseDataUrl(input, fallbackMime = 'image/png') {
  if (!input) return null;
  if (typeof input === 'object' && input.data) {
    return {
      mimeType: input.mimeType || fallbackMime,
      data: String(input.data).replace(/^data:[^;]+;base64,/, '')
    };
  }
  const str = String(input);
  const match = str.match(/^data:([^;]+);base64,(.+)$/s);
  if (match) return { mimeType: match[1], data: match[2] };
  return { mimeType: fallbackMime, data: str };
}

function extractInlineImage(responseJson) {
  const candidates = Array.isArray(responseJson?.candidates) ? responseJson.candidates : [];
  for (const candidate of candidates) {
    const parts = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
    for (const part of parts) {
      const inline = part.inlineData || part.inline_data;
      if (inline && inline.data) {
        return {
          mimeType: inline.mimeType || inline.mime_type || 'image/png',
          data: inline.data
        };
      }
    }
  }
  return null;
}

function extractTextNotes(responseJson) {
  const notes = [];
  const candidates = Array.isArray(responseJson?.candidates) ? responseJson.candidates : [];
  for (const candidate of candidates) {
    const parts = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
    for (const part of parts) {
      if (typeof part.text === 'string' && part.text.trim()) notes.push(part.text.trim());
    }
  }
  return notes.join('\n').trim();
}

export default async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET,OPTIONS,POST',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Access-Code'
      }
    });
  }

  if (req.method === 'GET') {
    return jsonResponse({
      ok: true,
      service: 'ID CMF Studio API Proxy (Netlify)',
      version: '4.1.0',
      hasApiKey: Boolean(getEnv('GEMINI_API_KEY')),
      requiresAccessCode: Boolean(getEnv('TEAM_ACCESS_CODE'))
    });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: '僅支援 POST 請求 (Method Not Allowed)', code: 'METHOD_NOT_ALLOWED' }, 405);
  }

  try {
    const body = await req.json().catch(() => ({}));
    const expectedCode = getEnv('TEAM_ACCESS_CODE');
    const providedCode = String(body.accessCode || req.headers.get('x-access-code') || '').trim();

    if (expectedCode && (!providedCode || !timingSafeEqualStr(providedCode, expectedCode))) {
      return jsonResponse({
        error: '團隊通行碼無效或尚未填寫，請於右上角「API 與品牌設定」確認通行碼。',
        code: 'INVALID_ACCESS_CODE'
      }, 401);
    }

    const apiKey = getEnv('GEMINI_API_KEY');
    if (!apiKey) {
      return jsonResponse({
        error: '伺服器尚未設定 GEMINI_API_KEY 環境變數，請通知管理員至 Netlify / Vercel Dashboard 設定（或切換至「個人直連模式」）。',
        code: 'MISSING_API_KEY'
      }, 500);
    }

    const model = String(body.model || 'gemini-nano-banana-3').trim();
    if (!SAFE_MODEL_RE.test(model)) {
      return jsonResponse({ error: `不合法的模型 ID 格式：${model}`, code: 'INVALID_MODEL' }, 400);
    }

    const prompt = String(body.prompt || '').trim();
    if (!prompt) {
      return jsonResponse({ error: '缺少渲染提示詞 (prompt)', code: 'MISSING_PROMPT' }, 400);
    }

    const aspectRatio = String(body.aspectRatio || '16:9').trim();
    if (!ALLOWED_ASPECT_RATIOS.has(aspectRatio)) {
      return jsonResponse({ error: `不支援的輸出比例：${aspectRatio}`, code: 'INVALID_ASPECT_RATIO' }, 400);
    }

    const resolution = String(body.resolution || '2K').toUpperCase();
    const imageSize = ALLOWED_RESOLUTIONS.has(resolution) ? resolution : '2K';
    const backgroundMode = body.backgroundMode === 'transparent' ? 'transparent' : 'studio';

    const clay = parseDataUrl(body.clayImage, 'image/webp');
    const colorId = parseDataUrl(body.colorIdImage, 'image/png');
    const prevRender = parseDataUrl(body.prevRenderImage, 'image/png');
    const maskImage = parseDataUrl(body.maskImage, 'image/png');

    if (!clay || !clay.data) {
      return jsonResponse({ error: '缺少灰模參考圖 (clayImage)', code: 'MISSING_CLAY_IMAGE' }, 400);
    }

    const parts = [{ text: prompt }];
    parts.push({ text: 'Reference Image 1 — MASTER Clay Geometry, Camera Angle, Scale & Micro-Detail Template (CRITICAL: output MUST match Image 1 1:1 pixel-for-pixel in angle, zoom, margins, silhouette, hinge opening, ports, keys, vents, seams, fillets, and chamfers):' });
    parts.push({ inlineData: { mimeType: clay.mimeType, data: clay.data } });

    if (colorId && colorId.data) {
      parts.push({ text: 'Reference Image 2 — Flat Color ID Segmentation Map ONLY (maps exact regions to assigned PANTONE colors and CMF materials; NEVER bleed raw mask colors into output):' });
      parts.push({ inlineData: { mimeType: colorId.mimeType, data: colorId.data } });
    }
    if (prevRender && prevRender.data) {
      parts.push({ text: 'Reference Image 3 — Previous Approved Render (preserve 100% of every pixel outside the WHITE mask area identically):' });
      parts.push({ inlineData: { mimeType: prevRender.mimeType, data: prevRender.data } });
    }
    if (maskImage && maskImage.data) {
      parts.push({ text: 'Reference Image 4 — Binary Edit Mask (WHITE #FFFFFF = ONLY region to update, BLACK #000000 = strictly frozen untouched region):' });
      parts.push({ inlineData: { mimeType: maskImage.mimeType, data: maskImage.data } });
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const upstreamResp = await fetch(endpoint, {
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
            imageSize,
            background: backgroundMode === 'transparent' ? 'TRANSPARENT' : 'OPAQUE'
          }
        }
      })
    });

    const rawText = await upstreamResp.text();
    let responseJson = null;
    try { responseJson = JSON.parse(rawText); } catch { responseJson = null; }

    if (!upstreamResp.ok) {
      const apiMsg = responseJson?.error?.message || rawText.slice(0, 400) || `HTTP ${upstreamResp.status}`;
      return jsonResponse({
        error: `Gemini API 錯誤 (${upstreamResp.status})：${apiMsg}`,
        code: 'UPSTREAM_API_ERROR',
        upstreamStatus: upstreamResp.status,
        model
      }, upstreamResp.status >= 400 && upstreamResp.status < 600 ? upstreamResp.status : 502);
    }

    const generated = extractInlineImage(responseJson);
    if (!generated) {
      const blockReason = responseJson?.promptFeedback?.blockReason || '';
      const finishReason = responseJson?.candidates?.[0]?.finishReason || '';
      const textNotes = extractTextNotes(responseJson);
      return jsonResponse({
        error: blockReason
          ? `模型拒絕產生影像（blockReason: ${blockReason}）`
          : `模型未回傳影像資料（finishReason: ${finishReason || 'UNKNOWN'}）${textNotes ? `：${textNotes.slice(0, 180)}` : ''}`,
        code: 'NO_IMAGE_RETURNED',
        blockReason,
        finishReason,
        model
      }, 502);
    }

    return jsonResponse({
      ok: true,
      model,
      aspectRatio,
      resolution: imageSize,
      backgroundMode,
      mimeType: generated.mimeType,
      imageBase64: generated.data,
      dataUrl: `data:${generated.mimeType};base64,${generated.data}`
    });
  } catch (err) {
    console.error('[ID CMF Studio netlify/functions/generate] Error:', err);
    return jsonResponse({
      error: `伺服器內部錯誤：${err?.message || String(err)}`,
      code: 'INTERNAL_ERROR'
    }, 500);
  }
};

export const config = {
  path: '/api/generate'
};
