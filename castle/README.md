# 午夜鬼堡：interactive 主控（框架 v1）

整場演出的「大腦」：照劇本計時、收觀眾手機投票、判定對錯，並用 OSC 叫另外三台電腦做事。
這一版的**架構和流程是完整的**，聲音和畫面都是佔位：錄音和美術做好之後換檔就好，程式不用改。

## 架構

```
觀眾手機 ──WebSocket──┐
                      ▼
          interactive 電腦：node server/main.js
          ┌──────────────────────────────────────┐
          │ engine  流程（短片→屋主→三個房間→鐘樓→結局）│
          │   │                                    │
          │   ▼                                    │
          │ bus  指令匯流排：同一個指令翻成各台的 OSC  │
          └──┬─────────┬──────────┬──────────┬────┘
             │OSC      │OSC       │OSC       │WebSocket
             ▼         ▼          ▼          ▼
        sound（Mac）  wall       floor     網頁模擬器 /sim
        Pure Data    Arena      Arena     （排練、開發用）
        （QLab 選用）
```

- **內容只有一個來源**：`show/content.js`（台詞、音效、房間、Arena 圖層對照）。文件和佔位音檔都從它產生。
- **流程**：`server/engine.js`。每一段是「第幾秒做什麼」；段落結束時才定案投票結果，所以操作台按「跳過」也不會壞。
- **翻譯層**：`server/bus.js`。流程只說「播這個聲音、換這個畫面」，這裡負責翻成 PD／QLab／Arena 的 OSC，同時送給模擬器。
- **設定**：`config.json`。四台電腦的 IP、要不要送、Arena 的 OSC 位址模板。

## 流程（2026-12-11 依隊友建議改版）

開場短片（多年前的火、鐘、「全員撤離」、今晚的電話）→ 屋主登場講規則 → 走到大廳 → 大廳 → 走到地窖 → 地窖 → 走到禮拜堂 → 禮拜堂 → 鐘樓 → 結局。約 7 分 12 秒。

- 不選門，房間順序固定。
- 地窖改成左右兩面牆都在敲：左邊是 SOS，右邊是屋主假扮的亂敲。
- 鐘樓窗外：開場和揭曉時是夜空，好結局變黎明，壞結局變失火。
- 敘事者是屋主（美術設定裡「把古堡復原、掩蓋秘密的人」），全程只有聲音。

## 美術

美術原檔放在 `../美術素材/art/`（從雲端下載，不要改）。美術更新後跑：

```
npm run art
```

會產生 `art/arena/<clip>.png`（2048，給 Arena）和 `web/img/<clip>.webp`（給模擬器）：
- 地窖右牆是左牆翻轉
- 鐘塔背景的洋紅窗戶已去背
- 三個符號各有對、錯、未揭曉三種
- clip 名稱對照 `docs/Arena圖層表.md`

牆面是 1.1:1，圖放中間，上方 1/3 是字幕區。

## 怎麼跑

需要 Node.js 18 以上。第一次先裝套件：

```
cd castle
npm install
npm start              # 正常速度
npm run rehearse       # 4 倍速排練（Windows、macOS、Linux 都可以）
```

然後打開：

| 網址 | 誰用 |
|---|---|
| `http://localhost:8080/control` | 操作台：開始、跳過、緊急停止、重送狀態、接續上次進度、指定投票結果、看 log、單獨測試聲音 |
| `http://localhost:8080/sim` | 模擬器：牆面、地板、手機會看到什麼；按「開啟聲音」用耳機聽環繞模擬 |
| `http://<這台電腦的 IP>:8080/` | 觀眾手機（操作台上有 QR code） |
| `http://<這台電腦的 IP>:8080/speakers` | 喇叭對位：在場地中間用手機一顆一顆聽、點方向，存檔直接送到 Pd |

要聽 PD 的版本：用 Pure Data（0.51 以上）打開 `pd/castle.pd`，它會自己開 DSP、聽 UDP 9000。`config.json` 的 pd 預設就是開的。

## 現場出狀況時

| 狀況 | 按什麼 |
|---|---|
| Arena 或 PD 比 interactive 晚開、中途重開 | 操作台「⟳ 重送狀態」：目前的畫面、地板、底噪全部重送一次（OSC 輸出勾選打開時也會自動重送那一台） |
| interactive 當掉、重開 | 重開後操作台會出現「↪ 接續上次進度」：從存檔接到下一扇門（房間做到一半的那間會重來） |
| 要立刻停 | 「■ 緊急停止」：全黑、全部聲音停、手機回待機 |
| 手機斷線 | 手機會自己重連，並補上目前的投票（包含自己投過的那格） |

每次演出的 log 都會寫進 `logs/show-日期.log`，事後可以查。

## 檔案

