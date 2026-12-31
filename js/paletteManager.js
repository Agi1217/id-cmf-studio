/**
 * ID CMF Studio V4.1 — Palette Manager
 * - Pinned locked HP standard swatch library (8 core swatches)
 * - Built-in PANTONE Coated (C) lookup table with fuzzy matching
 * - Pure frontend SheetJS (.xlsx/.xls/.csv) & .json parsing
 * - Auto HEX reverse lookup from PANTONE; fallback #808080 with manual picker flag
 * - Multi-project tabs persisted in localStorage
 * - Standard Excel template export (.xlsx)
 */

const STORAGE_KEY_CUSTOM_TABS = 'id_cmf_studio_custom_palettes_v4';

export const HP_STANDARD_SWATCHES = [
  {
    code: 'HP Natural Silver',
    pantone: 'PANTONE 877 C',
    hex: '#C0C2C4',
    isMetallic: true,
    note: '經典自然銀（陽極/金屬漆）'
  },
  {
    code: 'HP Meteor Silver',
    pantone: 'PANTONE Cool Gray 6 C',
    hex: '#9EA2A5',
    isMetallic: true,
    note: '流星銀 / 商務銀灰'
  },
  {
    code: 'HP Dark Ash Silver',
    pantone: 'PANTONE 432 C',
    hex: '#3A4248',
    isMetallic: true,
    note: '深灰銀 / 商務旗艦灰'
  },
  {
    code: 'HP Nightfall Black',
    pantone: 'PANTONE 433 C',
    hex: '#1F2429',
    isMetallic: true,
    note: '夜幕黑（微金屬感）'
  },
  {
    code: 'HP Shadow Black',
    pantone: 'PANTONE Black 6 C',
    hex: '#141619',
    isMetallic: false,
    note: '暗影黑（電競機型常用）'
  },
  {
    code: 'HP Ceramic White',
    pantone: 'PANTONE Cool Gray 1 C',
    hex: '#EFEFED',
    isMetallic: false,
    note: '陶瓷白（霧面/半高光）'
  },
  {
    code: 'HP Warm Gold',
    pantone: 'PANTONE 871 C',
    hex: '#C2A878',
    isMetallic: true,
    note: '暖金 / 鑽切亮邊點綴'
  },
  {
    code: 'HP Mica Silver',
    pantone: 'PANTONE 429 C',
    hex: '#A5ACB0',
    isMetallic: true,
    note: '雲母銀（PCR/噴漆常用）'
  }
];

export const PANTONE_FAMILIES = [
  { id: 'all', label: '全部' },
  { id: 'neutral', label: '灰白中性' },
  { id: 'metallic', label: '黑與金屬' },
  { id: 'blue', label: '藍與青' },
  { id: 'warm', label: '紅橘黃' },
  { id: 'green_purple', label: '綠與紫' }
];

