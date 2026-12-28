// 一鍵建好 Arena 的圖層：透過 Arena 的 Webserver（REST API，port 8080）照 show/content.js 的圖層表
// 加圖層、加欄位、改圖層名稱、把 clips/ 的圖載進每一格（地板的影子、左右箭頭都是先畫好方向的圖，不用轉圖層）。
//
// 用法：操作台「Arena 一鍵建圖層」，或 npm run arena -- wall "C:\Users\...\wall\clips"
// 前提：Arena 開著 Preferences → Webserver；先開一個「新的空 composition」（Composition → New）。
// 圖檔路徑是「Arena 那台電腦」上的路徑（Arena 自己去讀檔），不是 interactive 這台的。
//
// API（官方 swagger）：POST /composition/layers/add、POST /composition/columns/add、
//   POST /composition/layers/{L}/clips/{C}/open（text/plain，內容是 file:///…）、PUT /composition/layers/{L}、
//   PUT /parameter/by-id/{id}。索引從 1 開始。
// 已在 Arena 7.29 實測：27 層、每格的圖、字幕 Text Block 都正確。其他版本每一步會回報成功或失敗，失敗的照 README 第 7 步手動補。
'use strict';
const C = require('../show/content');
const { nestBody } = require('./arena-http');
const SERIF = ['Noto Serif TC Medium', 'Noto Serif TC', 'Source Han Serif TC', '思源宋體'];   // 設計上的字幕字型（明體），要另外安裝
const FONTS = ['Microsoft JhengHei', 'Microsoft JhengHei UI', 'PingFang TC', 'Noto Sans TC', 'Noto Sans CJK TC', 'Microsoft YaHei', 'MingLiU'];   // 依序找第一個有的

