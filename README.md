# 離線版與建置腳本

[正式網站](https://pokemon-match-tw-1025.rexbeariu.chatgpt.site/) · [回到網站原始碼](https://github.com/RexBearIU/pokemon-match)

下載並解壓此分支，直接用瀏覽器開啟 index.html。請保留同層的 PNG 圖庫、內嵌模型與分享檔。瀏覽器可能限制本機檔案的剪貼簿、分享或儲存權限。

scripts/ 保存資料、圖片、型態和特徵的產生腳本。使用測驗不需要執行腳本。部分腳本會連線下載資料、改寫現有檔案或依賴特定目錄結構，請先在副本檢查。convert-variants.py 的輸出路徑為 site-match/dist，需另備該路徑下的 home 和 art 資料夾。

非官方趣味測驗。資料來源包含 PokeAPI 和 PokeAPI/sprites。角色與圖像屬於各權利人。MediaPipe 授權見 mediapipe-license.txt。