export const PANTONE_COATED_LIST = [
  // Neutrals — White & Cool Gray
  { pantone: 'PANTONE White', hex: '#F5F5F3', isMetallic: false, family: 'neutral', note: '純淨白' },
  { pantone: 'PANTONE 7499 C', hex: '#F1E6C8', isMetallic: false, family: 'neutral', note: '奶油米白' },
  { pantone: 'PANTONE Cool Gray 1 C', hex: '#EFEFED', isMetallic: false, family: 'neutral', note: '極淺冷灰 / 陶瓷白基準' },
  { pantone: 'PANTONE Cool Gray 2 C', hex: '#D0D0CE', isMetallic: false, family: 'neutral', note: '淺冷灰' },
  { pantone: 'PANTONE Cool Gray 3 C', hex: '#C8C9C7', isMetallic: false, family: 'neutral', note: '冷灰 3C' },
  { pantone: 'PANTONE Cool Gray 4 C', hex: '#BBBCBC', isMetallic: false, family: 'neutral', note: '冷灰 4C' },
  { pantone: 'PANTONE Cool Gray 5 C', hex: '#B1B3B3', isMetallic: false, family: 'neutral', note: '冷灰 5C' },
  { pantone: 'PANTONE Cool Gray 6 C', hex: '#9EA2A5', isMetallic: false, family: 'neutral', note: '冷灰 6C / 流星銀基準' },
  { pantone: 'PANTONE Cool Gray 7 C', hex: '#97999B', isMetallic: false, family: 'neutral', note: '冷灰 7C' },
  { pantone: 'PANTONE Cool Gray 8 C', hex: '#888B8D', isMetallic: false, family: 'neutral', note: '中冷灰 8C' },
  { pantone: 'PANTONE Cool Gray 9 C', hex: '#75787B', isMetallic: false, family: 'neutral', note: '深冷灰 9C' },
  { pantone: 'PANTONE Cool Gray 10 C', hex: '#63666A', isMetallic: false, family: 'neutral', note: '深冷灰 10C' },
  { pantone: 'PANTONE Cool Gray 11 C', hex: '#53565A', isMetallic: false, family: 'neutral', note: '極深冷灰 11C' },

  // Neutrals — Warm Gray
  { pantone: 'PANTONE Warm Gray 1 C', hex: '#D7D2CB', isMetallic: false, family: 'neutral', note: '極淺暖灰' },
  { pantone: 'PANTONE Warm Gray 2 C', hex: '#CBC4BC', isMetallic: false, family: 'neutral', note: '暖灰 2C' },
  { pantone: 'PANTONE Warm Gray 3 C', hex: '#BFB8AF', isMetallic: false, family: 'neutral', note: '暖灰 3C' },
  { pantone: 'PANTONE Warm Gray 4 C', hex: '#B6ADA5', isMetallic: false, family: 'neutral', note: '暖灰 4C' },
  { pantone: 'PANTONE Warm Gray 5 C', hex: '#ACA39A', isMetallic: false, family: 'neutral', note: '暖灰 5C' },
  { pantone: 'PANTONE Warm Gray 6 C', hex: '#A59C94', isMetallic: false, family: 'neutral', note: '暖灰 6C' },
  { pantone: 'PANTONE Warm Gray 7 C', hex: '#968C83', isMetallic: false, family: 'neutral', note: '暖灰 7C' },
  { pantone: 'PANTONE Warm Gray 8 C', hex: '#8C8279', isMetallic: false, family: 'neutral', note: '暖灰 8C' },
  { pantone: 'PANTONE Warm Gray 9 C', hex: '#83786F', isMetallic: false, family: 'neutral', note: '深暖灰 9C' },
  { pantone: 'PANTONE Warm Gray 10 C', hex: '#796E65', isMetallic: false, family: 'neutral', note: '深暖灰 10C' },
  { pantone: 'PANTONE Warm Gray 11 C', hex: '#6E6259', isMetallic: false, family: 'neutral', note: '極深暖灰 11C' },
  { pantone: 'PANTONE 7535 C', hex: '#B7B09C', isMetallic: false, family: 'neutral', note: '砂岩米灰' },
  { pantone: 'PANTONE 7540 C', hex: '#4B4F54', isMetallic: false, family: 'neutral', note: '石墨灰' },
  { pantone: 'PANTONE 7545 C', hex: '#425563', isMetallic: false, family: 'neutral', note: '鋼青灰' },
  { pantone: 'PANTONE 427 C', hex: '#D0D3D4', isMetallic: false, family: 'neutral', note: '冰銀灰' },
  { pantone: 'PANTONE 428 C', hex: '#C1C6C8', isMetallic: false, family: 'neutral', note: '淺霧銀' },
  { pantone: 'PANTONE 430 C', hex: '#7C878E', isMetallic: false, family: 'neutral', note: '藍灰' },
  { pantone: 'PANTONE 431 C', hex: '#5B6770', isMetallic: false, family: 'neutral', note: '鐵板灰' },

  // Industrial Blacks & Metallic Series
  { pantone: 'PANTONE 877 C', hex: '#C0C2C4', isMetallic: true, family: 'metallic', note: '標準金屬銀' },
  { pantone: 'PANTONE 429 C', hex: '#A5ACB0', isMetallic: true, family: 'metallic', note: '雲母銀灰' },
  { pantone: 'PANTONE 432 C', hex: '#3A4248', isMetallic: true, family: 'metallic', note: '深灰銀 / 旗艦灰' },
  { pantone: 'PANTONE 433 C', hex: '#1F2429', isMetallic: true, family: 'metallic', note: '夜幕黑 / 碳黑' },
  { pantone: 'PANTONE Black 6 C', hex: '#141619', isMetallic: false, family: 'metallic', note: '暗影黑 / 深邃黑' },
  { pantone: 'PANTONE Black C', hex: '#2D2926', isMetallic: false, family: 'metallic', note: '標準黑' },
  { pantone: 'PANTONE 10102 C', hex: '#908B82', isMetallic: true, family: 'metallic', note: '鈦金屬灰 Titanium' },
  { pantone: 'PANTONE 871 C', hex: '#C2A878', isMetallic: true, family: 'metallic', note: '暖金 / 陽極香檳金' },
  { pantone: 'PANTONE 872 C', hex: '#B0904F', isMetallic: true, family: 'metallic', note: '亮金金屬' },
  { pantone: 'PANTONE 873 C', hex: '#9E7E43', isMetallic: true, family: 'metallic', note: '古銅金' },
  { pantone: 'PANTONE 874 C', hex: '#8F6F3D', isMetallic: true, family: 'metallic', note: '深金銅' },
  { pantone: 'PANTONE 875 C', hex: '#8A5B3E', isMetallic: true, family: 'metallic', note: '赤銅色' },
  { pantone: 'PANTONE 876 C', hex: '#A46444', isMetallic: true, family: 'metallic', note: '玫瑰銅 / 銅金' },
  { pantone: 'PANTONE 10186 C', hex: '#C8A79D', isMetallic: true, family: 'metallic', note: '玫瑰金 Rose Gold' },

  // Blues & Cyans
  { pantone: 'PANTONE 290 C', hex: '#B9D9EB', isMetallic: false, family: 'blue', note: '冰霧藍' },
  { pantone: 'PANTONE 542 C', hex: '#7BAFD4', isMetallic: false, family: 'blue', note: '天空柔藍' },
  { pantone: 'PANTONE 2995 C', hex: '#00A9E0', isMetallic: false, family: 'blue', note: '科技青藍 / HP 藍' },
  { pantone: 'PANTONE 300 C', hex: '#005EB8', isMetallic: false, family: 'blue', note: '企業藍' },
  { pantone: 'PANTONE 7690 C', hex: '#0076A8', isMetallic: false, family: 'blue', note: '海洋藍' },
  { pantone: 'PANTONE 7546 C', hex: '#253746', isMetallic: false, family: 'blue', note: '深藍石板灰' },
  { pantone: 'PANTONE 289 C', hex: '#0C2340', isMetallic: false, family: 'blue', note: '午夜深藍' },
  { pantone: 'PANTONE 3145 C', hex: '#00778B', isMetallic: false, family: 'blue', note: '湖水青 / Teal' },
  { pantone: 'PANTONE 319 C', hex: '#2DCCD3', isMetallic: false, family: 'blue', note: '薄荷青' },

  // Warm Accents — Red, Orange, Yellow, Coral
  { pantone: 'PANTONE 186 C', hex: '#C8102E', isMetallic: false, family: 'warm', note: '電競紅 / OMEN 紅' },
  { pantone: 'PANTONE 187 C', hex: '#A6192E', isMetallic: false, family: 'warm', note: '深酒紅' },
  { pantone: 'PANTONE 7421 C', hex: '#651D32', isMetallic: false, family: 'warm', note: '勃根地紫紅' },
  { pantone: 'PANTONE 1788 C', hex: '#EE2737', isMetallic: false, family: 'warm', note: '亮朱紅' },
  { pantone: 'PANTONE 1645 C', hex: '#FF6A39', isMetallic: false, family: 'warm', note: '珊瑚橘 Coral' },
  { pantone: 'PANTONE 021 C', hex: '#FE5000', isMetallic: false, family: 'warm', note: '警示橘 / 亮橙' },
  { pantone: 'PANTONE 7578 C', hex: '#DC582A', isMetallic: false, family: 'warm', note: '陶土橘 Terracotta' },
  { pantone: 'PANTONE 109 C', hex: '#FFD100', isMetallic: false, family: 'warm', note: '工業黃' },
  { pantone: 'PANTONE 7502 C', hex: '#CEB888', isMetallic: false, family: 'warm', note: '沙金米' },
  { pantone: 'PANTONE 7521 C', hex: '#C9A89B', isMetallic: false, family: 'warm', note: '乾燥玫瑰粉' },

  // Greens & Purples
  { pantone: 'PANTONE 557 C', hex: '#94B2A2', isMetallic: false, family: 'green_purple', note: '鼠尾草綠 Sage' },
  { pantone: 'PANTONE 340 C', hex: '#00965E', isMetallic: false, family: 'green_purple', note: '環保綠 / 指示綠' },
  { pantone: 'PANTONE 3305 C', hex: '#004B3B', isMetallic: false, family: 'green_purple', note: '森林墨綠' },
  { pantone: 'PANTONE 5763 C', hex: '#646A46', isMetallic: false, family: 'green_purple', note: '軍橄欖綠 Olive' },
  { pantone: 'PANTONE 2655 C', hex: '#9678D3', isMetallic: false, family: 'green_purple', note: '薰衣草紫' },
  { pantone: 'PANTONE 2685 C', hex: '#330072', isMetallic: false, family: 'green_purple', note: '深靛紫' },
  { pantone: 'PANTONE 7652 C', hex: '#672146', isMetallic: false, family: 'green_purple', note: '梅果紫' }
];

