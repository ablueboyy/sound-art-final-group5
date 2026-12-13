// 在現場重做牆上的 QR code（不用筆電、不用重新打包）：
//   npm run qr                         → 用 config.json 的 phoneURL（沒填就自動偵測這台的 IP）
//   npm run qr -- http://192.168.2.50:8080/
//   npm run qr -- https://zaistudio.tw/labs/game/mobile?room=ABCDEF   （手機走老師網站時）
// 產生 castle/qr.png。用隨身碟把它複製到 wall 電腦的 clips 資料夾、蓋掉舊的 qr.png，
// 再在 Arena 第 24 層（qr）把 qr.png 重新拖進去一次（Arena 不會自己重新讀檔）。
'use strict';
const path = require('path'), QR = require('qrcode');
const cfg = require('../server/config').load();
const url = process.argv[2] || cfg.phoneURL || `http://${require('../server/net').bestIP()}:${cfg.http.port}/`;
const out = path.join(__dirname, '..', 'qr.png');
QR.toFile(out, url, { width: 600, margin: 2 }).then(() => console.log(`寫好了：${out}\nQR code 指到：${url}\n用手機掃一下這張圖，確認打得開，再複製到 wall 電腦。`));
