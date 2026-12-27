// 現場找字幕的 OSC 位址：node tools/find_text_osc.js（Windows 也可以雙擊 castle\找字幕位址-Windows.bat）
// 輪流用幾種 OSC 位址把 wall 第 26 層第 1 格 Text Block 的文字改成「測試1」「測試2」…，
// 每送一個就用 HTTP 讀回 Arena，看文字到底有沒有變。找到能用的就寫進 config.json 的 arena.text。
'use strict';
const fs = require('fs'), path = require('path'), dgram = require('dgram');
const osc = require('../server/osc');
const C = require('../show/content');
const cfg = require('../server/config').load();
const t = cfg.targets.wall, L = C.WALL_LAYERS.findIndex(l => l.name === 'sub') + 1;
const base = `http://${t.host}:${t.httpPort || 8080}/api/v1`, clip = `${base}/composition/layers/${L}/clips/1`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const sock = dgram.createSocket('udp4');
const CANDIDATES = [
  cfg.arena.text,
  '/composition/layers/{L}/clips/1/video/effects/textblock/effect/text/params/lines',   // 小黑盒 7.16：Text Block 是效果
  '/composition/layers/{L}/clips/1/video/source/blocktextgenerator/text/params/lines',
  '/composition/layers/{L}/clips/1/video/source/blocktextgenerator/text',
  '/composition/layers/{L}/clips/1/video/source/blocktextgenerator/text/params/text',   // 7.16 的參數叫 Text（7.29 叫 lines）
  '/composition/layers/{L}/clips/1/video/source/blocktextgenerator/params/text',
  '/composition/layers/{L}/clips/1/video/source/textblock/text/params/text',
  '/composition/layers/{L}/clips/1/video/source/textblock/params/text',
  '/composition/layers/{L}/clips/1/video/source/textblock/text/params/lines',
  '/composition/layers/{L}/clips/1/video/source/textblock/text',
  '/composition/layers/{L}/clips/1/video/source/textgenerator/text/params/lines',
  '/composition/layers/{L}/clips/1/video/source/params/text',
  '/composition/layers/{L}/clips/1/video/source/params/lines',
  '/composition/layers/{L}/clips/1/video/sourceparams/text',
].filter((a, i, all) => a && all.indexOf(a) === i);

async function readText() {
  try {
    const r = await fetch(clip, { signal: AbortSignal.timeout(4000) });
    const j = await r.json();
    const fx = (j?.video?.effects || []).find(e => /text/i.test(e.name || e.display_name || ''));
    return j?.video?.sourceparams?.Text?.value ?? j?.video?.sourceparams?.Lines?.value ?? fx?.params?.Text?.value ?? fx?.params?.Lines?.value;
  } catch (e) { return undefined; }
}

(async () => {
  console.log(`wall = ${t.host}  OSC port ${t.port}  HTTP ${t.httpPort || 8080}`);
  console.log(`字幕層 = 第 ${L} 層第 1 格\n`);
  const before = await readText();
  if (before === undefined) {
    console.log(`讀不到第 ${L} 層第 1 格的文字。檢查：`);
    console.log(`  1. 那一格有沒有 Text Block（從 Arena 左下 Sources 拖進去）`);
    console.log(`  2. 瀏覽器打得開 http://${t.host}:${t.httpPort || 8080}/api/v1/product 嗎`);
    return done();
  }
  console.log(`現在牆上的字：${JSON.stringify(before)}\n`);
  let found = null;
  for (const [i, tpl] of CANDIDATES.entries()) {
    const word = `測試${i + 1}`, addr = tpl.replace('{L}', L);
    sock.send(osc.encode(addr, [['s', word]]), t.port, t.host);
    await sleep(700);
    const now = await readText();
    const ok = now === word;
    console.log(`${ok ? '✓' : '✕'} ${addr}  → 牆上：${JSON.stringify(now)}`);
    if (ok) { found = tpl; break; }
  }
  console.log('');
  if (found) {
    // 留一句測試字幕 15 秒：分清楚是「字有改到但牆上看不到」（Arena 顯示設定）還是演出程式沒送
    const addr = found.replace('{L}', L);
    sock.send(osc.encode(addr, [['s', '字幕測試：牆上看得到這行嗎']]), t.port, t.host);
    console.log('牆上現在應該有一行「字幕測試：牆上看得到這行嗎」（15 秒後清掉）');
    console.log(`  看不到 → 字有改到，是 Arena 顯示的問題：第 ${L} 層第 1 格有沒有亮（在播）、這層 Opacity／B／Blend Mode、Text Block 的 Color／Size／Position Y`);
    console.log('  看得到 → 字幕通了；演出時沒字就看操作台 Log 有沒有「wall 字幕 …」那行\n');
    await sleep(15000);
    sock.send(osc.encode(addr, [['s', ' ']]), t.port, t.host);   // 清掉測試字
    const file = path.join(__dirname, '..', 'config.json');
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (raw.arena.text !== found) {
      raw.arena.text = found;
      fs.writeFileSync(file, JSON.stringify(raw, null, 2) + '\n');
      console.log(`找到了，已寫進 config.json 的 arena.text：\n  ${found}`);
      console.log('→ 關掉 interactive 的黑色視窗，重新雙擊「啟動-interactive-Windows.bat」，字幕就會用這個位址。');
    } else console.log('config.json 本來的位址就是對的：字幕位址沒問題。\n→ 字幕還是不出來的話，看操作台 wall 有沒有開（勾選）、via 是不是 osc。');
  } else {
    console.log('每個位址都改不到字。請在 wall 的 Arena 手動找：');
    console.log('  1. 上方選單 Shortcuts → Edit OSC（畫面會變色）');
    console.log(`  2. 點第 ${L} 層第 1 格的 Text Block，再點下方 Text Block 的「Text」文字欄`);
    console.log('  3. 右邊 Shortcuts 面板會出現一行 /composition/... 的位址 → 拍給 Claude');
    console.log(`  也確認 Arena → Preferences → OSC 的 Input port 是 ${t.port}`);
  }
  done();
})();
function done() { sock.close(); if (process.platform === 'win32') console.log('\n（按任意鍵關閉）'); }
