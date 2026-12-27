# 我是哪一隻寶可夢？｜前端原始碼

[開啟測驗](https://pokemon-match-tw-1025.rexbeariu.chatgpt.site/) · 非官方趣味測驗 · v32

[介面與狀態規格](DESIGN.md) · [自動驗收](tests/README.md)

## 在電腦上執行

使用 Python 3，在終端機依序執行以下指令，再開啟 http://127.0.0.1:5190/ 。

```sh
git clone --single-branch https://github.com/RexBearIU/pokemon-match.git
cd pokemon-match
python -m http.server 5190 --bind 127.0.0.1
```

主分支包含網頁、角色圖庫和人物分割所需檔案。想直接雙擊開啟，請下載 [離線分支 ZIP](https://github.com/RexBearIU/pokemon-match/archive/refs/heads/offline.zip) 並解壓。該分支也附有 [建置腳本](https://github.com/RexBearIU/pokemon-match/tree/offline/scripts)。

## 選了照片，照片去哪裡？

- **可以不放照片。** 選檔、拖曳或貼上後，[裁切與分享程式](share.js) 在瀏覽器內讀取圖片。[人物分割](person.js) 下載模型與執行檔到裝置，[照片分析](vision.js) 和 [配對計分](index.html) 在本機執行。這版配對程式沒有將選取的照片傳到伺服器。
- **收藏可以只存結果。** [收藏程式](collection.js) 會另外詢問是否保存頭像。同意後會把 160 × 160 JPEG 縮圖存入此瀏覽器的 localStorage。取消收藏會移除對應縮圖。最近 10 筆紀錄不含照片。共用裝置請留意其他人也可能看到收藏。
- **分享前請看預覽。** 若分享卡含照片或 IG 帳號，接收者也能看到。下載、複製或分享後產生的副本不會跟著取消收藏而消失。
- 開站仍會向代管服務請求網頁、圖片與模型。[Service Worker](sw.js) 會快取部分資源。開啟外部連結也會連到其他網站。

## 如何自己確認

1. 用電腦瀏覽器開啟正式站，按 F12，切到 Network（網路），清空紀錄。
2. 用一張測試圖片執行裁切和配對。檢查所有請求的方法、網址與傳送內容。初次使用會看到 multi.bin 和 person.bin 等下載。
3. 在 Application → Local Storage 中查看 pm-log 和 pm-stars。收藏時同意儲存頭像才會新增 pm-photo- 開頭的縮圖。取消收藏後可再檢查一次。

## 版本核對

下載此儲存庫後，在目錄執行 `python verify.py`（Python 3.10 以上，僅使用標準函式庫）。工具會下載正式站的對應檔案並逐位元組比對，同時檢查兩個模型相關檔案的 SHA-256。首頁會另外顯示差異位置，方便檢查代管服務動態插入的 Cloudflare 驗證程式。任何差異都會回報。

這是 v32 的公開快照。整合的 30 筆網站歷史保留各次發布目錄內容及時間，已排除平台設定並改用隱私信箱，提交識別碼因而不同。比對工具涵蓋程式、樣式、網頁、授權文字、資訊清單與兩個二進位檔，不逐張下載圖庫。比對只能反映當下取得的內容，無法保證所有裝置或未來版本相同。這份公開資料供查閱，不代表第三方安全認證。

寶可夢相關名稱和形象屬於各權利人。資料來源包含 PokeAPI。MediaPipe 授權見 [授權文件](mediapipe-license.txt)。
