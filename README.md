# 離線版與建置腳本

[正式網站](https://pokemon-match-tw-1025.rexbeariu.chatgpt.site/) · [回到網站原始碼](https://github.com/RexBearIU/pokemon-match)

下載並解壓此分支，直接用瀏覽器開啟 index.html。請保留同層的 PNG 圖庫、內嵌模型與分享檔。瀏覽器可能限制本機檔案的剪貼簿、分享或儲存權限。

scripts/ 保存資料、圖片、型態和特徵的產生腳本。使用測驗不需要執行腳本。部分腳本會連線下載資料、改寫現有檔案或依賴特定目錄結構，請先在副本檢查。convert-variants.py 的輸出路徑為 site-match/dist，需另備該路徑下的 home 和 art 資料夾。

非官方趣味測驗。資料來源包含 PokeAPI 和 PokeAPI/sprites。角色與圖像屬於各權利人。MediaPipe 授權見 mediapipe-license.txt。

## v58 離線版

保留 PNG 圖庫與 62 項影像特徵。同步 Mega 風格評分、超極巨化門檻和自動配色條件。網站版另有新版人物分析、局部圖案及道具比對，兩版排名可能不同。詳見 [設計文件](DESIGN.md)。

## 本機驗收

一般使用不需要安裝套件。開發測試使用 Node.js 22 以上與 Chrome。在離線版根目錄執行以下指令。

```sh
npm install --no-save --package-lock=false @playwright/test@1.62.1
node smoke.cjs
```

測試會從本機檔案開啟網頁，攔截外部請求，檢查三種型態篩選與三種配色的九種組合、分數和前五名物種唯一性。
