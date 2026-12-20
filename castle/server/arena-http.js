// Arena 的 HTTP（REST API）控制：場館不讓開 OSC Input 時的備案。
// 在 config.json 的 wall／floor 加 "via": "http"（和 "httpPort": 8080），bus 送出的同一組 OSC 位址會在這裡翻成 REST 呼叫：
//   .../layers/L/clips/C/connect 1   → POST /api/v1/composition/layers/L/clips/C/connect
//   .../layers/L/clear 1             → POST /api/v1/composition/layers/L/clear
//   .../layers/L/video/opacity v     → PUT  /api/v1/composition/layers/L  {video:{opacity:{value:v}}}
//   其他參數（旋轉、字幕文字、亮度）  → 先 GET 圖層／clip 的 JSON 找到參數 id，再 PUT /api/v1/parameter/by-id/<id>
// Arena 那邊要開：Preferences → Webserver → Enable（場館的 TD 本來就是這樣控制，通常已經開著）。
// API 說明頁：http://<Arena 的 IP>:8080/api/docs/
'use strict';

const norm = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');

class ArenaHttp {
  constructor(log) {
    this.log = log || (() => {});
    this.ids = new Map();        // "host:port|scope|address" → { id, min, max }
    this.busy = new Map();       // 同一個參數上一個請求還沒回來時，只留最新的值（地板旋轉每 50ms 送一次）
    this.lastErr = 0;
    this.unsupported = new Set();   // by-id 404、又不能直接修改的參數
  }
  base(t) { return `http://${t.host}:${t.httpPort || 8080}/api/v1`; }

