// 把場館給的喇叭座標（/speaker/N/xyz x y z）換成 Pd 用的 pd/speakers.txt（聲道 方位角 仰角）。
//   node tools/speakers_from_xyz.js [座標檔] [--front y+|x+|y-|x-] [--mirror]
//   --front：哪個方向是投影牆（正前方）。預設 y+（空間音訊軟體常見的慣例：x 右、y 前、z 上）
//   --mirror：左右顛倒（到現場「繞一圈」是逆時針時加這個）
// 另外會在 pd/speakers_候選/ 產生四個方向 × 是否顛倒的八份，到現場不對就直接換檔。
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const args = process.argv.slice(2);
const src = args.find(a => !a.startsWith('--') && !['y+', 'x+', 'y-', 'x-'].includes(a)) || path.join(ROOT, 'docs', '場館喇叭座標.txt');
const opt = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const TOP_EL = 30;            // Pd：仰角 30 以上算「頭頂」那一層

const spk = [];
for (const m of fs.readFileSync(src, 'utf8').matchAll(/\/speaker\/(\d+)\/xyz\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)/g)) spk.push({ ch: +m[1], x: +m[2], y: +m[3], z: +m[4] });
if (!spk.length) { console.error('讀不到座標：' + src); process.exit(1); }
const maxZ = Math.max(...spk.map(s => s.z));

function convert(front, mirror) {
  return spk.map(s => {
    // 轉成「前、右」：front 指向投影牆
    let fwd, right;
    if (front === 'y+') { fwd = s.y; right = s.x; } else if (front === 'y-') { fwd = -s.y; right = -s.x; }
    else if (front === 'x+') { fwd = s.x; right = -s.y; } else { fwd = -s.x; right = s.y; }
    if (mirror) right = -right;
    let az = Math.round(((Math.atan2(right, fwd) * 180 / Math.PI) + 360) % 360);
    let el = Math.round(Math.atan2(s.z, Math.hypot(s.x, s.y)) * 180 / Math.PI);
    const top = s.z >= maxZ - 0.01;                     // 天花板中間那一組才算頭頂
    if (!top) el = Math.min(Math.max(el, 0), TOP_EL - 1); // 牆上的都算水平那一層（仰角只用來分層）
    else el = Math.max(el, TOP_EL);
    return { ...s, az, el, top };
  });
}
function write(file, front, mirror) {
  const list = convert(front, mirror);
  const head = [
    '# 喇叭位置：一行一顆，格式「聲道 方位角 仰角」。# 開頭的是註解',
    '# 方位角：從觀眾站的位置看，正前方（牆面投影）＝0，順時針：右＝90、後＝180、左＝270',
    '# 仰角：30 以上算「頭頂」那一層',
    `# 由 tools/speakers_from_xyz.js 從場館給的座標（docs/場館喇叭座標.txt）換算：正前方＝${front}${mirror ? '，左右顛倒' : ''}`,
    `# 牆上 ${list.filter(s => !s.top).length} 顆算水平那一層，天花板中間 ${list.filter(s => s.top).length} 顆算頭頂`,
    '# 驗收：castle.pd 裡點「8 秒順時針繞一圈」，聲音要從投影牆開始往右繞。不對就換 pd/speakers_候選/ 裡的另一份',
  ];
  fs.writeFileSync(file, head.join('\n') + '\n' + list.map(s => `${s.ch} ${s.az} ${s.el}`).join('\n') + '\n');
  return list;
}
const front = opt('--front') || 'y+', mirror = args.includes('--mirror');
const list = write(path.join(ROOT, 'pd', 'speakers.txt'), front, mirror);
const dir = path.join(ROOT, 'pd', 'speakers_候選'); fs.mkdirSync(dir, { recursive: true });
const NAME = { 'y+': 'y正', 'y-': 'y負', 'x+': 'x正', 'x-': 'x負' };
for (const f of ['y+', 'x+', 'y-', 'x-']) for (const m of [false, true]) write(path.join(dir, `前方是${NAME[f]}${m ? '_左右顛倒' : ''}.txt`), f, m);
console.log(`已寫入 pd/speakers.txt：${list.length} 顆，正前方＝${front}${mirror ? '（左右顛倒）' : ''}；候選 8 份在 pd/speakers_候選/`);
const pick = n => list.find(s => s.ch === n);
for (const n of [15, 19, 23, 27, 1, 53, 61]) { const s = pick(n); console.log(`  第 ${n} 聲道 (${s.x}, ${s.y}, ${s.z}) → 方位 ${s.az}°、仰角 ${s.el}°${s.top ? '（頭頂）' : ''}`); }
