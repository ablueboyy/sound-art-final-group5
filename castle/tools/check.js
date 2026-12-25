// 檢查內容和檔案齊不齊：npm test 會先跑這個。
//   - 流程和房間畫面用到的聲音、圖層都有定義
//   - 每個聲音都有音檔（sound/）、每個 clip 都有圖檔（art/arena、art/floor）
//   - config.json 的格式
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), C = require('../show/content');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8'));
const bad = [], warn = [];
const ids = new Set([...Object.keys(C.LINES), ...Object.keys(C.SFX)]);
const wall = C.WALL_LAYERS.flatMap(l => l.clips), floor = [...new Set(C.FLOOR_LAYERS.flatMap(l => l.clips))];
const OWN = new Set(['qr', 'subtitle']);           // QR 打包時產生、字幕是 Arena 的 Text Block

// 流程裡寫死的聲音和畫面
const src = fs.readFileSync(path.join(ROOT, 'server', 'engine.js'), 'utf8');
for (const m of src.matchAll(/(?:play|_say|_cap)\('([a-z0-9_]+)'/g)) if (!ids.has(m[1])) bad.push(`engine.js 用到沒定義的聲音 ${m[1]}`);
// 房間
for (const [k, R] of Object.entries(C.ROOMS)) {
  for (const id of [R.amb, R.rep, R.ev, R.from, R.help, R.intro, R.q].filter(Boolean)) if (!ids.has(id)) bad.push(`${k}：沒定義的聲音 ${id}`);
  for (const o of Object.values(R.opts)) for (const id of [o.snd, o.res, o.comment]) if (!ids.has(id)) bad.push(`${k}：沒定義的聲音 ${id}`);
  for (const [n, w] of Object.entries(R.wall)) for (const c of [w.bg, ...w.els, w.dimEl].filter(Boolean)) if (!wall.includes(c)) bad.push(`${k}.wall.${n}：圖層表沒有 ${c}`);
  for (const o of Object.values(R.opts)) if (o.hl && !wall.includes(o.hl)) bad.push(`${k}：hl ${o.hl} 不在圖層表`);
}
// 檔案
for (const s of C.soundList()) if (!fs.existsSync(path.join(ROOT, 'sound', s.id + '.wav'))) bad.push(`缺音檔 sound/${s.id}.wav（跑 npm run sounds）`);
{ const ln = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'sound', '_loudness.json'), 'utf8')).db; } catch { return null; } })();
  if (!ln) bad.push('缺 sound/_loudness.json（跑 npm run loudness）');
  else for (const s of C.soundList()) if (fs.existsSync(path.join(ROOT, 'sound', s.id + '.wav')) && !(s.id in ln)) bad.push(`sound/_loudness.json 沒有 ${s.id}（換了音檔要跑 npm run loudness）`); }
for (const c of wall) if (!OWN.has(c) && !fs.existsSync(path.join(ROOT, 'art', 'arena', C.clipFile(c)))) bad.push(`缺牆面圖 art/arena/${C.clipFile(c)}（跑 npm run art）`);
for (const c of floor) if (!fs.existsSync(path.join(ROOT, 'art', 'floor', C.clipFile(c)))) bad.push(`缺地板圖 art/floor/${C.clipFile(c)}（動畫跑 npm run motion）`);
// config
for (const [n, t] of Object.entries(cfg.targets)) if (!/^\d+\.\d+\.\d+\.\d+$|^localhost$/.test(t.host) || !(t.port > 0)) bad.push(`config.targets.${n} 的 host／port 格式不對`);
for (const k of ['connect', 'clear', 'opacity', 'rotate']) if (!String(cfg.arena[k] || '').includes('{L}')) bad.push(`config.arena.${k} 要有 {L}`);
if (!cfg.arena.brightness) warn.push('config.arena.brightness 還沒填：Arena 上不會有「誰說話誰變亮」');
const ph = fs.existsSync(path.join(ROOT, 'sound', '_placeholders.txt')) ? fs.readFileSync(path.join(ROOT, 'sound', '_placeholders.txt'), 'utf8').trim().split('\n').length : 0;
if (ph) warn.push(`還有 ${ph} 個佔位音檔（見 docs/音檔清單.md）`);

warn.forEach(w => console.log('提醒：' + w));
if (bad.length) { bad.forEach(b => console.log('✗ ' + b)); process.exit(1); }
console.log('檢查通過：聲音 ' + ids.size + ' 個、牆面圖層 ' + wall.length + ' 個、地板圖層 ' + floor.length + ' 個都有檔案');
