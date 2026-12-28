// 指令匯流排：流程（engine）只呼叫這裡的高階指令，這裡負責翻成各台電腦聽得懂的 OSC，
// 同時把同一個指令廣播給網頁模擬器，並記錄到操作台的 log。
//
//   engine ──> bus ──┬─> PD（sound 電腦）      /sound/...
//                    ├─> QLab（sound 電腦）     /cue/<id>/start   （config.soundVia 指定的聲音）
//                    ├─> Arena（wall 電腦）     /composition/layers/...
//                    ├─> Arena（floor 電腦）    /composition/layers/...
//                    └─> 網頁模擬器＋操作台 log  （WebSocket）
'use strict';
const osc = require('./osc');
const { ArenaHttp } = require('./arena-http');
const fs = require('fs');
const path = require('path');
const SOUND_DIR = path.join(__dirname, '..', 'sound');
// 同時最多幾個音效（不含背景音樂）。重要的優先：台詞、鐘 3 ＞ 線索、驚嚇、把戲 2 ＞ 其他氣氛音 1
const PRI2 = new Set(['shriek', 'bang', 'steps_run', 'breath', 'slam', 'clock_odd', 'p_thanks']);
const C = require('../show/content');
// 音量：每個聲音的自動補償（tools/loudness.py 量的）＋三類的混音（操作台可以即時調，存在 mix.json）
const MIX_FILE = path.join(__dirname, '..', 'mix.json');
// 混音分類（操作台每類一個拉桿，dB）。預設值照 12/27 小黑盒彩排的回饋：
// 驚嚇用到最大聲、表決倒數大聲一點、開場火焰／大廳哭聲／地窖敲磚太小聲、禮拜堂全部大聲一點
const MIX_CATS = [
  ['line',    '打字聲（台詞）',     -3, id => !!C.LINES[id]],
  ['bgm',     '背景音樂',           -3, id => /^amb_/.test(id)],
  ['env',     '環境音（隨機事件）',  0, id => /^ev_/.test(id)],
  ['scare',   '驚嚇',               12, id => ['shriek', 'bang', 'steps_run', 'breath', 'scream_far', 'steps_behind', 'trapped'].includes(id)],
  ['vote',    '表決倒數（鐘擺）',    6, id => id === 'pendulum'],
  ['opening', '開場（門、電話、鐘樓）', 0, id => ['door_creak', 'phone_ring', 'phone_static', 'clock12', 'slam'].includes(id)],
  ['fire',    '開場火焰',            6, id => id === 'fire_old'],
  ['cry',     '大廳：女人哭泣',      6, id => ['w_sob', 'res_hall_A'].includes(id)],
  ['hall',    '大廳：其他',          0, id => /hall/.test(id) || id === 'm_laugh'],
  ['knock',   '地窖：敲磚',          6, id => /^knock_/.test(id)],
  ['cellar',  '地窖：其他',          0, id => /cellar/.test(id)],
  ['chapel',  '禮拜堂',              3, id => /chapel/.test(id)],
  ['move',    '走路／轉場',          0, id => ['walk', 'stairs', 'dawn'].includes(id)],
  ['hint',    '提示音（叮、亂報時）', 0, id => ['ding', 'clock_odd'].includes(id)],
  ['bell',    '鐘聲（答對／答錯的鐘）', 0, id => /^bell_/.test(id)],
];
const MIX_DEFAULT = Object.fromEntries(MIX_CATS.map(c => [c[0], c[2]]));
const HEADROOM = -0.5;   // 拉桿再大，波峰也不超過 −0.5 dBFS（不爆音）：驚嚇 +12 就是「不爆音的最大聲」
const AMB_BASE = 0.35;                               // 底噪原本固定的音量
const dbLin = db => Math.pow(10, db / 20);
function readJSON(p) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } }

// 把一句話切成每行最多 n 個字（回傳每個字後面可能接著換行的陣列，打字效果照樣一個字一個字長出來）
// 只有超過 n 個字的才拆；拆的時候平均分、優先斷在標點或全形空白後面，行首不會是標點
function wrapLines(chars, n) {
  if (!n || chars.length <= n) return chars;
  const out = chars.slice(), total = chars.length, BREAK = '，。、？！…；：」）　', NOHEAD = '，。、？！…；：」）—';
  let start = 0;
  while (total - start > n) {
    const per = Math.ceil((total - start) / Math.ceil((total - start) / n)), target = start + per - 1;
    const lo = start + Math.ceil(per * 0.5) - 1, hi = Math.min(start + n - 1, total - 2);
    let cut = -1;
    for (let k = lo; k <= hi; k++) if (BREAK.includes(chars[k]) && !NOHEAD.includes(chars[k + 1]) && (cut < 0 || Math.abs(k - target) < Math.abs(cut - target))) cut = k;
    if (cut < 0) { cut = Math.min(target, hi); while (cut > lo && NOHEAD.includes(chars[cut + 1])) cut--; }
    out[cut] = chars[cut] === '　' ? '\n' : out[cut] + '\n'; start = cut + 1;
  }
  return out;
}

