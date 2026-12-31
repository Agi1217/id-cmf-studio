/**
 * ID CMF Studio V4.1 — CMF Library, Team Presets & Structured Prompt Engine
 * - 9 industrial CMF materials with optical defaults
 * - Team presets for rapid commercial / gaming laptop styling
 * - Structured English prompts with strict geometry lock & aspect-ratio framing lock
 */

export const MATERIALS = [
  {
    id: 'sandblasted_alu',
    index: 1,
    zhName: '陽極噴砂鋁合金',
    shortName: '陽極噴砂',
    enName: 'Anodized Sandblasted Aluminum',
    thumbClass: 'mat-thumb-sandblasted',
    isMetallicDefault: true,
    defaults: { roughness: 0.35, specular: 0.55, anisotropy: 0.10 },
    desc: 'Fine #180–#220 zirconia bead-blasted matte anodized aluminum alloy with soft micro-grain metallic sheen'
  },
  {
    id: 'brushed_metal',
    index: 2,
    zhName: '金屬陽極髮絲處理',
    shortName: '金屬陽極髮絲',
    enName: 'Anodized Brushed Hairline Metal',
    thumbClass: 'mat-thumb-brushed',
    isMetallicDefault: true,
    defaults: { roughness: 0.28, specular: 0.72, anisotropy: 0.85 },
    desc: 'Linear fine brushed hairline anodized metal with crisp directional anisotropic highlights along the main edge'
  },
  {
    id: 'cnc_chamfer',
    index: 3,
    zhName: 'CNC 鑽切亮邊',
    shortName: 'CNC 亮邊',
    enName: 'CNC Diamond-Cut Chamfer',
    thumbClass: 'mat-thumb-cnc',
    isMetallicDefault: true,
    defaults: { roughness: 0.06, specular: 0.98, anisotropy: 0.30 },
    desc: 'Razor-sharp precision CNC diamond-cut chamfer bevel catching crisp high-contrast specular rim highlights'
  },
  {
    id: 'mirror_stainless',
    index: 4,
    zhName: '不鏽鋼亮面金屬感',
    shortName: '不鏽鋼亮面',
    enName: 'Mirror-Polished Stainless Steel',
    thumbClass: 'mat-thumb-stainless',
    isMetallicDefault: true,
    defaults: { roughness: 0.04, specular: 1.00, anisotropy: 0.05 },
    desc: 'Optical mirror-polished PVD stainless steel with ultra-sharp studio softbox reflections and zero haze'
  },
  {
    id: 'pcr_plastic',
    index: 5,
    zhName: 'PCR 再生塑料',
    shortName: 'PCR 塑料',
    enName: 'PCR Recycled Plastic',
    thumbClass: 'mat-thumb-pcr',
    isMetallicDefault: false,
    hasFinish: true,
    defaults: { roughness: 0.62, specular: 0.30, anisotropy: 0.00 },
    desc: 'Post-consumer recycled engineering polymer with subtle micro-fleck surface character'
  },
  {
    id: 'vdi_texture',
    index: 6,
    zhName: '咬花紋理塑料',
    shortName: '咬花紋理 VDI',
    enName: 'Mold Texture VDI / MT Plastic',
    thumbClass: 'mat-thumb-vdi',
    isMetallicDefault: false,
    defaults: { roughness: 0.78, specular: 0.22, anisotropy: 0.00 },
    desc: 'Fine injection-molded VDI 21 / MT-11010 matte grain textured polycarbonate-ABS housing with anti-fingerprint diffusion'
  },
  {
    id: 'spray_paint',
    index: 7,
    zhName: '彩色噴漆',
    shortName: '彩色噴漆',
    enName: 'Spray Paint',
    thumbClass: 'mat-thumb-spray',
    isMetallicDefault: false,
    hasFinish: true,
    hasPantoneInput: true,
    defaults: { roughness: 0.45, specular: 0.50, anisotropy: 0.00 },
    desc: 'Precision automotive-grade PU spray coating with uniform pigment coverage and controlled clearcoat response'
  },
  {
    id: 'pmma_lightguide',
    index: 8,
    zhName: 'PMMA 透明導光',
    shortName: 'PMMA 透明導光',
    enName: 'Transparent PMMA Light Guide',
    thumbClass: 'mat-thumb-pmma',
    isMetallicDefault: false,
    defaults: { roughness: 0.08, specular: 0.92, anisotropy: 0.00 },
    desc: 'Crystal-clear optical-grade PMMA acrylic light guide with subtle internal refraction and crisp glossy edges'
  },
  {
    id: 'leather_fabric',
    index: 9,
    zhName: '皮革 / 編織布料',
    shortName: '皮革 / 布料',
    enName: 'Fine Leather / Woven Fabric',
    thumbClass: 'mat-thumb-leather',
    isMetallicDefault: false,
    defaults: { roughness: 0.82, specular: 0.15, anisotropy: 0.25 },
    desc: 'Tactile fine-grain leather or precision tightly woven acoustic fabric wrap with soft micro-shadowing'
  }
];

