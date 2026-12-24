// 打包：把每台電腦要的檔案分好放進 dist/<電腦>/，各一個 zip。npm run pack
//   interactive：整個 castle 程式（不含 dist）——跑 Node、網頁、手機連線
//   sound：pd/ ＋ sound/（PD 用相對路徑 ../sound/ 讀音檔，兩個資料夾要放在一起）
//   wall：art/arena/ 的圖（＋現場網址的 QR code）
//   floor：art/floor/ 的圖
// 每個資料夾裡有一份「這台要做什麼」的說明（從 docs/部署清單.md 摘出來）。
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), { zipDir } = require('./zip');
const QR = require('qrcode');
const ROOT = path.join(__dirname, '..'), DIST = path.join(ROOT, 'dist');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8'));
const cp = (src, dst, skip = () => false) => {
  if (skip(src)) return;
  const st = fs.statSync(src);
  if (st.isDirectory()) { fs.mkdirSync(dst, { recursive: true }); for (const f of fs.readdirSync(src)) cp(path.join(src, f), path.join(dst, f), skip); }
  else fs.copyFileSync(src, dst);
};
const doc = fs.readFileSync(path.join(ROOT, 'docs', '部署清單.md'), 'utf8');
const part = name => { const m = doc.split(/^## /m).find(s => s.startsWith(name)); return m ? '# ' + m : ''; };

(async () => {
  fs.rmSync(DIST, { recursive: true, force: true }); fs.mkdirSync(DIST);
  // interactive
  cp(ROOT, path.join(DIST, 'interactive', 'castle'), p => ['dist', 'logs', '.git', 'config.local.json', 'fonts', 'qr.png', 'mix.json'].includes(path.basename(p)) || p.startsWith(path.join(ROOT, 'art')));
  fs.writeFileSync(path.join(DIST, 'interactive', '這台要做什麼.md'), part('interactive'));
  // sound
  cp(path.join(ROOT, 'pd'), path.join(DIST, 'sound', 'castle', 'pd'));
  cp(path.join(ROOT, 'sound'), path.join(DIST, 'sound', 'castle', 'sound'));
  fs.writeFileSync(path.join(DIST, 'sound', '這台要做什麼.md'), part('sound'));
  // wall
  cp(path.join(ROOT, 'art', 'arena'), path.join(DIST, 'wall', 'clips'));
  const ip = require('../server/net').bestIP();
  const url = process.argv.find(a => /^https?:\/\//.test(a)) || cfg.phoneURL || `http://${ip}:${cfg.http.port}/`;   // npm run pack -- http://現場網址/
  await QR.toFile(path.join(DIST, 'wall', 'clips', 'qr.png'), url, { width: 600, margin: 2 });
  fs.copyFileSync(path.join(ROOT, 'docs', 'Arena圖層表.md'), path.join(DIST, 'wall', 'Arena圖層表.md'));
  fs.writeFileSync(path.join(DIST, 'wall', '這台要做什麼.md'), part('wall'));
  cp(path.join(ROOT, 'fonts'), path.join(DIST, 'wall', 'fonts'));   // 備案：思源宋體＋安裝檔（不用管理員）
  // floor
  cp(path.join(ROOT, 'art', 'floor'), path.join(DIST, 'floor', 'clips'));
  fs.copyFileSync(path.join(ROOT, 'docs', 'Arena圖層表.md'), path.join(DIST, 'floor', 'Arena圖層表.md'));
  fs.writeFileSync(path.join(DIST, 'floor', '這台要做什麼.md'), part('floor'));
  for (const m of ['interactive', 'sound', 'wall', 'floor']) zipDir(path.join(DIST, m), path.join(DIST, m + '.zip'));
  console.log(`打包完成：dist/（QR code 指到 ${url}${cfg.phoneURL || process.argv.some(a => /^https?:/.test(a)) ? '' : '；這是自動偵測的，到現場在 interactive 打 npm run qr -- 正確網址 重做 qr.png'}）`);
  for (const m of ['interactive', 'sound', 'wall', 'floor']) console.log(`  ${m}.zip  ${(fs.statSync(path.join(DIST, m + '.zip')).size / 1e6).toFixed(1)} MB`);
})();