class Bus {
  constructor(config, hub) {
    this.cfg = config;
    this.hub = hub;
    this.wallState = {};    // 圖層名 → 目前的 clip
    this.floorState = {};
    this.floor = { tint: null, shadow: null, arrows: {}, fx: null, dim: 0 };
    this.wall = { bg: null, els: [], tone: null, fx: null };
    this.amb = null;
    this.spinTimer = null;
    this.hlTimers = new Set();
    this.subTimers = [];
    this.active = [];       // 正在響的音效：{ id, pri, end, bell }
    const loud = readJSON(path.join(SOUND_DIR, '_loudness.json')) || {};
    this.norm = loud.db || {}; this.peak = loud.peak || {};
    const saved = readJSON(MIX_FILE) || {};
    if (saved.amb != null && saved.bgm == null) saved.bgm = saved.amb;   // 舊版 mix.json（line／sfx／amb 三類）
    if (saved.cats !== 2) { for (const k of Object.keys(saved)) if (k !== 'line' && k !== 'bgm') delete saved[k]; }   // 舊版的「音效」一類不沿用，改用新的預設
    delete saved.cats;
    this.mix = { ...MIX_DEFAULT, ...(config.mix || {}), ...saved };
    this.durCache = {};
    this.arenaHttp = new ArenaHttp(m => hub.log(m, false));
    for (const R of Object.values(C.ROOMS)) for (const o of Object.values(R.opts)) { PRI2.add(o.snd); PRI2.add(o.res); }
  }
  _dur(id) {               // 從 WAV 檔頭讀長度（秒）；換成正式錄音也會自動更新
    const f = path.join(SOUND_DIR, id + '.wav');
    try {
      const st = fs.statSync(f), c = this.durCache[id];
      if (c && c.m === st.mtimeMs) return c.d;
      const b = fs.readFileSync(f); let rate = 48000, ch = 1, bits = 16, data = 0;
      for (let i = 12; i < b.length - 8;) { const tag = b.toString('ascii', i, i + 4), n = b.readUInt32LE(i + 4);
        if (tag === 'fmt ') { ch = b.readUInt16LE(i + 10); rate = b.readUInt32LE(i + 12); bits = b.readUInt16LE(i + 22); }
        if (tag === 'data') { data = n; break; } i += 8 + n + (n & 1); }
      const d = data / (rate * ch * bits / 8) || 3; this.durCache[id] = { m: st.mtimeMs, d }; return d;
    } catch { return 3; }
  }
  _pri(id) { return C.LINES[id] ? 3 : PRI2.has(id) ? 2 : 1; }
  // 已經有兩個在響：新的比較重要（或一樣重要且是線索以上）就把最不重要、最舊的淡出；否則新的不播
  _admit(id, pri, dur, bell) {
    const now = Date.now(), max = this.cfg.show.maxSounds ?? 2;
    this.active = this.active.filter(a => a.end > now);
    if (this.active.length >= max) {
      const cand = this.active.filter(a => !a.bell).sort((a, b) => a.pri - b.pri || a.start - b.start)[0];
      if (!cand || !(pri > cand.pri || (pri === cand.pri && pri >= 2))) { this.hub.log(`（同時太多聲音，略過 ${id}）`, false); return false; }
      this.stop(cand.id, 150); this.active = this.active.filter(a => a !== cand);
    }
    this.active.push({ id, pri, start: now, end: now + dur * 1000 / (this.speed || 1), bell });   // 排練加速時，長度也跟著縮
    return true;
  }
  killTimers() { clearInterval(this.spinTimer); this.spinTimer = null; this.hlTimers.forEach(clearTimeout); this.hlTimers.clear(); this._subClear(); }
  _subClear() { this.subTimers.forEach(clearTimeout); this.subTimers = []; }
  // Arena 的旋轉值：0–1 對應 −180°～+180°，0.5 才是 0°
  _rot(deg) { return (((deg + 180) % 360 + 360) % 360) / 360; }