export const MATERIAL_MAP = Object.fromEntries(MATERIALS.map((m) => [m.id, m]));

export function getMaterialById(id) {
  return MATERIAL_MAP[id] || MATERIALS[0];
}

export const TEAM_PRESETS = [
  {
    id: 'hp_commercial_silver_gold',
    label: 'HP 商務自然銀＋暖金亮邊',
    badge: 'Commercial',
    desc: '自然銀噴砂上蓋 + 暖金鑽切亮邊 + 深灰銀底殼 + 暗影黑鍵盤',
    rules: [
      { match: 'lid', colorName: 'HP Natural Silver', pantone: 'PANTONE 877 C', colorHex: '#C0C2C4', isMetallic: true, materialId: 'sandblasted_alu', finish: 'matte', roughness: 0.34, specular: 0.58, anisotropy: 0.10 },
      { match: 'cnc', colorName: 'HP Warm Gold', pantone: 'PANTONE 871 C', colorHex: '#C2A878', isMetallic: true, materialId: 'cnc_chamfer', finish: 'glossy', roughness: 0.06, specular: 0.98, anisotropy: 0.30 },
      { match: 'base', colorName: 'HP Dark Ash Silver', pantone: 'PANTONE 432 C', colorHex: '#3A4248', isMetallic: true, materialId: 'sandblasted_alu', finish: 'matte', roughness: 0.42, specular: 0.50, anisotropy: 0.10 },
      { match: 'kb', colorName: 'HP Shadow Black', pantone: 'PANTONE Black 6 C', colorHex: '#141619', isMetallic: false, materialId: 'vdi_texture', finish: 'matte', roughness: 0.72, specular: 0.22, anisotropy: 0.00 }
    ]
  },
  {
    id: 'omen_gaming_shadow_red',
    label: 'OMEN 電競暗影黑＋電競紅',
    badge: 'Gaming',
    desc: '暗影黑咬花機身 + 電競紅 186 C 亮邊 + 霧面黑鍵盤',
    rules: [
      { match: 'lid', colorName: 'HP Shadow Black', pantone: 'PANTONE Black 6 C', colorHex: '#141619', isMetallic: false, materialId: 'pcr_plastic', finish: 'matte', roughness: 0.58, specular: 0.32, anisotropy: 0.00 },
      { match: 'cnc', colorName: 'OMEN Gaming Red', pantone: 'PANTONE 186 C', colorHex: '#C8102E', isMetallic: false, materialId: 'spray_paint', finish: 'glossy', roughness: 0.16, specular: 0.85, anisotropy: 0.00 },
      { match: 'base', colorName: 'HP Nightfall Black', pantone: 'PANTONE 433 C', colorHex: '#1F2429', isMetallic: true, materialId: 'vdi_texture', finish: 'matte', roughness: 0.76, specular: 0.24, anisotropy: 0.00 },
      { match: 'kb', colorName: 'HP Shadow Black', pantone: 'PANTONE Black 6 C', colorHex: '#141619', isMetallic: false, materialId: 'spray_paint', finish: 'matte', roughness: 0.66, specular: 0.25, anisotropy: 0.00 }
    ]
  },
  {
    id: 'flagship_nightfall_mirror',
    label: '旗艦夜幕黑＋鏡面不鏽鋼',
    badge: 'Flagship',
    desc: '夜幕黑陽極髮絲 + 鏡面不鏽鋼亮邊 + 深灰銀底殼',
    rules: [
      { match: 'lid', colorName: 'HP Nightfall Black', pantone: 'PANTONE 433 C', colorHex: '#1F2429', isMetallic: true, materialId: 'brushed_metal', finish: 'matte', roughness: 0.28, specular: 0.72, anisotropy: 0.88 },
      { match: 'cnc', colorName: 'Mirror Steel', pantone: 'PANTONE 877 C', colorHex: '#D8DDE2', isMetallic: true, materialId: 'mirror_stainless', finish: 'glossy', roughness: 0.04, specular: 1.00, anisotropy: 0.05 },
      { match: 'base', colorName: 'HP Dark Ash Silver', pantone: 'PANTONE 432 C', colorHex: '#3A4248', isMetallic: true, materialId: 'sandblasted_alu', finish: 'matte', roughness: 0.38, specular: 0.56, anisotropy: 0.12 },
      { match: 'kb', colorName: 'HP Shadow Black', pantone: 'PANTONE Black 6 C', colorHex: '#141619', isMetallic: false, materialId: 'vdi_texture', finish: 'matte', roughness: 0.74, specular: 0.20, anisotropy: 0.00 }
    ]
  },
  {
    id: 'eco_ceramic_white_mica',
    label: '環保陶瓷白＋PCR 雲母銀',
    badge: 'Eco',
    desc: '陶瓷白霧面噴漆 + PCR 雲母銀底殼 + 自然銀亮邊',
    rules: [
      { match: 'lid', colorName: 'HP Ceramic White', pantone: 'PANTONE Cool Gray 1 C', colorHex: '#EFEFED', isMetallic: false, materialId: 'spray_paint', finish: 'matte', roughness: 0.50, specular: 0.38, anisotropy: 0.00 },
      { match: 'cnc', colorName: 'HP Natural Silver', pantone: 'PANTONE 877 C', colorHex: '#C0C2C4', isMetallic: true, materialId: 'cnc_chamfer', finish: 'glossy', roughness: 0.06, specular: 0.96, anisotropy: 0.30 },
      { match: 'base', colorName: 'HP Mica Silver', pantone: 'PANTONE 429 C', colorHex: '#A5ACB0', isMetallic: true, materialId: 'pcr_plastic', finish: 'matte', roughness: 0.62, specular: 0.30, anisotropy: 0.00 },
      { match: 'kb', colorName: 'HP Meteor Silver', pantone: 'PANTONE Cool Gray 6 C', colorHex: '#9EA2A5', isMetallic: false, materialId: 'vdi_texture', finish: 'matte', roughness: 0.75, specular: 0.20, anisotropy: 0.00 }
    ]
  }
];