function fileURL(dir, name, raw = false) {
  let d = String(dir).trim().replace(/^["']|["']$/g, '').replace(/\\/g, '/').replace(/\/+$/, '');
  const enc = raw ? (x => x) : encodeURIComponent;
  const parts = d.split('/').map((p, i) => (i === 0 && /^[A-Za-z]:$/.test(p)) ? p : enc(p));
  d = parts.join('/');
  return 'file:///' + d.replace(/^\/+/, '') + '/' + enc(name);
}
// Arena 開檔的寫法：有的版本要編碼過的網址、有的要原樣路徑、有的不要 file://。第一個成功的就一直用
const OPEN_FORMATS = [
  ['編碼網址', (dir, f) => fileURL(dir, f)],
  ['原樣網址', (dir, f) => fileURL(dir, f, true)],
  ['Windows 路徑', (dir, f) => String(dir).trim().replace(/^["']|["']$/g, '').replace(/[\\/]+$/, '') + '\\' + f],
];

async function setup(t, which, dir, { dry = false, log = console.log } = {}) {
  const layers = which === 'floor' ? C.FLOOR_LAYERS : C.WALL_LAYERS;
  const base = `http://${t.host}:${t.httpPort || 8080}/api/v1`;
  const res = { ok: 0, fail: [], manual: [] };
  const req = async (method, path, body, type = 'application/json', opt = {}) => {
    if (dry) { log(`（不送出）${method} ${path}${body !== undefined ? '  ' + (typeof body === 'string' ? body : JSON.stringify(body)) : ''}`); return null; }
    // 開檔（尤其影片）Arena 要讀完才回：等久一點；其他請求 10 秒
    const ms = /\/open$/.test(path) ? (opt.openMs || 60000) : 10000;
    let r;
    try {
      r = await fetch(base + path, { method, signal: AbortSignal.timeout(ms), headers: body !== undefined ? { 'Content-Type': type } : undefined,
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
    } catch (e) {
      if (e.name === 'TimeoutError') throw new Error(`${method} ${path} 等了 ${ms / 1000} 秒沒回應（Arena 還在載入檔案，或連不到 ${t.host}:${t.httpPort || 8080}）`);
      throw new Error(`${method} ${path} 連不到（${e.cause?.code || e.message}）：檢查 wall 的 Arena → Preferences → Webserver 有勾、防火牆`);
    }
    if (!r.ok) throw new Error(`${method} ${path} → ${r.status} ${(await r.text()).slice(0, 120)}`);
    const txt = await r.text(); return txt ? JSON.parse(txt) : null;
  };
  // 設一個 clip 參數：先用 by-id；這版 Arena 沒有 by-id（404）就改成直接修改整個 clip（只帶這個參數）
  // 設一個 clip 參數：先「直接修改整個 clip」（Arena 7.16 的 by-id 會回成功卻不改文字），不行再用 by-id；改完讀回來確認
  const setClipParam = async (scope, key, p, v) => {
    try { await req('PUT', scope, nestBody(['video', 'sourceparams', key], v)); }
    catch (e) { await req('PUT', `/parameter/by-id/${p.id}`, { value: v }); }
    if (dry) return;
    const got = (await req('GET', scope))?.video?.sourceparams?.[key]?.value;
    if (got !== undefined && String(got) !== String(v)) {
      await req('PUT', `/parameter/by-id/${p.id}`, { value: v }).catch(() => {});
      const again = (await req('GET', scope))?.video?.sourceparams?.[key]?.value;
      if (again !== undefined && String(again) !== String(v)) throw new Error(`${key} 送出去了但 Arena 沒改（現在是 ${JSON.stringify(again)}）`);
    }
  };
  // 開一個檔：已經是這個檔就跳過；送出後不管有沒有回應，都讀回來看檔案到底有沒有載進去
  // （手動拖得進去、程式卻卡住時，多半是開檔寫法不合這版 Arena：輪流試，成功的寫法後面一直用）
  let fmt = null;
  const clipName = async (L, Cn) => { try { return String((await req('GET', `/composition/layers/${L}/clips/${Cn}`))?.name?.value || ''); } catch { return ''; } };
  const isIt = (n, f) => { const b = f.replace(/\.[^.]+$/, '').toLowerCase(); n = n.toLowerCase(); return !!n && (n === b || n.startsWith(b) || n.includes(f.toLowerCase())); };
  const openClip = async (L, Cn, f) => {
    if (dry) return req('POST', `/composition/layers/${L}/clips/${Cn}/open`, fileURL(dir, f), 'text/plain');
    if (isIt(await clipName(L, Cn), f)) return;                    // 上次已經載好
    const tries = fmt ? [fmt] : OPEN_FORMATS;
    const video = /\.(mp4|mov)$/i.test(f);
    let last;
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    for (const t of tries) {
      last = null;
      // 送出開檔，同時每半秒看格子：檔案一出現就算成功（有的版本載好了卻不回應）
      let done = false;
      const post = req('POST', `/composition/layers/${L}/clips/${Cn}/open`, t[1](dir, f), 'text/plain', { openMs: fmt ? (video ? 60000 : 20000) : (video ? 30000 : 12000) })
        .catch(e => { last = e; }).finally(() => { done = true; });
      let ok = false;
      while (!done && !ok) { await sleep(500); ok = isIt(await clipName(L, Cn), f); }
      for (let k = 0; !ok && k < 6; k++) { ok = isIt(await clipName(L, Cn), f); if (!ok) await sleep(500); }   // 回應後再等最多 3 秒
      if (ok) { if (!fmt) { fmt = t; log(`   （這台 Arena 用「${t[0]}」寫法開檔）`); } return; }
      await post;
      if (!last) last = new Error(`POST /composition/layers/${L}/clips/${Cn}/open 回了成功，但格子裡沒有 ${f}（Arena 找不到檔案？）`);
      if (!fmt) log(`   「${t[0]}」寫法沒成功：${last.message}`);
    }
    throw last;
  };
  // 字幕 Text Block：格子裡已經有文字參數就跳過；送出後一樣讀回來確認（7.16 載好了可能不回）
  const hasText = async (L, Cn) => { try { const v = (await req('GET', `/composition/layers/${L}/clips/${Cn}`))?.video?.sourceparams; return !!(v && (v.Text || v.Font)); } catch { return false; } };
  const openText = async (L, Cn, name) => {
    const path = `/composition/layers/${L}/clips/${Cn}/open`, body = `source:///video/${encodeURIComponent(name || 'Text Block')}`;
    if (dry) return req('POST', path, body, 'text/plain');
    if (await hasText(L, Cn)) return;
    let last = null, done = false, ok = false;
    const post = req('POST', path, body, 'text/plain', { openMs: 15000 }).catch(e => { last = e; }).finally(() => { done = true; });
    while (!done && !ok) { await new Promise(r => setTimeout(r, 500)); ok = await hasText(L, Cn); }
    for (let k = 0; !ok && k < 6; k++) { ok = await hasText(L, Cn); if (!ok) await new Promise(r => setTimeout(r, 500)); }
    if (ok) return;
    await post;
    throw new Error(`${(last && last.message) || '回了成功但格子裡沒有 Text Block'}。請手動：Arena 左下 Sources → 把 Text Block 拖到第 ${L} 層第 ${Cn} 格，再按一次「建立」（會接著設字型、位置）`);
  };
  let stuck = false;   // 開檔等不到回應：Arena 多半被一個對話框擋住（或路徑不對），後面的不要再一個一個空等
  const step = async (what, fn) => {
    if (stuck) return;
    try { await fn(); res.ok++; } catch (e) {
      res.fail.push(`${what}：${e.message}`); log(`✕ ${what}：${e.message}`);
      // 只有「第一個圖檔就開不了」才停（每種寫法都不行，後面一定也不行）；之後偶爾一個影片逾時就跳過那格繼續
      if (!fmt && !/Text Block/.test(e.message) && /秒沒回應/.test(e.message) && /\/open/.test(e.message)) {
        stuck = true;
        log('!! 停在這裡：Arena 開這個檔一直沒回。請看 Arena 那台的螢幕：');
        log('   1. 有沒有跳出視窗（找不到檔案、存檔提醒、更新通知…）→ 關掉它');
        log('   2. 路徑要是「Arena 那台電腦」上 clips 資料夾的路徑（在那台的檔案總管網址列複製），不是 interactive 的');
        log('   3. 在 Arena 手動把 clips 裡的一張圖拖進任一格，看會不會卡住');
        log('   處理完再按一次「建立」（已經建好的層會跳過，接著做）');
      }
    }
  };

  log(`== Arena 一鍵建圖層：${which}（${t.host}:${t.httpPort || 8080}），圖檔在 ${dir}`);
  // 1. 現在的 composition 有幾層、幾欄
  let comp = { layers: [], columns: [] };
  if (!dry) {
    try { comp = await req('GET', '/composition'); }
    catch (e) { log(`✕ 連不到 Arena 的 Webserver：${e.message}`); log('   檢查：IP 對嗎？Arena 的 Preferences → Webserver 有開嗎？'); res.fail.push('連不到 Arena'); return res; }
  }
  const nL = (comp.layers || []).length, nC = (comp.columns || []).length;
  const needC = Math.max(...layers.map(l => l.clips.length));
  log(dry ? `（不送出模式：不讀 Arena，假設是空的 composition）要 ${layers.length} 層、至少 ${needC} 欄` : `現在 ${nL} 層、${nC} 欄；要 ${layers.length} 層、至少 ${needC} 欄`);
  if (nL > layers.length) log(`!! composition 已經有 ${nL} 層，比需要的多。建議先 Composition → New 開一個空的再跑一次（多的層會被保留在最上面，可能擋住畫面）`);

  // 2. 補圖層、補欄位（加在最後面）
  for (let i = nL; i < layers.length; i++) await step(`加第 ${i + 1} 層`, () => req('POST', '/composition/layers/add'));
  for (let i = nC; i < needC; i++) await step(`加第 ${i + 1} 欄`, () => req('POST', '/composition/columns/add'));

  // 3. 每層：改名、載圖
  let sources = null;
  for (const [i, layer] of layers.entries()) {
    const L = i + 1;
    await step(`第 ${L} 層改名 ${layer.name}`, () => req('PUT', `/composition/layers/${L}`, { name: { value: layer.name } }));
    for (const [j, clip] of layer.clips.entries()) {
      const Cn = j + 1;
      if (clip === 'subtitle') {           // 字幕：Arena 的 Text Block（不是圖檔）
        if (sources === null) sources = dry ? [] : await req('GET', '/sources').catch(() => []);
        const name = findSource(sources, /text\s*block|textblock/i) || findSource(sources, /text/i);
        if (!name && !dry) { res.manual.push(`第 ${L} 層（${layer.name}）第 ${Cn} 格：字幕 Text Block 要手動加（Sources → Text Block）`); continue; }
        const nf = res.fail.length;
        await step(`第 ${L} 層第 ${Cn} 格：字幕 Text Block`, () => openText(L, Cn, name));
        if (res.fail.length > nf) continue;   // Text Block 沒放進去：字型、位置先不設（手動放好再按一次「建立」）
        // 預設字型 Arial 沒有中文，字幕會變成方格：換成有中文的字型（優先思源宋體；沒裝就用 Windows 都有的微軟正黑體）
        await step(`第 ${L} 層第 ${Cn} 格：字幕字型換成中文字型`, async () => {
          if (dry) return req('PUT', `/parameter/by-id/<字幕的 Font>`, { value: FONTS[0] });
          const font = (await req('GET', `/composition/layers/${L}/clips/${Cn}`)).video?.sourceparams?.Font;
          if (!font) throw new Error('找不到 Text Block 的 Font');
          // 有裝思源宋體（wall.zip 的 fonts/安裝字型-Windows.bat）就用它；Arena 沒列出字型清單時不冒險，用一定有的微軟正黑體
          const pick = font.options ? [...SERIF, ...FONTS].find(f => font.options.includes(f)) : FONTS[0];
          if (!pick) throw new Error('這台電腦沒有中文字型（' + FONTS.join('、') + '）');
          await setClipParam(`/composition/layers/${L}/clips/${Cn}`, 'Font', font, pick);
        });
        // 位置：靠上、往下 9%、寬 84%（和模擬器一樣，不擋住畫面中間的人物）。現場不好看再調 Position Y
        await step(`第 ${L} 層第 ${Cn} 格：字幕放上方`, async () => {
          if (dry) return req('PUT', `/parameter/by-id/<字幕的 AlignmentVertically／Position Y／Line Width>`, { value: 'Top' });
          const sp = (await req('GET', `/composition/layers/${L}/clips/${Cn}`)).video?.sourceparams || {};
          const cv = comp.video || {}, W = cv.width?.value || 1920, H = cv.height?.value || 1080;
          if (sp.AlignmentVertically) {             // 7.29：靠上對齊，往下 9%
            for (const [k, v] of [['AlignmentVertically', 'Top'], ['Position Y', Math.round(H * 0.09)]]) await setClipParam(`/composition/layers/${L}/clips/${Cn}`, k, sp[k], v);
          } else {                                   // 7.16 沒有垂直對齊：位置不猜，到現場手動調
            res.manual.push(`第 ${L} 層字幕：這版 Arena 不能自動放上方，在 Text Block 的 Position Y 手動把字幕移到畫面上方`);
          }
          if (sp['Line Width']) await setClipParam(`/composition/layers/${L}/clips/${Cn}`, 'Line Width', sp['Line Width'], Math.round(Math.min(W * 0.84, sp['Line Width'].max || 1e9)));
        });
        // 預設文字（英文單字）清掉，不然開演前牆上會一直掛著
        await step(`第 ${L} 層第 ${Cn} 格：字幕預設文字清空`, async () => {
          if (dry) return req('PUT', `/parameter/by-id/<字幕的 Text>`, { value: ' ' });
          const sp = (await req('GET', `/composition/layers/${L}/clips/${Cn}`)).video?.sourceparams || {};
          const key = Object.keys(sp).find(k => /^(text|lines)$/i.test(k));
          if (!key) throw new Error('找不到 Text Block 的 Text');
          try { await setClipParam(`/composition/layers/${L}/clips/${Cn}`, key, sp[key], ' '); }
          catch (e) {   // Arena 7.16：HTTP 改不了 Text Block 的字，但字幕本來就走 OSC：按「重送狀態」就會用 OSC 清掉
            if (t.via !== 'osc') throw e;
            res.manual.push(`第 ${L} 層字幕：預設文字（Resolume）這版 Arena 用 HTTP 清不掉，建完按操作台「⟳ 重送狀態」就會用 OSC 清掉`);
          }
        });
        continue;
      }
      await step(`第 ${L} 層第 ${Cn} 格：${C.clipFile(clip)}`, () => openClip(L, Cn, C.clipFile(clip)));
    }
  }

  res.manual.push(
    which === 'wall' ? '構圖：Composition 解析度設 16:9（1920×1080，跟場館投影一樣）' : '構圖：Composition 解析度照地板投影機',
    '每層的混合模式確認是 Alpha、不透明度 100%；圖都是 1920×1080，剛好填滿畫面（composition 不用縮放）',
    ...(which === 'wall' ? ['qr 那層：把 QR code 縮小、移到畫面上方', '字幕 Text Block：已自動換中文字型、放上方；到現場看投影，太高或太低就調 Position Y'] : []),
    '最後 Composition → Save 存檔',
  );
  log(`== 完成：成功 ${res.ok} 步、失敗 ${res.fail.length} 步`);
  if (res.fail.length) log('失敗的照 README 第 7 步手動補：\n  ' + res.fail.join('\n  '));
  log('還要手動做：\n  ' + res.manual.join('\n  '));
  return res;
}

// GET /sources 的格式沒有文件：遞迴找名字符合的來源
function findSource(json, re) {
  let hit = null;
  (function walk(o) {
    if (hit || !o || typeof o !== 'object') return;
    if (Array.isArray(o)) return o.forEach(walk);
    const n = typeof o.name === 'string' ? o.name : o.name && typeof o.name.value === 'string' ? o.name.value : null;
    if (n && re.test(n)) { hit = n; return; }
    Object.values(o).forEach(walk);
  })(json);
  return hit;
}

// 不重建、只修正：每層 Opacity 100%、Blend Mode Alpha、不 Bypass；每格 Opacity 100%。
// 現場遇過：圖層預設混合模式不是 Alpha（蠟燭、人像、鐘看起來半透明）、bg 層透明度被動過
async function fixLayers(t, which, { log = console.log } = {}) {
  const layers = which === 'floor' ? C.FLOOR_LAYERS : C.WALL_LAYERS;
  const base = `http://${t.host}:${t.httpPort || 8080}/api/v1`;
  const req = async (method, path, body) => {
    const r = await fetch(base + path, { method, signal: AbortSignal.timeout(8000), headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
    if (!r.ok) throw new Error(`${method} ${path} → ${r.status}`);
    const x = await r.text(); return x ? JSON.parse(x) : null;
  };
  log(`== ${which}：修正透明度（不重建、不換檔）`);
  let comp;
  try { comp = await req('GET', '/composition'); } catch (e) { log(`✕ 連不到 ${t.host}:${t.httpPort || 8080}：${e.message}`); return { ok: 0, bad: ['連不到'] }; }
  const bad = []; let ok = 0;
  const n = Math.min(layers.length, (comp.layers || []).length);
  for (let i = 0; i < n; i++) {
    const L = i + 1, name = layers[i].name, cur = comp.layers[i];
    try {
      await req('PUT', `/composition/layers/${L}`, { bypassed: { value: false }, video: { opacity: { value: 1 }, mixer: { 'Blend Mode': { value: 'Alpha' } } } });
      const got = await req('GET', `/composition/layers/${L}`);
      const bm = got?.video?.mixer?.['Blend Mode']?.value, op = got?.video?.opacity?.value, by = got?.bypassed?.value;
      const was = `${cur?.video?.mixer?.['Blend Mode']?.value ?? '?'}／${Math.round((cur?.video?.opacity?.value ?? 1) * 100)}%`;
      if ((bm !== undefined && bm !== 'Alpha') || (op !== undefined && op < 0.99) || by === true) { bad.push(`第 ${L} 層 ${name}`); log(`✕ 第 ${L} 層 ${name}：送了但沒改到（現在 ${bm}／${Math.round((op ?? 1) * 100)}%${by ? '／Bypass' : ''}）→ 手動改`); }
      else { ok++; if (!/^Alpha／100%$/.test(was)) log(`   第 ${L} 層 ${name}：${was} → Alpha／100%`); }
      // 每格的 Opacity 也拉回 100%（有東西的格子才改）
      for (const [j, c] of (cur.clips || []).entries()) {
        const o = c?.video?.opacity?.value;
        if (o !== undefined && o < 0.99) { await req('PUT', `/composition/layers/${L}/clips/${j + 1}`, { video: { opacity: { value: 1 } } }); log(`   第 ${L} 層第 ${j + 1} 格：Opacity ${Math.round(o * 100)}% → 100%`); }
      }
    } catch (e) { bad.push(`第 ${L} 層 ${name}`); log(`✕ 第 ${L} 層 ${name}：${e.message}`); }
  }
  if ((comp.layers || []).length > layers.length) log(`!! composition 有 ${comp.layers.length} 層，比需要的 ${layers.length} 層多：多的層沒動，可能蓋住畫面`);
  log(`== 完成：${ok} 層 OK${bad.length ? `、${bad.length} 層要手動（點層名稱 → Blend Mode 選 Alpha、Opacity 拉滿、B 不要亮）：${bad.join('、')}` : ''}`);
  return { ok, bad };
}

module.exports = { setup, fileURL, fixLayers };