  // ---------- 底層 ----------
  _osc(target, address, args = [], quiet) {
    const t = this.cfg.targets[target];
    const line = `${target} ${address} ${args.map(a => a[1]).join(' ')}`.trim();
    if (!quiet) this.hub.log(line, t && t.enabled);
    if (t && t.enabled) this._out(target, address, args);
  }
  // 真正送出：wall／floor 設 via: "http" 時改走 Arena 的 REST API（見 arena-http.js），其他都是 OSC
  _out(target, address, args) {
    const t = this.cfg.targets[target];
    if (t.via === 'http' && (target === 'wall' || target === 'floor')) this.arenaHttp.send(t, address, args);
    else osc.send(t.host, t.port, address, args);
  }
  _sim(msg) { this.hub.toSims(msg); }
  _via(id) { return (this.cfg.soundVia.qlab || []).includes(id) ? 'qlab' : this.cfg.soundVia.default; }

  // ---------- 聲音 ----------
  // opts: az, el, gain, loop, tell（帶屋主的破綻：1＝回音＋叮、2＝只有回音；0.4 秒後從反方向再響一次＋叮，由 PD 做）
  play(id, opts = {}) {
    const line = C.LINES[id];
    const az = opts.az ?? (line && line.az) ?? 0;
    const el = opts.el ?? (line && line.el) ?? 0;
    const gain = (opts.gain ?? 1) * this._level(id);
    const loop = opts.loop ? 1 : 0, tell = opts.tell === 2 ? 2 : opts.tell ? 1 : 0;   // 1＝回音＋叮，2＝只有回音
    if (!C.LINES[id] && !C.SFX[id]) this.hub.log('!! 未知的聲音 ' + id, false);
    if (!this._admit(id, this._pri(id), this._dur(id) + (tell ? 0.5 : 0), false)) return;
    if (this._via(id) === 'qlab') this._osc('qlab', `/cue/${id}/start`);
    else this._osc('pd', '/sound/play', [['s', id], ['f', az], ['f', el], ['f', gain], ['i', loop], ['i', tell]]);
    this._sim({ k: 'sound', cmd: 'play', id, az, el, gain, loop, tell });
    if (line) this.subtitle(line);
  }
  // 字幕：一個字一個字出現。模擬器和手機自己照時間表打字；Arena 這邊由我們一個字一個字送文字過去。
  caption(text) { this.subtitle({ who: 'caption', text }); }   // 只有字、沒有聲音
  subtitle(line) {
    const tt = C.typeTimes(line.text, line.who), msg = { who: line.who, text: line.text, at: tt.at, hold: tt.hold };
    this._sim({ k: 'sub', ...msg });
    this.hub.toPhones({ t: 'sub', ...msg }, true);
    this._subClear();
    const tpl = this.cfg.arena.text, L = C.WALL_LAYERS.findIndex(l => l.name === 'sub') + 1, chars = [...line.text];
    const w = this.cfg.targets.wall;
    if (this.cfg.arena.subMode === 'image') {   // 備案：每句是一張圖（sub 圖層第 2 格起），切格子顯示；沒有打字效果
      const clip = C.subClip(line.who, line.text);
      if (!clip) { this.hub.log(`!! 這句字幕沒有圖（跑 npm run subs）：${line.text}`, false); return; }
      this.hub.log(`wall 字幕圖 ${clip}「${line.text}」${w.enabled ? '' : '（wall 沒開，沒送）'}`, w.enabled);
      this.subNow = clip; this._wallArena();
      this.subTimers.push(setTimeout(() => { this.subNow = null; this._wallArena(); }, (tt.dur + tt.hold) * 1000));
      return;
    }
    if (!tpl) { this.hub.log('!! 字幕沒送：config 的 arena.text 是空的', false); return; }
    // 打字效果每個字都送一次，不逐字寫 Log；每句寫一行（送到哪、走 OSC 還是 HTTP）
    this.hub.log(`wall 字幕 ${tpl.replace('{L}', L)}「${line.text}」${w.enabled ? `→ ${w.via === 'http' ? 'HTTP' : 'OSC'} ${w.host}:${w.via === 'http' ? (w.httpPort || 8080) : w.port}` : '（wall 沒開，沒送）'}`, w.enabled);
    if (!w.enabled) return;
    // 每句都重新接上字幕格（第 1 格）：Arena 裡有人點過別的格子、或格子被換過，字幕也不會不見
    const con = this._addr('connect', L, 1); this._out('wall', con, [['i', 1]]); this._out('wall', con, [['i', 0]]);
    const send = s => this._out('wall', tpl.replace('{L}', L), [['s', s]]);
    const wrapped = wrapLines(chars, this.cfg.arena.wrap ?? 20);   // 一行最多 20 個字：超過的才平均拆成兩行（標點後優先）；Text Block 的 Size 調到 20 個字剛好滿版，就不會超出螢幕。config arena.wrap 可改，0＝不拆
    tt.at.forEach((t, i) => this.subTimers.push(setTimeout(() => send(wrapped.slice(0, i + 1).join('')), t * 1000)));
    this.subTimers.push(setTimeout(() => send(' '), (tt.dur + tt.hold) * 1000));
  }
  // 清空牆上的字幕（Text Block 的預設文字不要一直掛在牆上）
  clearSubtitle() {
    this._subClear();
    if (this.cfg.arena.subMode === 'image') { this.subNow = null; this._wallArena(); return; }
    const tpl = this.cfg.arena.text, L = C.WALL_LAYERS.findIndex(l => l.name === 'sub') + 1;
    if (tpl && this.cfg.targets.wall.enabled) this._out('wall', tpl.replace('{L}', L), [['s', ' ']]);
  }
  stop(id, fade = 300) {
    if (this._via(id) === 'qlab') this._osc('qlab', `/cue/${id}/stop`);
    else this._osc('pd', '/sound/stop', [['s', id], ['f', fade]]);
    this._sim({ k: 'sound', cmd: 'stop', id, fade });
  }
  // 這個聲音實際要乘多少：自動補償 × 類別混音
  _cat(id) { const c = MIX_CATS.find(c => c[3](id)); return c ? c[0] : 'other'; }
  _level(id) {
    const db = (this.norm[id] || 0) + (this.mix[this._cat(id)] || 0);
    const pk = this.peak[id];
    return dbLin(pk == null ? db : Math.min(db, HEADROOM - pk));
  }
  mixCats() { return MIX_CATS.map(c => [c[0], c[1]]); }
  setMix(m) {               // 操作台拉桿：{ 分類: dB }（−24～+12）
    for (const k of Object.keys(MIX_DEFAULT)) if (Number.isFinite(+m[k])) this.mix[k] = Math.max(-24, Math.min(12, Math.round(+m[k])));
    try { fs.writeFileSync(MIX_FILE, JSON.stringify({ ...this.mix, cats: 2 })); } catch (e) { this.hub.log('!! 存不了 mix.json：' + e.message, false); }
    if (this.amb && this._via(this.amb) !== 'qlab') { const id = this.amb; this.amb = null; this.ambience(id); }   // 底噪馬上換音量
    return this.mix;
  }
  ambience(id) {            // 換房間底噪（null＝停）
    if (this.amb === id) return;
    // 舊底噪走哪邊，就從哪邊停掉（PD 和 QLab 之間切換時不會留下舊的）
    if (this.amb && this._via(this.amb) === 'qlab') this._osc('qlab', `/cue/${this.amb}/stop`);
    if (id && this._via(id) === 'qlab') { this._osc('qlab', `/cue/${id}/start`); this._osc('pd', '/sound/amb', [['s', 'none']]); }
    else this._osc('pd', '/sound/amb', id ? [['s', id], ['f', AMB_BASE * this._level(id)]] : [['s', 'none']]);
    this.amb = id;
    this._sim({ k: 'sound', cmd: 'amb', id, gain: id ? AMB_BASE * this._level(id) : 0 });
  }
  bell(kind) {              // 'good' | 'bad' | 'odd'：PD 即時合成（主要的響聲約 2.5 秒，之後的餘音不算）
    if (!this._admit('bell_' + kind, 3, 2.5, true)) return;
    const id = 'bell_' + kind;
    if (this._via(id) === 'qlab') this._osc('qlab', `/cue/${id}/start`);
    // 預設播音檔（sound/bell_good.wav、bell_bad.wav，和模擬器同一個聲音），操作台「鐘聲」拉桿調得到；
    // config 設 "bellVia": "pd" 就改回 Pd 即時合成（拉桿調不到）。沒有音檔的（odd）一律用 Pd
    else if (this.cfg.bellVia !== 'pd' && C.SFX[id]) this._osc('pd', '/sound/play', [['s', id], ['f', 0], ['f', 1], ['f', this._level(id)], ['i', 0], ['i', 0]]);
    else this._osc('pd', '/sound/bell', [['s', kind]]);
    this._sim({ k: 'sound', cmd: 'bell', kind });
  }
  duck(level, ms) {         // 全場音量壓低（驚嚇前）
    this._osc('pd', '/sound/duck', [['f', level], ['f', ms]]);
    this._sim({ k: 'sound', cmd: 'duck', level, ms });
  }
  rotate(turns, secs) {     // 把戲：整個聲場繞觀眾轉
    this._osc('pd', '/sound/rotate', [['f', turns], ['f', secs]]);
    this._sim({ k: 'sound', cmd: 'rotate', turns, secs });
  }
  silence() {
    this.active = [];
    this._osc('pd', '/sound/allstop');
    if (this.cfg.targets.qlab.enabled) this._osc('qlab', '/panic');   // /panic 會淡出；/stop 會留殘響
    this.amb = null;
    this._sim({ k: 'sound', cmd: 'allstop' });
  }