function formatPartSpecLine(part, idx) {
  const mat = getMaterialById(part.materialId);
  const finishText = mat.hasFinish
    ? (part.finish === 'glossy' ? 'Glossy High-Gloss finish' : 'Matte Low-Glare finish')
    : 'Standard industrial finish';
  const metalText = part.isMetallic ? 'Metallic alloy sheen' : 'Non-metallic dielectric surface';

  return (
    `- Part ${idx + 1} [Color ID ${part.idHex}] -> "${part.name}":\n` +
    `  • Surface Craft / Texture (from Material Menu): ${mat.enName} (${finishText}; ${mat.desc}).\n` +
    `  • Target Color (from PANTONE Picker): ${part.pantone || part.colorName || 'Custom'} (target sRGB ${part.colorHex}, ${metalText}).\n` +
    `  • Optical Parameters: Roughness=${Number(part.roughness).toFixed(2)}, Specular=${Number(part.specular).toFixed(2)}, Anisotropy=${Number(part.anisotropy).toFixed(2)}.`
  );
}

/**
 * Full-image photorealistic CMF rendering prompt.
 * Hard-locked for BOTH Gemini REST API and Gemini Web (Nano Banana) to strictly preserve
 * 100% of Clay camera angle, subject scale, framing, and every micro-detail with zero alteration.
 */