function normalizePantoneKey(input) {
  return String(input || '')
    .toLowerCase()
    .replace(/pantone|pms|coated/g, '')
    .replace(/[^a-z0-9]/g, '')
    .replace(/^coolgray/, 'cg')
    .replace(/^warmgray/, 'wg')
    .replace(/^black(\d+)/, 'blk$1');
}

const PANTONE_LOOKUP_MAP = new Map();
for (const entry of PANTONE_COATED_LIST) {
  const key = normalizePantoneKey(entry.pantone);
  PANTONE_LOOKUP_MAP.set(key, entry);
  // Also allow lookup without trailing 'c'
  if (key.endsWith('c')) {
    PANTONE_LOOKUP_MAP.set(key.slice(0, -1), entry);
  }
}

/**
 * Fuzzy PANTONE Coated (C) reverse lookup -> HEX.
 * Returns { matched: boolean, hex: string, canonicalName: string, isMetallic?: boolean }
 */
export function lookupPantoneHex(pantoneInput) {
  const original = String(pantoneInput || '').trim();
  if (!original) {
    return { matched: false, hex: '#808080', canonicalName: '' };
  }

  const key = normalizePantoneKey(original);
  if (PANTONE_LOOKUP_MAP.has(key)) {
    const hit = PANTONE_LOOKUP_MAP.get(key);
    return { matched: true, hex: hit.hex, canonicalName: hit.pantone, isMetallic: hit.isMetallic };
  }

  // Try removing trailing c / adding trailing c
  const keyWithC = key.endsWith('c') ? key : `${key}c`;
  if (PANTONE_LOOKUP_MAP.has(keyWithC)) {
    const hit = PANTONE_LOOKUP_MAP.get(keyWithC);
    return { matched: true, hex: hit.hex, canonicalName: hit.pantone, isMetallic: hit.isMetallic };
  }

  // Partial substring fuzzy match
  for (const [mapKey, entry] of PANTONE_LOOKUP_MAP.entries()) {
    if (key.length >= 3 && (mapKey.includes(key) || key.includes(mapKey))) {
      return { matched: true, hex: entry.hex, canonicalName: entry.pantone, isMetallic: entry.isMetallic };
    }
  }

  return {
    matched: false,
    hex: '#808080',
    canonicalName: original
  };
}