  // ---------- 牆面 ----------
  // comp：{ bg, els:[], dim, red, moon, bright, dimEl }
  show(comp) {
    this.wall = { ...comp, els: comp.els || [], fx: this.wall.fx };
    this._wallArena();
    this._sim({ k: 'wall', state: this.wall });
  }
  wallSet(patch) {          // 部分修改：fx（'black' | 'redFlash' | null）、dim、red、moon、bright
    this.wall = { ...this.wall, ...patch };
    this._wallArena();
    this._sim({ k: 'wall', state: this.wall });
  }
  hl(el, ms = 2500) {       // 誰的聲音響起，誰就微微變亮
    const L = this._layerOf(C.WALL_LAYERS, el);
    // Arena：元素平常是 100% 不透明，所以「變亮」要靠圖層的亮度效果。位址在 config.arena.brightness（到現場在每個元素圖層加 Brightness 效果後填入）；沒填就只有模擬器會亮
    const tpl = this.cfg.arena.brightness;
    if (L && tpl) { const a = tpl.replace('{L}', L); this._osc('wall', a, [['f', 0.75]]); const t = setTimeout(() => { this.hlTimers.delete(t); this._osc('wall', a, [['f', 0.5]]); }, ms); this.hlTimers.add(t); }
    this._sim({ k: 'wallfx', fx: 'hl', el, ms });
  }
  shake() {                 // Arena 的晃動效果：到現場用 Arena 的 effect 綁定後補上位址
    this.hub.log('wall (shake：待綁定 Arena 效果)', false);
    this._sim({ k: 'wallfx', fx: 'shake' });
  }