  async _req(method, url, body) {
    const r = await fetch(url, {
      method, signal: AbortSignal.timeout(1500),
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!r.ok) throw new Error(`${method} ${url.replace(/^http:\/\/[^/]+/, '')} → ${r.status}`);
    const txt = await r.text();
    return txt ? JSON.parse(txt) : null;
  }
  _err(e) {
    const now = Date.now();
    if (now - this.lastErr > 3000) { this.lastErr = now; this.log('!! Arena HTTP：' + e.message); }
  }

  // 和 osc.send 一樣的參數
  send(t, address, args = []) {
    const v = args.length ? args[0][1] : undefined;
    const m = address.match(/^\/composition\/layers\/(\d+)(\/.*)?$/);
    if (!m) return this._err(new Error('不認得的位址 ' + address));
    const L = m[1], rest = m[2] || '', B = this.base(t) + '/composition/layers/' + L;
    let c;
    if ((c = rest.match(/^\/clips\/(\d+)\/connect$/))) { if (v) this._fire(B + `/clips/${c[1]}/connect`, () => this._req('POST', B + `/clips/${c[1]}/connect`)); return; }
    if (rest === '/clear') { if (v) this._fire(B + '/clear', () => this._req('POST', B + '/clear')); return; }
    if (rest === '/video/opacity') { this._fire(B + '|op', () => this._req('PUT', B, { video: { opacity: { value: Number(v) } } })); return; }
    this._fire(t.host + address, () => this._param(t, address, L, rest, v));
  }

  // 同一個 key 正在送：記下最新的值，送完再補一次
  _fire(key, fn) {
    if (this.busy.has(key)) { this.busy.set(key, fn); return; }
    this.busy.set(key, null);
    const run = f => f().catch(e => this._err(e)).finally(() => {
      const next = this.busy.get(key);
      if (next) { this.busy.set(key, null); run(next); } else this.busy.delete(key);
    });
    run(fn);
  }

  // 一般參數：找到 id 後用 by-id 設值。OSC 的數值是 0–1，REST 是實際單位，有 min／max 就換算回去
  async _param(t, address, L, rest, v) {
    const k = `${t.host}:${t.httpPort || 8080}|${address}`;
    if (this.unsupported.has(k)) return;                 // 這版 Arena 改不了這個參數：已經說過一次，不再試
    let p = this.ids.get(k);
    if (!p) {
      const c = rest.match(/^\/clips\/(\d+)(\/.*)$/);
      const scope = this.base(t) + '/composition/layers/' + L + (c ? '/clips/' + c[1] : '');
      p = findParam(await this._req('GET', scope), (c ? c[2] : rest).split('/').filter(Boolean));
      if (!p) throw new Error(`在第 ${L} 層找不到 ${address} 對應的參數（Arena 裡有加那個效果嗎？）`);
      p.scope = scope;
      this.ids.set(k, p);
    }
    let val = v;
    if (typeof v === 'number' && typeof p.min === 'number' && typeof p.max === 'number') val = p.min + v * (p.max - p.min);
    // 有些 Arena 版本沒有 /parameter/by-id（回 404）：改成「直接修改整個 clip／圖層」，只帶這個參數的路徑
    // （透明度一直都是這樣改的，場館實測可以）。試成功一次就記住，之後都走這條
    if (p.nested) return this._req('PUT', p.scope, nestBody(p.path, val));
    // 路徑都是名字（例如字幕的 video/sourceparams/Text）：先用「直接修改」。Arena 7.16 的 by-id 會回成功、卻不改字幕文字
    if (!p.triedNested && p.path && p.path.every(x => typeof x === 'string')) {
      p.triedNested = true;
      try { await this._req('PUT', p.scope, nestBody(p.path, val)); p.nested = true; this.log(`Arena HTTP：${address.split('/').pop()} 用直接修改送出`); return; }
      catch (e) { this.log(`Arena HTTP：${address.split('/').pop()} 直接修改不行（${e.message}），改用 by-id`); }
    }
    try { await this._req('PUT', `${this.base(t)}/parameter/by-id/${p.id}`, { value: val }); }
    catch (e) {
      if (/→ 404$/.test(e.message) && p.path && p.path.every(x => typeof x === 'string')) {
        await this._req('PUT', p.scope, nestBody(p.path, val));
        p.nested = true; this.log(`Arena HTTP：這版 Arena 不支援 by-id，${address.split('/').pop()} 改用直接修改（可以用）`);
        return;
      }
      if (/→ 404$/.test(e.message)) {                    // 參數在效果清單（陣列）裡，沒辦法直接修改：這版 Arena 做不到，略過
        this.unsupported.add(k); this.log(`Arena HTTP：這版 Arena 改不了 ${address.split('/').pop()}（例如地板轉圈），這個效果略過，其他照常`);
        return;
      }
      this.ids.delete(k); throw e;   // 圖層內容換過，id 可能失效：下次重新找
    }
  }

  // 檢查 Arena 的網頁伺服器有沒有回應
  async ping(t) {
    try { const r = await this._req('GET', this.base(t) + '/product'); return { ok: true, name: r && r.name ? `${r.name} ${r.major ?? ''}.${r.minor ?? ''}` : 'Arena' }; }
    catch (e) { return { ok: false, err: e.name === 'TimeoutError' ? '逾時' : e.message }; }
  }
}

// 在 Arena 回傳的 JSON 裡找參數：最後一段（例如 rotationz、lines、brightness）要對上參數名稱，
// 前面幾段（transform、effects…）出現在路徑上越多，越優先。
function findParam(json, segs) {
  const want = norm(segs[segs.length - 1]), ctx = segs.slice(0, -1).map(norm).filter(s => !['video', 'params', 'source', 'effects', 'clips'].includes(s));
  const found = [];
  (function walk(o, path, keys) {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) { o.forEach((x, i) => walk(x, path, [...keys, i])); return; }
    const here = path + '/' + norm(o.name || '');
    for (const [key, val] of Object.entries(o)) {
      if (val && typeof val === 'object' && 'id' in val && 'value' in val && 'valuetype' in val) {
        const nk = norm(key);
        if (nk === want || (want === 'lines' && nk === 'text')) found.push({ id: val.id, min: val.min, max: val.max, path: [...keys, key], score: ctx.filter(s => (here + '/' + nk).includes(s)).length, exact: nk === want });
      } else walk(val, here + '/' + norm(key), [...keys, key]);
    }
  })(json, '', []);
  found.sort((a, b) => (b.exact - a.exact) || (b.score - a.score));
  return found[0] || null;
}

// ['video','sourceparams','Text'] + 值 → { video: { sourceparams: { Text: { value: 值 } } } }
function nestBody(path, v) { return path.reduceRight((acc, k) => ({ [k]: acc }), { value: v }); }

module.exports = { ArenaHttp, findParam, nestBody };