function normalizeHex(raw) {
  const s = String(raw || '').trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(s)) return `#${s.toUpperCase()}`;
  if (/^[0-9a-fA-F]{3}$/.test(s)) {
    return `#${s[0]}${s[0]}${s[1]}${s[1]}${s[2]}${s[2]}`.toUpperCase();
  }
  return '';
}

function parseBoolMetallic(raw) {
  if (typeof raw === 'boolean') return raw;
  const s = String(raw || '').trim().toLowerCase();
  return ['true', 'yes', 'y', '1', '是', '金屬', '金屬色', 'metallic', 'metal'].includes(s);
}

function findColumnValue(rowObj, aliases) {
  const entries = Object.entries(rowObj);
  for (const [k, v] of entries) {
    const normK = String(k || '').trim().toLowerCase().replace(/[\s_-]+/g, '');
    if (aliases.includes(normK)) return v;
  }
  return '';
}

function normalizeImportedRows(rows) {
  const codeAliases = ['code', 'name', 'colorname', 'hpcode', '色名', '顏色名稱', '色票名稱', '編號', '代碼'];
  const pantoneAliases = ['pantone', 'pantonec', 'pantonecode', 'pms', '色碼', '色票編號', 'pantone色碼'];
  const hexAliases = ['hex', 'hexcode', 'rgb', '色號', '預覽色', '顏色', '色值'];
  const metallicAliases = ['ismetallic', 'metallic', 'metal', '金屬', '金屬感', '金屬色', '啟用金屬反光'];
  const noteAliases = ['note', 'memo', 'remark', 'application', '備註', '說明', '應用', '用途'];

  const swatches = [];
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const code = String(findColumnValue(row, codeAliases) || '').trim();
    const pantone = String(findColumnValue(row, pantoneAliases) || '').trim();
    const rawHex = findColumnValue(row, hexAliases);
    const rawMetal = findColumnValue(row, metallicAliases);
    const note = String(findColumnValue(row, noteAliases) || '').trim();

    if (!code && !pantone && !rawHex) continue;

    let hex = normalizeHex(rawHex);
    let needsManualHex = false;
    let isMetallic = parseBoolMetallic(rawMetal);
    let resolvedPantone = pantone;

    if (!hex && pantone) {
      const lookup = lookupPantoneHex(pantone);
      hex = lookup.hex;
      if (!lookup.matched) {
        needsManualHex = true;
      } else if (rawMetal === '' || rawMetal === undefined || rawMetal === null) {
        isMetallic = Boolean(lookup.isMetallic);
      }
    } else if (!hex) {
      hex = '#808080';
      needsManualHex = true;
    }

    swatches.push({
      code: code || pantone || hex,
      pantone: resolvedPantone || 'Custom Color',
      hex,
      isMetallic,
      note,
      needsManualHex
    });
  }
  return swatches;
}

