# ID CMF Studio V4.1

工業設計 AI CMF 擬真渲染工作站 — 將 PTC Creo 匯出的「灰模光影圖 (Clay)」與「無反光純色分件圖 (Color ID)」透過 Gemini 圖像生成 API 精準轉換為具備真實物理光影、100% 幾何零變形的 1K / 2K / 4K 產品渲染圖。

## 線上立即體驗
- **GitHub Pages（前端完整工作站）**：`https://agi1217.github.io/id-cmf-studio/`
  - 免安裝即可使用「載入範例檔 (Demo)」、雙圖驗證與自動補邊、自動拆件與手動吸色管、9 大材質庫、HP / PANTONE C / Excel 色票匯入、底部 CMF 規格標籤列合成與 JSZip 打包。
  - 在 GitHub Pages 上若要實際執行 AI 渲染，請於右上角 **「API 與品牌設定」** 切換為 **「個人直連模式」** 並填入您的 Gemini API Key（金鑰僅儲存於您的瀏覽器本機 `localStorage`）。

## 一鍵部署至 Vercel（啟用團隊共用 `/api/generate` 代理）
[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/Agi1217/id-cmf-studio&env=GEMINI_API_KEY,TEAM_ACCESS_CODE)

部署後請於 Vercel Dashboard → **Settings → Environment Variables** 設定：
- `GEMINI_API_KEY`：團隊共用 Gemini API 金鑰
- `TEAM_ACCESS_CODE`：團隊通行碼（設定後未填或錯誤將回傳 `401`）

## 主要檔案結構
- `index.html`：工作站介面（頂部列＋三欄一底）
- `css/style.css`：深色專業主題、9 大材質微距縮圖、`.swatch-metallic` 金屬漸層、Before/After 滑桿
- `js/app.js`：全域狀態管理與 UI 事件控制
- `js/colorIdEngine.js`：雙圖防呆比對、14 組比例偵測、自動補邊、自動分件、吸色管、二值遮罩與 `< 3.5 MB` 傳輸壓縮引擎
- `js/paletteManager.js`：HP 8 色置頂標準色票、PANTONE Coated (C) 對照表、SheetJS 匯入與 Excel 範本匯出
- `js/promptBuilder.js`：9 大 CMF 材質與結構化幾何鎖定提示詞引擎
- `js/canvasExporter.js`：離屏 Canvas 底部 CMF 規格標籤列合成與 JSZip 批次打包
- `api/generate.js` & `vercel.json`：Vercel Serverless Function 代理（`maxDuration: 300`）
- `netlify/functions/generate.mjs` & `netlify.toml`：Netlify Functions 相容代理
