# 午夜鬼堡 Midnight Castle｜第五組期末專案

數位聲音藝術與創作 115-1。科教館小黑盒的沉浸式聲音導覽：觀眾是接到求救電話的警探，跟著莊園屋主的聲音走過三個房間。每間房有兩個聲音，其中一個是屋主假扮的。用手機投票選擇，最後鐘塔的鐘替他們結算。

- 場地：小黑盒，約 64 顆環繞喇叭、牆面投影（1.1:1）、地面投影
- 聲音：Pure Data（老師要求）
- 四台電腦：sound（Mac，PD）、wall（Arena）、floor（Arena）、interactive（Node＋網頁，取代原配置的 TouchDesigner）
- 長度：約 7 分 20 秒（見待辦：要跟老師確認）

**要去小黑盒測試的人先看 → [小黑盒測試指南](小黑盒測試指南.md)**

## 資料夾

| 路徑 | 內容 |
|---|---|
| [`castle/`](castle/) | **演出程式（現行版）**：主控、操作台、模擬器、觀眾手機頁、PD patch、音檔、Arena 圖層。說明見 [castle/README.md](castle/README.md) |
| [`castle/show/content.js`](castle/show/content.js) | 整場的台詞、音效、房間、畫面，**劇情以這個檔為準** |
| [`castle/docs/`](castle/docs/) | **[現場測試清單](castle/docs/現場測試清單.md)**（去小黑盒照著做）、[部署清單](castle/docs/部署清單.md)（哪台電腦放什麼）、[OSC 指令表](castle/docs/OSC指令表.md)（各台之間傳什麼）、[音檔清單](castle/docs/音檔清單.md)（錄音用）、[Arena 圖層表](castle/docs/Arena圖層表.md) |
| [`美術素材/`](美術素材/) | 美術組的分層原圖（雲端下載）和[美術風格規範](美術素材/art_style.md) |
| [`計畫與待辦.md`](計畫與待辦.md) | 進度、還沒做的事、要決定的事 |
| 其他 `.md`、`.html`、`.pptx` | 早期的劇本、提案簡報、試玩版、畫面預覽。**舊版**（四房間、選門、惡魔），只留作紀錄 |

## 怎麼跑

```
cd castle
npm install
npm start          # 操作台 http://localhost:8080/control、模擬器 /sim、手機 /、喇叭對位 /speakers
npm test           # 檢查檔案＋自動跑三場
npm run pack       # 分好四台電腦各自的檔案（dist/）
```

需要 Node.js 18 以上，Windows、macOS、Linux 都可以（也可以雙擊 `castle/啟動-interactive-*`）。產生佔位音檔、整理美術圖要 Python 3（numpy、Pillow）。