| 路徑 | 內容 |
|---|---|
| `show/content.js` | **整場內容**：台詞、音效、房間設定、Arena 圖層 |
| `server/` | main（網頁＋連線）、engine（流程）、bus（翻譯成 OSC）、hub（連線管理）、osc（OSC 編碼） |
| `web/` | phone（觀眾手機）、control（操作台）、sim（模擬器）、speakers（喇叭對位）；`img/` 是模擬器用的美術圖 |
| `art/` | `arena/` 給 wall 的 Arena、`floor/` 給 floor 的 Arena（`tools/prepare_art.py` 產生） |
| `pd/` | castle.pd 主 patch、castle-voice（播放聲道）、castle-out（分給各喇叭＋喇叭測試）、castle-bell~（鐘聲合成）、speakers.txt（喇叭的聲道和方位） |
| `sound/` | 音檔，檔名＝id。`_placeholders.txt` 列出哪些還是佔位檔 |
| `docs/` | 部署清單（哪台電腦放什麼）、**現場測試清單**（去小黑盒照著做）、OSC 指令表（各台之間傳什麼）、音檔清單、Arena 圖層表 |
| `tools/` | 產生文件、佔位音檔、PD patch、美術圖層，打包，以及自動檢查和測試 |

## 指令

```
npm test             # 先檢查檔案齊不齊，再自動跑三場（全對、全錯、沒人投票）
npm run check        # 只檢查：每個聲音有音檔、每個圖層有圖、config 格式
npm run pack         # 分好四台電腦各自的檔案 → dist/*.zip（見 docs/部署清單.md）
npm run docs         # 改了 content.js 之後，重新產生 docs/
npm run sounds       # 補上缺的佔位音檔（不會覆蓋正式錄音）
npm run pd           # 重新產生 pd/ 的 patch（會覆蓋！手改過 patch 就不要跑；speakers.txt 不會被蓋掉）
npm run pd -- --ring 64 --start 90 --ccw   # 寫一份「64 顆平均一圈」的 speakers.txt（聲道 1 在 90°、往左排）
npm run art          # 美術更新後，重新產生 Arena 和模擬器用的圖
```

## 各組員接下來做什麼

| 誰 | 做什麼 | 看哪裡 |
|---|---|---|
| 錄音 | 照清單錄乾聲，存成 `sound/<id>.wav` 覆蓋佔位檔。**48 kHz、單聲道、WAV**（PD 不會轉換取樣率，錯了音高會跑掉；`npm run sounds` 會檢查） | `docs/音檔清單.md` |
| 音效 | 做音效，一樣用 id 當檔名 | `docs/音檔清單.md` |
| PD | 到現場量喇叭方位、用記事本改 `pd/speakers.txt`（Pd 開啟時自己讀）；調鐘聲、加屋主的變聲 | `docs/現場測試清單.md` |
| 美術 | 照美術需求清單畫背景和元素 | `美術需求清單.md` |
| Arena | 照圖層表建 composition，到現場確認 OSC 位址，填進 `config.json` | `docs/Arena圖層表.md` |
| 主控 | 到現場：填 IP、測手機能不能連到 interactive；有好幾張網卡時填 `phoneURL`；設 `controlKey` 密碼 | `config.json` |

## 還沒確認、已先做了預設的事

| 問題 | 先怎麼做 | 改的地方 |
|---|---|---|
| 聲音 PD 和 QLab 怎麼分工 | **全部走 PD**（老師要求用 PD；PD 也能即時做方位和破綻）。QLab 留著當選用：把 id 加進 `soundVia.qlab` 就改走 QLab | `config.json` |
| 64 聲道怎麼接 | PD 先把聲音分到 16 個方向＋頭頂，再依 `pd/speakers.txt`（Pd 開啟時讀）分給最近的喇叭，最多 64 聲道；預設雙聲道。模擬器用耳機的 3D 定位 | `pd/speakers.txt` |
| 手機連不連得到 interactive | 先用區域網路直連（手機打開 interactive 的網頁）。連不到時再加雲端中繼，只要換掉 `server/main.js` 的手機連線部分 | `server/main.js` |
| Arena 的 OSC 位址 | 用 Arena 7 的格式；opacity 已對照官方文件。clip connect／clear 送 1 再送 0（按鈕要復位），旋轉用 0–1 對應 −180°～180°。connect 和 rotation 的位址到現場用 Arena 的 Edit OSC 核對 | `config.json` 的 arena |
| 手機要不要出聲 | **不出聲**，所有聲音都從喇叭；手機只有燭火、投票、碎片 | `web/phone.html` |
| 晃動效果 | 模擬器會晃；Arena 那邊要到現場綁效果後補位址 | `server/bus.js` 的 shake() |
| 操作台密碼 | 預設不檢查。現場在 `controlKey` 填密碼，網址用 `/control?key=密碼` | `config.json` |
| 場館一定要用空間化系統（例如 SpatGRIS）時 | 目前是 PD 自己定位（不需要空間化系統）。真的要接的話，改成每個虛擬方向一個輸出聲道、把方位送給它，只改 PD，不動 interactive | `pd/` |
