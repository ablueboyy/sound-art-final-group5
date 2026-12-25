# 午夜鬼堡 Midnight Castle｜第五組期末專案

數位聲音藝術與創作 115-1。在科教館「小黑盒」演出的沉浸式聲音劇場，全長約 7 分 30 秒。
觀眾扮成接到求救電話的警探，跟著莊園屋主的聲音走過三個房間，用手機投票做選擇，最後鐘塔的鐘決定他們能不能離開。

> **這份是現場操作手冊。** 就算你沒修這門課、沒碰過這些軟體，照著做也能把整場放出來。
> 第一次去小黑盒「測試」的人，另外看 [小黑盒測試指南](小黑盒測試指南.md)：那份說明這趟要帶回哪些資料。
> 每一步都附了「怎麼知道成功了」。沒看到就先別往下做，去最後面的 [出問題時](#出問題時) 查。

## 目錄

1. [先懂這幾件事](#1-先懂這幾件事)
2. [出發前（在家，約 1 小時）](#2-出發前在家約-1-小時)
3. [到現場：接網路](#3-到現場接網路)
4. [interactive（主控）](#4-interactive主控)
5. [sound（聲音）](#5-sound聲音)
6. [喇叭對位](#6-喇叭對位)
7. [wall、floor（投影）](#7-wallfloor投影)
8. [觀眾手機](#8-觀眾手機)
9. [正式演出](#9-正式演出)
10. [出問題時](#出問題時)
11. [離開前](#11-離開前)

---

## 1. 先懂這幾件事

### 四台電腦，各做一件事

```
                觀眾手機（瀏覽器，不用裝任何東西）
                         │ 用 Wi-Fi 打開 http://<interactive 的 IP>:8080/
                         ▼
            interactive（Node.js）── 大腦：決定現在演到哪、播什麼、顯示什麼
         ┌───────────────┼──────────────────────┐
         ▼               ▼                       ▼
  sound（Pure Data）   wall（Resolume Arena）   floor（Resolume Arena）
  → 64 顆喇叭          → 牆面投影               → 地板投影
```

- **interactive 是大腦。** 演出流程、投票、字幕都在這台。它會一直告訴另外三台「現在播這個聲音」「現在顯示這張圖」。
- 另外三台只負責照做，彼此不用互相連線。
- **四台和觀眾手機都要在同一個網路上**，不然指令送不到。

| 電腦 | 負責 | 要裝的軟體 | 拿哪個檔案 |
|---|---|---|---|
| **interactive**（場館的 TD 電腦或我們的筆電） | 主控、手機網頁、操作台 | [Node.js](https://nodejs.org) 18 以上（選 LTS） | `interactive.zip` |
| **sound** | 播聲音，分到 64 顆喇叭 | [Pure Data](https://puredata.info/downloads/pure-data)（vanilla 版，越新越好） | `sound.zip` |
| **wall** | 牆面投影 | Resolume Arena（場館已經裝好） | `wall.zip` |
| **floor** | 地板投影 | Resolume Arena（場館已經裝好） | `floor.zip` |

### 只需要知道的三個詞

- **IP**：電腦在網路上的門牌號碼，長得像 `192.168.2.101`。小黑盒的電腦都是 `192.168.2.` 開頭。
- **port**：同一台電腦上不同的「收件窗口」。像 `8080`、`9000`，照文件填就好，不用改。
- **操作台**：interactive 上的一個網頁 `http://localhost:8080/control`。開始演出、緊急停止、檢查連線都在這裡。

### 場館給的資料

場館寫的「TD 電腦操作 Arena：`192.168.2.101:8080`、`192.168.2.102:8080`」意思是：

- 兩台 Arena 電腦（一台投牆面、一台投地板）的 IP 是 `192.168.2.101` 和 `192.168.2.102`。哪台投哪裡，要到現場問。
- 場館原本用一台跑 TouchDesigner（TD）的電腦控制 Arena。**我們的 interactive 取代那台。**

---

## 2. 出發前（在家，約 1 小時）

### 2-1 先問場館（傳訊息就好）

- [ ] 喇叭怎麼排？有沒有**配置圖**？從電腦看到幾個輸出聲道？
- [ ] 喇叭接的音訊介面是什麼型號？
- [ ] 四台電腦分別是 Windows、Mac 還是 Linux？可以裝 Node.js 和 Pure Data 嗎？
- [ ] **原本的 TD 電腦能不能讓我們裝 Node.js 跑程式？** 不行的話，我們自己的筆電能不能接上場館網路（`192.168.2.x`）？
- [ ] 可不可以改 Arena 的設定（開 OSC Input）？
- [ ] 觀眾手機要連哪個 Wi-Fi？那個 Wi-Fi 會不會隔離手機？

### 2-2 在自己的筆電準備檔案

1. 安裝 [Git](https://git-scm.com/downloads) 和 [Node.js](https://nodejs.org)（LTS 版）。裝完重開電腦。
2. 打開終端機。Windows 開「命令提示字元」或「PowerShell」，Mac 開「終端機」。照順序輸入以下指令，每行打完按 Enter：

   ```
   git clone https://github.com/ablueboyy/sound-art-final-group5.git
   cd sound-art-final-group5/castle
   npm install
   npm test
   npm run pack
   ```

   以前已經 clone 過的話，改成先進到資料夾，再打 `git pull` 拿最新版，然後從 `npm install` 繼續。

   **怎麼知道成功了**
   - `npm test` 的最後一行是「沒有發現問題」。前面的「提醒」可以不管。
   - `npm run pack` 印出「打包完成」，`castle/dist/` 資料夾裡會有四個 zip。

3. **現場電腦不能上網**，所以軟體的安裝檔要先下載好帶去：
   - [Node.js](https://nodejs.org)：Windows 下載 `.msi`，Mac 下載 `.pkg`，選 LTS 版。
   - [Pure Data](https://puredata.info/downloads/pure-data)：照 sound 電腦的系統下載。
   - 下載好的安裝檔和 zip 一起放進隨身碟。整套演出程式本身都**不需要網路**：zip 裡已經包好所有套件，網頁也沒有用到外部資源。只要場館內部的網路（`192.168.2.x`）就夠了。
4. 把 `castle/dist/` 裡的四個 zip（`interactive.zip`、`sound.zip`、`wall.zip`、`floor.zip`）複製到**兩支隨身碟**，一支當備用。
5. **筆電可以不帶。** 到現場要改的東西都能在 interactive 那台做：
   - 改 IP 等設定：直接改 interactive 的 `castle/config.json`，改完重開 `npm start`。
   - 牆上的 QR code 不對：在 interactive 的 `castle` 資料夾打 `npm run qr -- 正確的網址`，會產生 `castle/qr.png`。用手機掃一下確認，再用隨身碟複製到 wall 電腦的 `clips` 資料夾蓋掉舊的，最後在 Arena 第 24 層把 qr.png 重新拖進去一次。

### 2-3 要帶的東西

- [ ] 筆電＋充電器（裝好 Git、Node.js）
- [ ] 兩支隨身碟（裝著四個 zip，以及 Node.js、Pure Data 的安裝檔）
- [ ] 網路線 2～3 條；一支能開熱點的手機（第 8-B 步讓 interactive 上外網用）
- [ ] 延長線、HDMI／USB-C 轉接頭
- [ ] 耳機
- [ ] 3～5 支充飽電的手機
- [ ] 這份手冊印出來＋筆

### 2-4 先在家看過一次整場（建議）

在 `castle` 資料夾打 `npm start`，用瀏覽器打開 `http://localhost:8080/sim`，按「開啟聲音」，戴耳機。
再打開 `http://localhost:8080/control`，按「▶ 開始演出」。這樣就知道整場長什麼樣子、正常的時候會看到什麼。
看完回到終端機按 `Ctrl + C` 關掉。

---

## 3. 到現場：接網路

1. **全部接在場館的網路上。** 兩台 Arena 已經在 `192.168.2.x` 了。interactive 和 sound 也用網路線接到同一台交換器或路由器（問場館插哪裡）。
   **不要**另外開一個自己的網路，否則會連不到 Arena。
2. 查每台電腦的 IP，填進下面的表：
   - **Windows**：開「命令提示字元」，打 `ipconfig`，找「IPv4 位址」那一行。
   - **Mac**：系統設定 → 網路 → 點正在用的連線 → 「IP 位址」。
   - **Linux**：終端機打 `ip a`，找 `inet 192.168.…`。
   - interactive 也可以等第 4 步打開操作台，「觀眾手機入口」底下會寫「這台電腦的位址」。

   | 電腦 | IP |
   |---|---|
   | interactive | 192.168.2.____ |
   | sound | 192.168.2.____ |
   | wall | 192.168.2.____ |
   | floor | 192.168.2.____ |

**怎麼知道成功了**：在 interactive 上打開瀏覽器，輸入 `http://192.168.2.101:8080/api/docs/example/`，看得到 Arena 的說明頁，就代表連到那台 Arena 了。

---

## 4. interactive（主控）

1. 裝 Node.js（如果還沒裝），把 `interactive.zip` 複製到桌面，解壓縮。
2. 用記事本（Mac 用「文字編輯」）打開 `castle/config.json`。改下面這幾個地方，其他不要動：

   ```jsonc
   "targets": {
     "pd":    { "enabled": true, "host": "192.168.2.___（sound 的 IP）", ... },
     "wall":  { "enabled": true, "host": "192.168.2.___（wall 的 IP）", ..., "via": "osc" },
     "floor": { "enabled": true, "host": "192.168.2.___（floor 的 IP）", ..., "via": "osc" }
   },
   "phoneURL": "http://192.168.2.___（interactive 的 IP）:8080/",
   "controlKey": "自己想一個密碼"
   ```

   - `...` 代表原本的內容，**保持原樣不要動**。只改 `enabled`、`host`、`phoneURL`、`controlKey`。
   - 引號、逗號都要保留，只改引號裡面的字。`true` 不要加引號。
   - `"via"` 先用 `"osc"`。如果場館不讓我們改 Arena 的設定，就改成 `"http"`，見第 7 步。
   - `controlKey` 是操作台的密碼。觀眾手機和操作台在同一個網路上，不設密碼的話，任何人都能按到「開始」「停止」。

3. 雙擊 `castle/啟動-interactive-Windows.bat`。Mac／Linux 用 `castle/啟動-interactive-Mac-Linux.sh`：Mac 先打開終端機，打 `sh `（後面有一個空格），把檔案拖進去，按 Enter。
   - 第一次啟動，Windows 會跳出防火牆視窗：「私人」「公用」**兩個都勾**，按允許。
   - 會跳出一個黑色視窗，**演出時不要關掉它**，關掉程式就停了。
4. 瀏覽器會自動打開操作台。有設密碼的話，網址改成 `http://localhost:8080/control?key=你的密碼`。

**怎麼知道成功了**：操作台的「OSC 輸出」區有 pd、wall、floor 三個勾。sound、wall、floor 還沒設定好之前，旁邊顯示「✕ 沒有回應」是正常的。

---

## 5. sound（聲音）

1. 安裝 Pure Data。Mac 第一次打開如果被擋，在 Pd 圖示上按右鍵 →「打開」。
2. 把 `sound.zip` 複製到桌面，解壓縮。裡面的 `castle/pd` 和 `castle/sound` **兩個資料夾要放在一起，不要拆開**。
3. 先手動打開 Pd 一次，選音訊介面：
   - **Windows**：選單 Media → 勾 **ASIO**，再到 Media → Audio Settings。
   - **Mac**：選單 Media → Audio Settings。
   - Output device 選場館的音訊介面，取樣率填 **48000**，按 OK。關掉 Pd。
4. 雙擊 `castle/pd/啟動Pd-Windows.bat`。Mac／Linux 用 `啟動Pd-Mac-Linux.sh`，方法同第 4 步。它會用 64 聲道打開 `castle.pd`。
   - Windows 跳防火牆視窗：兩個都勾。Mac 問「允許接收連線嗎」：按允許。
5. Pd 主視窗勾選 **DSP**（通常會自己打開）。

**怎麼知道成功了**
- Pd 主視窗印出「喇叭設定：讀到 N 顆」。
- 回到 interactive 的操作台，「sound（Pd）」顯示 **● 有回應**。
- 在操作台的「測試面板」選一個聲音按「播放」，喇叭會響。
- 聲音會從那個方向的**好幾顆喇叭一起**出來（左右 50° 內），不是只有一顆。

**音量**：`castle.pd` 視窗裡有「總音量（dB）」數字框，0＝原本。太小聲就拖成 +6（約大一倍），太大聲就 −6。關掉 Pd 會回到 0，要的話每次開完再調。

---

## 6. 喇叭對位

**為什麼要做**：劇情靠聲音的方向，例如「屋主在你背後」「左邊的牆在敲」。程式要知道每顆喇叭在哪個方向，聲音才會從對的地方出來。

1. 拿手機連上場館的 Wi-Fi，打開 `http://<interactive 的 IP>:8080/speakers`。有設密碼的話，網址後面加 `?key=你的密碼`。
2. 站在**觀眾區正中間、面向牆面（投影的那面）**。
3. 畫面上會顯示現在是第幾聲道，從 1 開始。按「**▶ 響**」，仔細聽沙沙聲從哪顆喇叭出來，然後**在圓上點那個方向**。圓的上方就是牆面。
   - 點完會自動跳到下一個聲道，一直重複到全部做完。
   - 喇叭在頭頂：按「頭頂」。
   - 聽不到聲音：按「沒聲音／不用」。
4. 全部做完，按「**存檔並送到 Pd**」。sound 電腦的 Pd 會馬上換成新的設定。

**怎麼知道成功了**：Pd 視窗印出「讀到 N 顆」。在 Pd 的 `castle.pd` 視窗裡，找到右邊寫著「8 秒順時針繞一圈」的那個框，點一下（點不動的話先按 `Ctrl+E`，Mac 是 `Cmd+E`，離開編輯模式）。聲音要**從前面開始，往右繞觀眾一圈**。方向反了，就重新站好、面向牆面再做一次。

---

## 7. wall、floor（投影）

### 7-1 先決定用哪種方式控制 Arena

| 方式 | 要做什麼 | 什麼時候用 |
|---|---|---|
| **OSC**（預設） | Arena 選單 Preferences → OSC → 打開 **OSC Input**。wall 的 port 填 **7000**，floor 填 **7001** | 場館讓我們改 Arena 設定 |
| **HTTP**（備案） | 不用改 Arena。在 interactive 的 `config.json` 把 wall、floor 的 `"via"` 改成 `"http"`，再重開 interactive | 場館不讓改設定。這是場館的 TD 原本的控制方式，Arena 的 Webserver 應該已經開著 |

兩種方式都在 Arena 7.29 上實測過，整場跑完畫面都正確。場館的 Arena 版本如果差很多，**兩種都試一下，記下哪一種會動**。

### 7-2 一鍵建圖層（先試這個，省一小時）

程式可以透過 Arena 的 Webserver 自動建好所有圖層、把圖載進每一格。地板的影子和左右箭頭都是先畫好方向的圖，不用轉圖層。

1. 把 `wall.zip` 複製到 **wall 那台電腦**，`floor.zip` 複製到 **floor 那台**，各自解壓縮到桌面。
2. 在那台的 Arena：
   - Composition → **New**，開一個新的空 composition。
   - 確認 Preferences → **Webserver** 是打開的。
3. 記下 `clips` 資料夾在**那台電腦上**的完整路徑。Windows 的話，在檔案總管點進 `clips` 資料夾，點一下網址列，就會出現像 `C:\Users\xxx\Desktop\wall\clips` 的路徑，複製下來。
4. 回到 interactive 的操作台，找到「**Arena 一鍵建圖層**」：
   - 選 wall 或 floor，貼上路徑。
   - 先按「先看會做什麼（不送出）」，看 Log 裡的路徑對不對。
   - 沒問題就按「**建立**」。
5. Log 最後會寫「成功幾步、失敗幾步」，以及**還要手動做的事**，照著做：
   - 設定 composition 解析度：牆面是 16:9，1920×1080（場館投影實測是 16:9）。
   - 確認每層的混合模式是 Alpha，圖片 Fit 選 Height。
   - 把 QR code 移到畫面上方。
   - 設定字幕的字型（要有中文）。
   - 最後 Composition → Save 存檔。
6. 有「失敗」的步驟，就照下面的手動做法，只補失敗的那幾格。

> 這個功能在 Arena 7.29 上實測過：27 層、每一格的圖、字幕的 Text Block 都正確。場館的 Arena 版本不同的話可能有幾步失敗，失敗的照下面的手動做法補。

### 7-3 手動建圖層（一鍵失敗時用）

**wall（牆面）**

1. 打開 `wall.zip` 裡的 `Arena圖層表.md`。
2. Arena：建一個新的 composition，比例是 **16:9**，1920×1080。
3. **照圖層表建 27 個圖層**。第 1 層在**最下面**，順序和數量都要跟表一模一樣，程式是用「第幾層第幾格」找圖的。
   - 每一層照表上的順序，把 `clips/` 裡同名的圖拖進第 1 格、第 2 格……。
   - 圖都是 1920×1080，剛好填滿畫面，不用縮放。
   - 所有圖層的混合模式選 **Alpha**，Opacity（不透明度）100%。
   - 第 24 層 `qr`：放 `clips/qr.png`，縮小放在畫面上方。
   - 第 26 層 `sub`（字幕）：不放圖。改用 Sources → **Text Block**，白字、置中，放在畫面上方 1/3 的黑色區域，字型要選**有中文**的。
4. 存檔（Composition → Save）。演出當天直接打開這個檔就好。

**floor（地板）**

1. 照 `floor.zip` 裡 `Arena圖層表.md` 的「floor」建 7 個圖層。圖的上方＝觀眾的前方（靠牆面那一側）。
2. `arrowL`、`arrowR`、`shadow` 不用轉：每個方向都有自己的圖（影子 8 個方向各一格）。
3. 存檔。

**怎麼知道成功了**
- 操作台的 wall／floor 顯示「● 有回應」。走 OSC 時這行不一定會亮，以畫面為準。
- 在操作台按「**⟳ 重送狀態**」：**牆上出現莊園大門＋QR code，地板亮起來**。

畫面沒反應的話，用 Arena 的 Edit OSC 點一下圖層，看它的位址和 `config.json` 裡 `arena` 那段是不是一樣，不一樣就照 Arena 的改。

---

## 8. 觀眾手機

觀眾手機有兩種接法，**先試 A，不行就用 B**。

### 8-A 手機連場館 Wi-Fi（最簡單）

1. 牆上的 QR code 是打包時產生的圖。**打包時填的 `phoneURL` 要是現場 interactive 的 IP。** 不是的話：
   1. 在 interactive 的 `castle` 資料夾打 `npm run qr -- http://interactive的IP:8080/`。
   2. 把產生的 `castle/qr.png` 複製到 wall 電腦的 `clips` 資料夾，蓋掉舊的。
   3. 在 Arena 第 24 層把 qr.png 重新拖進去一次。
2. 拿 3～5 支手機連場館 Wi-Fi，掃牆上的 QR code。

**怎麼知道成功了**
- 手機畫面上出現一根蠟燭。
- 操作台的「手機連線」數字跟著增加。
- 把一支手機的 Wi-Fi 關掉再打開，它會自己連回來。

掃了打不開（手機連不到場館內網），改用 B。

### 8-B 手機走老師的網站（手機用自己的行動網路）

觀眾手機連老師的網站 `zaistudio.tw/labs/game`，玩 **group5_final** 這個模組。
interactive 這台的 Chrome 開著那個模組的「大螢幕頁」，它會把投票轉給同一台電腦上的演出伺服器，再把演出的訊息轉回手機。
Arena、Pd、操作台都和 A 一模一樣，只有手機的入口不同。

```
觀眾手機 ──行動網路──→ 老師的網站 ──→ interactive 的 Chrome（大螢幕頁）──ws://localhost──→ 演出伺服器 ──場館內網──→ Arena、Pd
```

**interactive 這台要能同時上外網和場館內網**。例如網路線接場館內網、Wi-Fi 連手機熱點；或反過來。
其他三台照舊，只接場館內網。

1. interactive 照第 4 步開好演出伺服器（`npm start`）。
2. 同一台開 Chrome，到 `https://zaistudio.tw/labs/game/host`，選 **group5_final**，開一個房間。
3. 打開那個房間的大螢幕頁。畫面寫「● 已連上演出伺服器」才對。
   - Chrome 問「要允許這個網站存取區域網路上的裝置嗎」→ 按**允許**。
   - 一直是紅色「還沒連上」：確認演出伺服器有開、這一頁是在 interactive 這台開的。
4. 牆上的 QR code 要換成這個房間的加入網址：在 interactive 的 `castle` 資料夾打 `npm run qr -- https://zaistudio.tw/labs/game/mobile?room=房號` → 把 `castle/qr.png` 複製到 wall 的 `clips` 資料夾蓋掉舊的 → Arena 第 24 層重新拖進去一次。
5. 觀眾**關掉 Wi-Fi**，用行動網路掃 QR code，輸入名字（可以不改）→「加入遊戲」→ **「我準備好了」**。
6. 大家都按好準備後，在 Host 控制台按 **「啟動遊戲模組」**。手機會出現「點亮蠟燭」，大螢幕頁的「手機 N 支」和操作台的「手機連線」會一起增加。
7. 之後全部用我們自己的操作台（`/control`）控制，老師的網站不用再碰。

**老師網站的規則（實測過）**
- 遊戲開始**之後**才加入的人，或加入了但**沒按「我準備好了」**的人，會被擋在外面，畫面寫「請等待下一輪」。
- 所以開演前要喊一次：「請掃 QR code、加入、按我準備好了」，確認人數差不多了再按「啟動遊戲模組」。
- 開演後還有人進來：在 Host 控制台按 **「結束遊戲」**，請他按「我準備好了」，再按 **「啟動遊戲模組」**。演出進度存在 interactive 的演出伺服器，**不會重來**，只是大家的手機要再按一次「點亮蠟燭」。最好在兩個房間之間做，不要在投票中做。

**注意**
- 大螢幕頁**整場都不能關**，也不能讓電腦睡眠；關了手機就收不到東西（重開會自己接回來）。
- 老師的網站一間房最多 **50 人**。
- 這一頁不用投影，牆面還是 Arena 在放。
- 手機的畫面和投票程式在 `castle/web/phone.html`；改了之後打 `cd castle` → `npm run teacher`，把 `castle/dist/teacher/` 的 `mobile.js`、`display.js` 分別貼回模組編輯器的 `mobile/castle.js`、`display/bridge.js`，按儲存。

## 9. 正式演出

### 開機順序

1. **sound**：雙擊 `啟動Pd`。
2. **wall、floor**：打開 Arena 和存好的 composition。
3. **interactive**：雙擊 `啟動-interactive`，打開操作台。
4. 操作台按「⟳ 重送狀態」，確認牆上有大門＋QR code、地板是亮的。
5. 確認三行都是「● 有回應」：sound（Pd）、wall（Arena）、floor（Arena）。
6. 用自己的手機掃 QR code，看到蠟燭。

### 操作台的按鈕

| 按鈕 | 什麼時候按 |
|---|---|
| **▶ 開始演出** | 觀眾都掃好 QR code、站好之後 |
| ⏭ 跳到下一段 | 排練時想跳過某一段 |
| ■ 緊急停止 | 出事了：聲音、畫面全部停下來 |
| ↺ 回到待機 | 演完或停止之後，回到大門＋QR code 的畫面，等下一場 |
| ⟳ 重送狀態 | Pd 或 Arena 重開之後，讓它們回到目前該有的樣子 |
| ↪ 接續上次進度 | interactive 當掉重開之後，從斷掉的地方繼續 |
| 投票區的「指定」 | 投票出問題時，由你直接指定結果 |

演完按「↺ 回到待機」，就可以接下一場。

---

## 出問題時

| 狀況 | 怎麼辦 |
|---|---|
| 雙擊 `.bat` 後顯示「找不到 Node.js」或「找不到 Pd」 | 還沒裝，或裝在別的地方。裝好後重開電腦 |
| 操作台 sound（Pd）顯示 ✕ | `config.json` 裡 pd 的 IP 填錯？Pd 打開的是 `castle.pd` 嗎？防火牆有沒有允許？ |
| Pd 有回應，但喇叭沒聲音 | Pd 主視窗的 DSP 沒勾、Audio Settings 沒選對介面，或場館的混音台／擴大機沒開 |
| 有聲音但很小聲 | 先調 `castle.pd` 的「總音量（dB）」（+6、+12），再請場館調混音台 |
| 只有一兩顆喇叭有聲音 | 看操作台「Pd 每個聲道送出的音量」那 64 格：格子有亮但喇叭沒響 → Pd 選單 Media → Audio Settings 的輸出聲道要 64、裝置選場館的介面（或用「啟動Pd」那個檔開）；格子本來就只亮一兩格 → Pd 還是舊版，換新的 sound.zip 後 Pd 整個關掉重開 |
| 牆上字幕一直是一個英文單字 | 那是 Arena 文字框的預設字。按操作台「⟳ 重送狀態」會清掉；`config.json` 的 `arena.text` 不要清空 |
| 只有兩顆喇叭有聲音 | Windows 沒選 ASIO，或是沒有用 `啟動Pd` 開（它才會打開 64 聲道） |
| 聲音方向左右相反 | 喇叭對位時沒有面向牆面。重做第 6 步 |
| 某一顆喇叭不響 | 在 `/speakers` 標「沒聲音／不用」，回報場館 |
| 牆面或地板沒反應 | Arena 的 OSC Input 沒開、port 不對（wall 7000、floor 7001），或 IP 填錯。真的不行就改 `"via": "http"` |
| 操作台 Arena 顯示 ✕ | 走 HTTP 時：IP 填錯，或 Arena 的 Webserver 沒開。走 OSC 時：只代表 Webserver 沒開，看畫面有沒有動就好 |
| 手機打不開網頁 | 手機連不到場館內網，改用第 8-B 步：手機走老師的網站（interactive 要能同時上外網和場館內網） |
| 牆上的 QR code 掃了打不開，操作台上的卻可以 | 牆上那張是舊圖，見第 8 步 |
| 操作台的網址不是 192.168 開頭 | 選到其他網卡（例如 VPN）了。在 `config.json` 填 `phoneURL` |
| 打開操作台顯示「密碼不對」 | 網址後面要加 `?key=你的密碼` |
| 演到一半 Pd 或 Arena 當掉 | 重新打開它，再按「⟳ 重送狀態」 |
| 演到一半 interactive 當掉 | 重新雙擊 `啟動-interactive`，按「↪ 接續上次進度」 |
| 完全不知道怎麼辦 | 按「■ 緊急停止」，再按「↺ 回到待機」，從頭開始 |

---

## 11. 離開前

- [ ] 把 interactive 上的 **`castle/config.json`** 和 **`castle/pd/speakers.txt`** 複製到隨身碟帶回來，交給負責 commit 的人。
- [ ] 記下來：Arena 是走 OSC 還是 HTTP、哪個 IP 是牆、哪個是地板、IP 是不是每次都一樣。
- [ ] 拍照：喇叭、投影、電腦的位置和接線。
- [ ] 寫下來：哪裡太大聲、太小聲、聽不清楚，哪一步卡最久。
- [ ] Arena 的 composition 檔有沒有存在場館電腦上？下次可以直接用嗎？

---

## 附錄：給組員（開發用）

| 路徑 | 內容 |
|---|---|
| [`castle/`](castle/) | 演出程式。技術說明見 [castle/README.md](castle/README.md) |
| [`castle/show/content.js`](castle/show/content.js) | 整場的台詞、音效、房間、畫面。**劇情以這個檔為準** |
| [`castle/docs/`](castle/docs/) | [現場測試清單](castle/docs/現場測試清單.md)、[部署清單](castle/docs/部署清單.md)、[OSC 指令表](castle/docs/OSC指令表.md)、[音檔清單](castle/docs/音檔清單.md)、[Arena 圖層表](castle/docs/Arena圖層表.md) |
| [`美術素材/`](美術素材/) | 美術原圖和[美術風格規範](美術素材/art_style.md) |
| [`音效修改清單.md`](音效修改清單.md) | 要換成真的聲音的音效，給音效組 |
| [`計畫與待辦.md`](計畫與待辦.md) | 進度、待辦、要決定的事 |
| 其他 `.md`、`.html`、`.pptx` | 早期的劇本和提案。**舊版**，只留作紀錄 |

```
cd castle
npm start          # 操作台 /control、模擬器 /sim、手機 /、喇叭對位 /speakers、劇本聽讀 /script
npm test           # 檢查檔案＋自動跑三場
npm run pack       # 產生四台電腦各自的 zip（dist/）
```

`npm run sounds`（產生佔位音檔）和 `npm run art`（整理美術圖）需要 Python 3、numpy、Pillow。現場用不到。

**音量**：每個聲音播放時會自動對齊響度（`sound/_loudness.json`，150 Hz 以下不算，因為場館小喇叭出不來）。換了音檔要跑 `npm run loudness`。現場再用操作台的「混音」拉桿調台詞／音效／底噪三類，調完會存在 `castle/mix.json`，重開也記得。

**動畫**：開門推近（gateOpen）、走進門（gateEnter）、地板三個箭頭（HAP Alpha）由 `npm run motion` 產生（要 ffmpeg）。

**謝幕**：結局後自動 5 秒收黑；操作台「◐ 收黑」隨時可按。

**字幕寬度**：一行最多 20 個字，超過的平均拆兩行（`config.arena.wrap` 可改，0＝不拆）；Arena 的 Text Block Size 調到 20 個字滿版。

**轉場影片**：走到地窖、禮拜堂時，牆上 bg 層播 `trans1.mp4`（15 秒）、`trans2.mp4`（5.4 秒）。原始 4K 檔在 `美術素材/影片原檔/`（沒進 git），用 ffmpeg 轉成 1080p：
`ffmpeg -i 轉場1.mp4 -vf scale=1920:1080 -c:v libx264 -crf 20 -pix_fmt yuv420p -an trans1.mp4`
