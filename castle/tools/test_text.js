// 現場測字幕：node tools/test_text.js
// 一步一步試著改 wall 第 26 層第 1 格 Text Block 的文字，印出 Arena 每一步怎麼回應。結果拍給 Claude。
'use strict';
const cfg = require('../server/config').load();
const C = require('../show/content');
const { ArenaHttp } = require('../server/arena-http');
const t = cfg.targets.wall, L = C.WALL_LAYERS.findIndex(l => l.name === 'sub') + 1;
const base = `http://${t.host}:${t.httpPort || 8080}/api/v1`, clip = `${base}/composition/layers/${L}/clips/1`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function req(method, url, body) {
  try {
    const r = await fetch(url, { method, signal: AbortSignal.timeout(3000), headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
    const txt = await r.text(); return { status: r.status, txt };
  } catch (e) { return { status: 'ERR ' + e.message, txt: '' }; }
}
async function now() { const r = await req('GET', clip); try { return JSON.stringify(JSON.parse(r.txt).video.sourceparams.Text.value); } catch { return `（讀不到：${r.status}）`; } }

(async () => {
  console.log(`wall = ${t.host}:${t.httpPort || 8080}  via=${t.via}  enabled=${t.enabled}`);
  console.log(`config 的 arena.text = ${JSON.stringify(cfg.arena.text)}`);
  console.log(`字幕層 = 第 ${L} 層第 1 格`);
  const g = await req('GET', clip);
  let sp = null; try { sp = JSON.parse(g.txt).video.sourceparams; } catch {}
  console.log(`\n[1] 讀 clip：${g.status}，Text 參數 ${sp && sp.Text ? 'id=' + sp.Text.id + '，現在 = ' + JSON.stringify(sp.Text.value) : '找不到'}`);
  if (!sp || !sp.Text) return console.log('→ 第 26 層第 1 格不是 Text Block？拍給 Claude');

  const a = await req('PUT', `${base}/parameter/by-id/${sp.Text.id}`, { value: '測試A' }); await sleep(300);
  console.log(`[2] by-id 改成「測試A」：${a.status} ${a.txt.slice(0, 80)} → 現在 = ${await now()}`);

  const b = await req('PUT', clip, { video: { sourceparams: { Text: { value: '測試B' } } } }); await sleep(300);
  console.log(`[3] 直接修改 clip 改成「測試B」：${b.status} ${b.txt.slice(0, 80)} → 現在 = ${await now()}`);

  const c = await req('PUT', clip, { video: { sourceparams: { Text: { id: sp.Text.id, value: '測試C' } } } }); await sleep(300);
  console.log(`[4] 直接修改（帶 id）改成「測試C」：${c.status} ${c.txt.slice(0, 80)} → 現在 = ${await now()}`);

  const logs = []; const ah = new ArenaHttp(m => logs.push(m));
  if (cfg.arena.text) {
    ah.send(t, cfg.arena.text.replace('{L}', L), [['s', '測試D：程式送的']]); await sleep(2500);
    console.log(`[5] 用演出程式送「測試D」→ 現在 = ${await now()}`);
    logs.forEach(l => console.log('    程式訊息：' + l));
  } else console.log('[5] 跳過：config 的 arena.text 是空的 → 演出時不會送字幕！');
  console.log('\n把這整個視窗拍給 Claude。（牆上現在應該顯示最後一個成功的「測試」字樣）');
})();