  // ---------- 地板 ----------
  // patch：{ tint:'hall'|'cellar'|'chapel'|null, shadow: az|null, arrows:{f,l,r: 'dim'|'on'|'gold'|'red'|null}, fx:'black'|'red'|null, dim:0–1 }
  floorSet(patch) {
    if (patch.arrows) patch = { ...patch, arrows: { ...this.floor.arrows, ...patch.arrows } };
    this.floor = { ...this.floor, ...patch };
    this._floorArena();
    this._sim({ k: 'floor', state: this.floor });
  }
  floorSpin(turns, secs) {
    clearInterval(this.spinTimer);
    const L = C.FLOOR_LAYERS.findIndex(l => l.name === 'floor') + 1, t0 = Date.now();
    this.spinTimer = setInterval(() => {
      const p = Math.min(1, (Date.now() - t0) / (secs * 1000));
      const deg = (360 * turns * p) % 360;
      if (this.cfg.targets.floor.enabled) this._out('floor', this._addr('rotate', L), [['f', this._rot(deg)]]);
      if (p >= 1) { clearInterval(this.spinTimer); this.spinTimer = null; if (this.cfg.targets.floor.enabled) this._out('floor', this._addr('rotate', L), [['f', this._rot(0)]]); }
    }, 50);
    this.hub.log(`floor 旋轉 ${turns} 圈 / ${secs} 秒（每 50ms 送一次 rotate）`, this.cfg.targets.floor.enabled);
    this._sim({ k: 'floorfx', fx: 'spin', turns, secs });
  }

  // ---------- 手機（直接交給 hub） ----------
  phones(msg, filter) { this.hub.toPhones(msg, filter); }