export function buildFullRenderPrompt({ parts, aspectRatio, backgroundMode = 'studio', resolution = '2K' }) {
  const hardLockHeader =
    `[CRITICAL HARD CONSTRAINT — 100% PIXEL-LOCKED CAD GEOMETRY, CAMERA, SCALE & DETAILS]\n` +
    `Output aspect ratio strictly locked to ${aspectRatio}. Maintain the exact framing, subject scale, margins, and camera perspective of the Clay reference image with zero cropping, padding distortion, or geometry stretching. ` +
    `Strictly preserve 100% of the exact 3D geometry, silhouette, fillets, parting lines, and ventilation ports. ` +
    `Map each exact solid color region from the Color ID mask to its assigned industrial CMF material, PANTONE Coated color, roughness, specular, and anisotropy values. ` +
    `Render crisp, razor-sharp CNC diamond-cut chamfer highlights where assigned. Studio softbox product photography lighting.`;

  const imageRoles =
    `REFERENCE IMAGE ROLES (FOLLOW EXACT ORDER):\n` +
    `- Image 1 (Clay Pass — MASTER GEOMETRY & CAMERA TEMPLATE): The output MUST overlay 1:1 pixel-for-pixel onto Image 1. Lock its EXACT camera angle, elevation, azimuth, focal length, vanishing points, hinge opening angle, product position, bounding box size, and outer canvas margins.\n` +
    `- Image 2 (Color ID Map — FLAT SEGMENTATION MASK ONLY): Defines which region receives which CMF material and PANTONE color. Never copy the raw red/green/blue/yellow/cyan/magenta mask hues into the rendered image.`;

  const detailLock =
    `MANDATORY MICRO-DETAIL PRESERVATION (ZERO REDESIGN, ZERO SIMPLIFICATION):\n` +
    `Preserve every single physical detail visible in Image 1 without adding, deleting, moving, merging, or resizing anything:\n` +
    `- Exact silhouette contour, overall proportions, thickness ratios, and hinge opening angle\n` +
    `- Exact corner radii, edge fillets, CNC chamfer bevel widths, and step heights\n` +
    `- Exact parting lines, split seams, recessed wells, and tolerance gaps\n` +
    `- Exact keyboard key count, keycap layout, row spacing, and trackpad outline\n` +
    `- Exact I/O port shapes, counts, and positions (USB-C, HDMI, audio jack, vents, speaker grilles, camera/sensor holes, screw bosses, feet)`;

  const partLines = parts.length > 0
    ? parts.map((p, i) => formatPartSpecLine(p, i)).join('\n')
    : '- Apply neutral anodized natural silver (PANTONE 877 C, #C0C2C4) industrial aluminum finish across the main chassis.';

  const bgInstruction = backgroundMode === 'transparent'
    ? 'BACKGROUND: Completely isolated product cutout on a pure transparent PNG background (alpha channel = 0). No studio floor, no walls, no colored backdrop, clean razor-sharp anti-aliased silhouette edges matching Image 1 identically.'
    : 'BACKGROUND: Clean seamless pure white infinity studio cyclorama (#FFFFFF) with a subtle, physically grounded soft ambient occlusion contact shadow beneath the product base. No distracting props.';

  const lightingLine =
    `RENDERING QUALITY: ${resolution} KeyShot-grade photorealistic industrial design product photography. ` +
    `Apply realistic studio softbox reflections, crisp edge specular roll-off, physically accurate micro-surface grain/brushing, and natural ambient occlusion crevices directly onto the locked Clay geometry.`;

  const hardNegatives =
    `HARD NEGATIVE — STRICTLY FORBIDDEN (DO NOT):\n` +
    `- DO NOT rotate, orbit, tilt, pan, zoom in, zoom out, crop, expand, or change the camera angle or focal length from Image 1.\n` +
    `- DO NOT change product scale, aspect ratio, position in frame, margin padding, or hinge opening angle.\n` +
    `- DO NOT invent, remove, move, or redesign ANY port, vent, screw, seam, keycap, bezel, chamfer, fillet, button, or panel.\n` +
    `- DO NOT hallucinate logos, brand emblems, stickers, text labels, watermarks, or glowing UI graphics.\n` +
    `- DO NOT bleed raw Color ID flat mask colors (#FF0000, #00FF00, #0000FF, #FFFF00, #00FFFF, #FF00FF) into the final render.\n` +
    `- Treat this strictly as a photorealistic material/relighting pass over a frozen 3D CAD Clay render — ZERO creative reinterpretation of the industrial design.`;

  return [
    hardLockHeader,
    imageRoles,
    detailLock,
    `EXACT CMF PART MAPPING (APPLY COLOR & MATERIAL SEPARATELY AS LISTED):\n${partLines}`,
    bgInstruction,
    lightingLine,
    hardNegatives
  ].join('\n\n');
}

