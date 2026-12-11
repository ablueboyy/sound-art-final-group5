# 各台電腦之間傳什麼

> 由 `npm run docs` 從 show/content.js 產生，不要手改；要改內容請改 content.js。

所有指令都從 interactive 發出，其他三台只接收、不回傳（interactive 不知道對方有沒有開，所以開場前要用操作台測一次）。IP 和埠號在 `config.json` 的 `targets`。

| 從 | 到 | 怎麼傳 | 傳什麼 |
|---|---|---|---|
| interactive | sound（Pure Data） | OSC／UDP 9000 | 播哪個音檔、從哪個方向、音量、背景音樂、鐘聲 |
| interactive | wall（Arena） | OSC／UDP 7000 | 哪個圖層亮哪一格、透明度、字幕文字 |
| interactive | floor（Arena） | OSC／UDP 7001 | 哪個圖層亮哪一格、透明度、影子旋轉角度 |
| interactive | 觀眾手機 | WebSocket（TCP 8080） | 投票選項、燭火、字幕、碎片、鐘聲結果、結局 |
| 觀眾手機 | interactive | WebSocket | 投了哪一個 |
| 操作台／模擬器（瀏覽器） | interactive | WebSocket | 開始、跳過、緊急停止、指定結果……；模擬器收到和三台一樣的指令 |

音檔在 sound 和 interactive **兩邊都要有一樣的一份**：sound 用來播，interactive 用來算長度（同時最多兩個音效）和給模擬器播。正本放 interactive，改了就重新打包 `sound.zip`。

## sound 電腦：Pure Data（UDP 9000，pd/castle.pd）

| 位址 | 參數 | 作用 |
|---|---|---|
| `/sound/play` | s id, f az, f el, f gain, i loop, i tell | 播 `sound/<id>.wav`。az：0 前、90 右、180 後、270 左；el=1 頭頂。tell=1：0.4 秒後從反方向小聲再響一次＋一聲「叮」（屋主的破綻）；tell=2：只有回音、沒有叮 |
| `/sound/stop` | s id, f fadeMs | 淡出停掉這個 id |
| `/sound/amb` | s id（或 none） | 換背景音樂（循環） |
| `/sound/bell` | s good / bad | 鐘聲（PD 即時合成，從頭頂） |
| `/sound/duck` | f level, f ms | 全場音量（驚嚇前壓低用） |
| `/sound/rotate` | f turns, f secs | 整個聲場繞觀眾轉（把戲） |
| `/sound/allstop` | — | 全部停，音量恢復 |

## wall／floor 電腦：Resolume Arena

位址模板（{L}＝圖層編號、{C}＝格子編號，都從 1 開始）。到現場用 Arena 的 Edit OSC 核對，不同就改 `config.json` 的 `arena`：

| 動作 | 位址 | 參數 |
|---|---|---|
| 亮某一格 | `/composition/layers/{L}/clips/{C}/connect` | i 1，接著 i 0（按鈕要復位） |
| 清空圖層 | `/composition/layers/{L}/clear` | i 1，接著 i 0 |
| 透明度 | `/composition/layers/{L}/video/opacity` | f 0–1 |
| 旋轉（地板影子） | `/composition/layers/{L}/video/effects/transform/rotationz` | f 0–1，0.5＝0°（0＝−180°、1＝+180°） |
| 字幕文字（wall） | `/composition/layers/{L}/clips/1/video/source/blocktextgenerator/text/params/lines` | s 目前要顯示的字（一個字一個字送） |
| 變亮（wall，選用） | （未設定） | f 0.5 平常、0.75 變亮 |

圖層和格子編號見 [Arena 圖層表](Arena圖層表.md)。

## 觀眾手機（WebSocket JSON）

手機打開 `http://<interactive IP>:8080/`（QR code）。手機不出聲音，所有聲音都從喇叭。

| t | 內容 |
|---|---|
| idle | 待機：只有蠟燭 |
| vote | 投票選項（open=false 是先給看、還不能按）；重連時會帶 mine＝自己投過的 |
| tally | 目前票數比例（不給數字） |
| close | 投票結果 |
| candle | 燭火：normal／tremble（發抖＝屋主在說話的線索）／out／big／dim |
| sub | 字幕和打字時間表 |
| frag | 碎片（每支手機一句不同的） |
| scare | 全紅閃一下 |
| bells | 鐘聲結果 ●✕○ |
| end | 結局，附每一間的解答 |

手機送回：`{"hello":"phone","id":…}`（連線）、`{"vote":"A"}`（投票）。

## QLab（目前不用）

所有聲音都走 PD。要改走 QLab：把音檔 id 加進 `config.json` 的 `soundVia.qlab`，QLab 的 cue 編號＝音檔 id，會送 `/cue/<id>/start`、`/cue/<id>/stop`，緊急停止送 `/panic`。