/**
 * Pure frontend import for .xlsx, .xls, .csv (via SheetJS) and .json.
 */
export async function parsePaletteFile(file) {
  const filename = file.name || 'Imported_Palette';
  const tabName = filename.replace(/\.(xlsx|xls|csv|json)$/i, '').trim() || '專案色票';
  const ext = filename.split('.').pop().toLowerCase();

  let rawRows = [];
  if (ext === 'json') {
    const text = await file.text();
    const parsed = JSON.parse(text);
    rawRows = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.swatches) ? parsed.swatches : [parsed]);
  } else if (['xlsx', 'xls', 'csv'].includes(ext)) {
    if (!window.XLSX) {
      throw new Error('SheetJS (XLSX) 尚未載入，請確認網路連線或重新整理頁面。');
    }
    const buf = await file.arrayBuffer();
    const wb = window.XLSX.read(buf, { type: 'array' });
    const firstSheetName = wb.SheetNames[0];
    const sheet = wb.Sheets[firstSheetName];
    rawRows = window.XLSX.utils.sheet_to_json(sheet, { defval: '' });
  } else {
    throw new Error(`不支援的檔案格式：.${ext}（請使用 .xlsx、.xls、.csv 或 .json）`);
  }

  const swatches = normalizeImportedRows(rawRows);
  if (swatches.length === 0) {
    throw new Error('檔案中找不到有效色票列，請確認第一列標題包含 Code / PANTONE / HEX / isMetallic / Note。');
  }

  return {
    id: `proj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: tabName,
    sourceFile: filename,
    importedAt: new Date().toISOString(),
    locked: false,
    swatches
  };
}

export function loadCustomPaletteTabs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_CUSTOM_TABS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomPaletteTabs(tabs) {
  try {
    localStorage.setItem(STORAGE_KEY_CUSTOM_TABS, JSON.stringify(tabs));
  } catch (err) {
    console.warn('無法儲存色票分頁至 localStorage：', err);
  }
}

/**
 * Generates and downloads a standard Excel CMF palette template (.xlsx).
 */
export function exportExcelTemplate() {
  if (!window.XLSX) {
    throw new Error('SheetJS (XLSX) 尚未載入，無法匯出範本。');
  }
  const rows = [
    {
      Code: 'HP OmniBook Natural Silver',
      PANTONE: 'PANTONE 877 C',
      HEX: '#C0C2C4',
      isMetallic: 'TRUE',
      Note: 'A件上蓋陽極噴砂鋁合金'
    },
    {
      Code: 'OmniBook Warm Gold Chamfer',
      PANTONE: 'PANTONE 871 C',
      HEX: '',
      isMetallic: 'YES',
      Note: 'HEX 留空示範：匯入時自動反查 PANTONE 表'
    },
    {
      Code: 'Recycled Dark Ash',
      PANTONE: 'PANTONE 432 C',
      HEX: '#3A4248',
      isMetallic: '是',
      Note: 'D件 PCR 霧面咬花'
    },
    {
      Code: 'Gaming Red Accent',
      PANTONE: 'PANTONE 186 C',
      HEX: '',
      isMetallic: 'FALSE',
      Note: '電競紅點綴噴漆'
    },
    {
      Code: 'Custom Cold Shade Demo',
      PANTONE: 'PANTONE 9999 C',
      HEX: '',
      isMetallic: 'FALSE',
      Note: '冷門未收錄色碼：顯示 #808080 與手動調色盤'
    }
  ];

  const ws = window.XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 28 },
    { wch: 20 },
    { wch: 12 },
    { wch: 12 },
    { wch: 36 }
  ];
  const wb = window.XLSX.utils.book_new();
  window.XLSX.utils.book_append_sheet(wb, ws, 'CMF_Palette');
  window.XLSX.writeFile(wb, 'ID_CMF_Studio_Palette_Template.xlsx');
}
