# 自動驗收

在此資料夾使用 Node.js 22 以上、Chrome、Python 3 執行。首次使用先執行 `npm ci`，日後只要 `npm test`。測試會啟動本機伺服器並以隔離的瀏覽器環境執行，預設不截圖、不錄影、不記錄 trace。分享 API 由測試攔截，不會真的發文。

- 只測某項可用 `npm test -- -g "independent trainers"`。
- 若使用 Playwright 管理的 Chromium，請先執行 `npx playwright install chromium`，再設定環境變數 MATCH_BROWSER 為 chromium。
- MATCH_ROOT 指向其他靜態網站根目錄，相對位置從 tests 起算。MATCH_URL 可用來測已啟動的網站，檔案完整性檢查仍使用本機目錄。請勿指定不信任的來源。
- 一般測試使用網站圖示、合成遮罩與實際的人物模型。額外的真人測試需將 MATCH_PORTRAIT 指向有權使用、看得到頭髮和上衣的單人直式測試照，限本機，沒有提供就略過。請將照片放在公開目錄以外。該測試量的是兩側新增純色色塊佔遮罩的比例，不是全圖準確率。
- 疑難排解請先看失敗訊息與瀏覽器錯誤。調試用 trace 或截圖可能含照片，請勿上傳。瀏覽器測試預設停用 Service Worker，發版後另驗快取版本與靜態檔案。