  // 重送目前全部狀態（Arena 或 PD 比 interactive 晚開、重開機、或中途才打開某個目標時用）
  resync(target) {        // target 省略＝全部；只開 wall 時不會讓 PD 的底噪從頭播
    if (!target || target === 'wall') { this.wallState = {}; this._lastTone = null; this._lastDimL = 0; this._wallArena(); this.clearSubtitle(); }
    if (!target || target === 'floor') { this.floorState = {}; this._lastShadow = undefined; this._lastFloorLv = undefined; this._floorArena(); }
    if (!target || target === 'pd' || target === 'qlab') { const a = this.amb; this.amb = undefined; this.ambience(a); }
    this.hub.log('已重送全部狀態', true);
  }

  // ---------- Arena 對照 ----------
  _addr(kind, L, Ccol) { return this.cfg.arena[kind].replace('{L}', L).replace('{C}', Ccol); }
  _layerOf(layers, clip) { const i = layers.findIndex(l => l.clips.includes(clip)); return i < 0 ? 0 : i + 1; }
  _apply(target, layers, want, state) {
    layers.forEach((layer, i) => {
      const L = i + 1;
      const clip = want[layer.name] || null;
      if (state[layer.name] === clip) return;
      // connect／clear 是按鈕：送 1 再送 0，按鈕才會復位
      const a = clip ? this._addr('connect', L, layer.clips.indexOf(clip) + 1) : this._addr('clear', L);
      this._osc(target, a, [['i', 1]]); this._osc(target, a, [['i', 0]], true);
      state[layer.name] = clip;
    });
  }
  _wallArena() {
    const w = this.wall, want = {};
    const put = id => { if (!id) return; const L = C.WALL_LAYERS.find(l => l.clips.includes(id)); if (L) want[L.name] = id; else this.hub.log('!! 牆面沒有這個圖層 ' + id, false); };
    put(w.bg); (w.els || []).forEach(put);
    put(w.red ? 'redTint' : w.moon ? 'moonLight' : w.bright ? 'brightTint' : w.dim ? 'dimBlack' : null);
    if (this.cfg.arena.subMode === 'image') put(this.subNow);   // 圖片字幕：有句子才開那一格，沒有就清掉這層
    else put('subtitle');                  // 字幕圖層一直開著，文字空的就看不到
    put(w.fx);
    this._apply('wall', C.WALL_LAYERS, want, this.wallState);
    // 疊層的濃度、單一元素變暗
    const toneL = C.WALL_LAYERS.findIndex(l => l.name === 'tone') + 1;
    // 只有一個疊層：濃度和上面選的 clip 用同一個優先順序（紅 > 月光 > 亮 > 暗）
    const level = w.red ? w.red : w.moon ? (w.moon === true || w.moon === 1 ? 0.5 : w.moon) : w.bright ? 0.3 : w.dim || 0;
    if (level && this._lastTone !== level) { this._osc('wall', this._addr('opacity', toneL), [['f', level]]); this._lastTone = level; }
    if (!level) this._lastTone = 0;
    const dimL = w.dimEl ? this._layerOf(C.WALL_LAYERS, w.dimEl) : 0;
    if (dimL !== (this._lastDimL || 0)) {
      if (this._lastDimL) this._osc('wall', this._addr('opacity', this._lastDimL), [['f', 1]]);
      if (dimL) this._osc('wall', this._addr('opacity', dimL), [['f', 0.45]]);
      this._lastDimL = dimL;
    }
  }
  _floorArena() {
    const f = this.floor, want = { floor: f.fx === 'black' ? null : 'floor' };
    if (f.tint) want.tint = 'tint_' + f.tint;
    if (f.shadow != null && f.fx !== 'black') want.shadow = 'shadow_' + (Math.round((((f.shadow % 360) + 360) % 360) / 45) % 8) * 45;
    const A = { f: 'arrowF', l: 'arrowL', r: 'arrowR' };
    const P = { f: 'arrow_', l: 'arrowL_', r: 'arrowR_' };
    for (const k of ['f', 'l', 'r']) if (f.arrows[k] && f.fx !== 'black') want[A[k]] = P[k] + f.arrows[k];
    if (f.fx) want.fx = f.fx;
    this._apply('floor', C.FLOOR_LAYERS, want, this.floorState);
    const L1 = 1, lv = f.dim ? 1 - f.dim : 1;
    if (lv !== this._lastFloorLv) { this._osc('floor', this._addr('opacity', L1), [['f', lv]]); this._lastFloorLv = lv; }
  }
}

module.exports = Bus;
module.exports.wrapLines = wrapLines;