/**
 * Local inpainting edit prompt strictly constrained to the WHITE (#FFFFFF) mask region.
 */
export function buildLocalEditPrompt({ targetPart, allParts, aspectRatio, backgroundMode = 'studio' }) {
  const mat = getMaterialById(targetPart.materialId);
  const finishText = mat.hasFinish
    ? (targetPart.finish === 'glossy' ? 'Glossy High-Gloss finish' : 'Matte Low-Glare finish')
    : 'Standard industrial finish';
  const metalText = targetPart.isMetallic ? 'Metallic alloy sheen' : 'Non-metallic dielectric surface';

  return [
    `[CRITICAL HARD CONSTRAINT — LOCAL MASKED CMF UPDATE, 100% PIXEL-LOCKED GEOMETRY & CAMERA]`,
    `Output aspect ratio strictly locked to ${aspectRatio}. Maintain exact 1:1 pixel alignment, framing, subject scale, margins, camera angle, focal length, vanishing points, and background of Reference Image 3 (Previous Approved Render) and Reference Image 1 (Clay Pass) with zero cropping, shifting, tilting, zooming, or geometry stretching.`,
    `EDIT SCOPE: Modify ONLY the pixels where Reference Image 4 (Binary Edit Mask) is pure WHITE (#FFFFFF). Preserve 100% of every BLACK (#000000) pixel identically from Reference Image 3, including lighting, reflections, neighboring parts, shadows, and background.`,
    `UPDATED CMF SPECIFICATION FOR THE WHITE MASK REGION ("${targetPart.name}", Color ID ${targetPart.idHex}):\n` +
    `- Surface Craft / Texture: ${mat.enName} (${finishText}; ${mat.desc})\n` +
    `- Target Color (PANTONE): ${targetPart.pantone || targetPart.colorName} (target sRGB ${targetPart.colorHex}, ${metalText})\n` +
    `- Optical Parameters: Roughness=${Number(targetPart.roughness).toFixed(2)}, Specular=${Number(targetPart.specular).toFixed(2)}, Anisotropy=${Number(targetPart.anisotropy).toFixed(2)}`,
    backgroundMode === 'transparent'
      ? 'Preserve the exact transparent PNG alpha channel background around the product.'
      : 'Preserve the exact seamless pure white studio sweep and contact shadows outside the white mask.',
    `HARD NEGATIVE — STRICTLY FORBIDDEN:\n` +
    `- DO NOT move, resize, rotate, zoom, crop, or re-frame the product or change camera angle by even 1 pixel.\n` +
    `- DO NOT alter any geometry, fillet, chamfer, parting line, seam, keycap, vent, port, cutout, or neighboring part outside the WHITE mask.\n` +
    `- DO NOT leak mask colors or invent logos, stickers, buttons, text, or watermarks.`
  ].join('\n\n');
}
