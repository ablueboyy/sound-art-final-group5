// 整場流程。每一段（segment）是一串「第幾秒做什麼」，加上一個 end()：
// end() 一定會跑（不管是時間到還是操作台按「跳過」），所以重要的狀態（投票結果、選了什麼）都在 end() 裡定案。
//
// 惡魔的破綻：前兩間（和開場）惡魔說的每一句都帶回音（tell 2：只有回音、沒有叮），觀眾聽久了就認得；
// 房間裡惡魔假扮的那一方帶完整破綻：回音＋叮（tell 1）。最後一間惡魔宣布「不會再露出破綻」，之後只剩燭火發抖。
//
// 流程：開場短片 → 屋主登場 → 走到大廳 → 大廳 → 走到地窖 → 地窖 → 走到禮拜堂 → 禮拜堂 → 鐘樓 → 結局（不選門，順序固定）
// 驚嚇：開場一次（尖叫）；沒有把戲的房間各一次，種類每場洗牌、不重複；鐘樓只要錯過一間就再一次。
// 氣氛：走廊和房間討論時，偶爾從身後傳來腳步、遠處尖叫或呼吸（不閃畫面、不動手機燭火，燭火發抖是線索）。
'use strict';
const fs = require('fs');
const path = require('path');
const C = require('../show/content');

const STATE_FILE = path.join(__dirname, '..', 'logs', 'state.json');
const pick = a => a[Math.floor(Math.random() * a.length)];
const shuffle = a => a.slice().sort(() => Math.random() - 0.5);
const SCARES = ['bang', 'rush', 'whisper', 'slams'];
const HOLD = 1.8;                          // 字幕打完之後至少停留幾秒，才換下一句（tools/check_subs.js 檢查整場）
const TELL = false;                       // 回音＋叮的破綻（見 _say）：不用了
const HAUNTS = ['steps_behind', 'scream_far', 'breath'];

class Engine {
  constructor(bus, hub, cfg) {
    this.bus = bus; this.hub = hub; this.cfg = cfg;
    this.speed = cfg.show.speed || 1; bus.speed = this.speed;
    this.timers = [];
    this.seg = null; this.vote = null; this.noTell = false;
    this.s = this._fresh();
    this.saved = this._load();           // 當掉重開時，操作台可以按「接續」
  }

  // ---------- 對外 ----------
  _fresh() {
    return { phase: 'standby', order: [], picks: [], right: [], trickRoom: pick([0, 1, 2]), scares: shuffle(SCARES) };
  }
  reset() {
    this._clear(); this.bus.killTimers();
    this.s = this._fresh(); this.seg = null; this.vote = null; this.noTell = false;
    const b = this.bus;
    b.wallState = {}; b.floorState = {}; b._lastTone = null; b._lastShadow = undefined; b._lastFloorLv = undefined;   // 開始／回到待機：每層都重新送一次（現場在 Arena 手動換過格子也會被接上）
    b.silence(); b.duck(1, 50); b.ambience('amb_gate'); b.clearSubtitle();
    b.show({ bg: 'gate', els: ['qr'] }); b.wallSet({ fx: null });
    b.floorSet({ tint: null, shadow: null, arrows: { f: null, l: null, r: null }, fx: null, dim: 0.5 });   // 箭頭只在走路的時候出現
    b.phones({ t: 'idle' });
    this._status();
  }
  start(force) {
    if (this.s.phase === 'running' && !force) { this.hub.log('演出進行中，忽略「開始」（要重來請先按「回到待機」）', false); return; }
    this.reset(); this.s.phase = 'running'; this._save(); this._run(this._film());
  }
  resume() {                              // 從 logs/state.json 接續：走到下一個房間，或直接到鐘樓
    const sv = this.saved || this._load();
    if (!sv || !sv.order || !sv.order.length) { this.hub.log('沒有可以接續的進度', false); return; }
    this._clear(); this.bus.killTimers();
    this.s = { ...this._fresh(), ...sv, phase: 'running' };
    this.noTell = false;
    this.hub.log(`接續演出：已走過 ${sv.order.map(k => C.ROOMS[k].name).join('、')}`, true);
    this._run(this.s.order.length >= 3 ? this._tower() : this._walk(C.ROOM_KEYS[this.s.order.length]));
  }
  skip() { if (this.seg) this._finish(); }
  // 收黑：畫面和聲音在 secs 秒內一起淡到全黑、安靜（結局後自動做；謝幕時也可以從操作台按）
  _fadeCues(secs = 5) {
    const b = this.bus, n = 15, cues = [[0, () => { b.duck(0, secs * 1000); b.clearSubtitle(); }]];   // 手機不動（結局畫面留著）
    for (let i = 1; i <= n; i++) cues.push([secs * i / n, () => {
      const k = i / n;
      b.wallSet({ bright: 0, red: 0, moon: 0, dim: k }); b.floorSet({ dim: k, ...(k >= .5 ? { tint: null, shadow: null, arrows: { f: null, l: null, r: null } } : {}) });
    }]);
    cues.push([secs + 0.1, () => { b.silence(); b.wallSet({ fx: 'black' }); b.floorSet({ fx: 'black' }); }]);
    return cues;
  }
  _blackSeg(title, after) {
    return { title, dur: Math.max(C.TIME.fin, 5.5), keepFx: true, cues: this._fadeCues(5), end: () => { this.s.phase = 'done'; if (after) after(); return null; } };
  }
  blackout() {              // 操作台「收黑」：不管演到哪，慢慢收到全黑（謝幕用）
    this.bus.killTimers(); this.vote = null;
    this._run(this._blackSeg('收黑（謝幕）'));
  }
  panic() {
    this._clear(); this.bus.killTimers(); this.seg = null; this.vote = null; this.s.phase = 'stopped';
    this.bus.silence(); this.bus.wallSet({ fx: 'black' }); this.bus.floorSet({ fx: 'black' }); this.bus.phones({ t: 'idle' });
    this._status();
  }
  ballot(id, k) {
    const v = this.vote;
    if (!v || !v.open || !v.opts.some(o => o.k === k)) return;
    v.ballots.set(id, k); this._status();
    clearTimeout(this._tallyT);                                   // 票數分布給手機（不給數字，只給比例）
    this._tallyT = setTimeout(() => { if (this.vote === v && v.open) this.bus.phones({ t: 'tally', share: this._share(v) }); }, 300);
  }
  myBallot(id) { return this.vote && this.vote.open ? this.vote.ballots.get(id) || null : null; }
  force(k) { if (this.vote && this.vote.opts.some(o => o.k === k)) { this.vote.forced = k; this._status(); } }
  status() {
    const v = this.vote;
    const counts = v ? Object.fromEntries(v.opts.map(o => [o.k, [...v.ballots.values()].filter(x => x === o.k).length])) : null;
    return {
      phase: this.s.phase, seg: this.seg && this.seg.title, segDur: this.seg && this.seg.dur,
      segT: this.seg ? (Date.now() - this.seg.t0) / 1000 * this.speed : 0,
      order: this.s.order.map(k => C.ROOMS[k].name), picks: this.s.picks, right: this.s.right,
      vote: v && { title: v.title, open: v.open, opts: v.opts, counts, forced: v.forced || null },
      trickRoom: this.s.trickRoom + 1, scares: this.s.scares, speed: this.speed,
      canResume: !!(this.saved && this.saved.order && this.saved.order.length && this.s.phase !== 'running'),
    };
  }
  setSpeed(x) { this.speed = x; this.bus.speed = x; this.bus._sim({ k: 'speed', x }); this._status(); }

  // ---------- 段落執行 ----------
  _clear() { this.timers.forEach(clearTimeout); this.timers = []; }
  _at(t, fn) { this.timers.push(setTimeout(() => { try { fn(); } catch (e) { this.hub.log('!! ' + e.stack, false); } }, t * 1000 / this.speed)); }
  _run(seg) {
    this._clear(); this.seg = seg; seg.t0 = Date.now();
    // 每一段開始先清掉暫時效果：上一段如果在把戲／驚嚇途中被跳過，畫面不會卡在全黑或全紅（收尾段除外）
    if (!seg.keepFx) this.bus.wallSet({ fx: null }); if (!seg.keepFx) { this.bus.floorSet({ fx: null }); this.bus.duck(1, 50); this.bus.phones({ t: 'candle', fx: 'normal' }); }
    this.hub.log(`── ${seg.title}（${seg.dur} 秒）`, true);
    for (const [t, fn] of seg.cues) this._at(t, fn);
    this._at(seg.dur, () => this._finish());
    this._status();
  }
  _finish() {
    const seg = this.seg; if (!seg) return;
    this._clear(); this.seg = null;
    let next = null;
    try { next = seg.end(); } catch (e) { this.hub.log('!! ' + e.stack, false); }
    if (next) this._run(next); else this._status();
  }
  _status() { this.hub.toControls({ k: 'status', s: this.status() }); }
  _save() { try { fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true }); fs.writeFileSync(STATE_FILE, JSON.stringify({ order: this.s.order, picks: this.s.picks, right: this.s.right, trickRoom: this.s.trickRoom, scares: this.s.scares, at: new Date().toISOString() })); this.saved = null; } catch (e) { this.hub.log('!! 存檔失敗 ' + e.message, false); } }
  _forget() { this.saved = null; try { fs.unlinkSync(STATE_FILE); } catch {} }   // 演完了就不再提供「接續」
  _load() { try { return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); } catch { return null; } }

  // ---------- 共用動作 ----------
  // 回音＋叮的「破綻」不用了（打字聲聽不出來）。Pd 還留著這個功能，要恢復就把 TELL 改成 true
  _say(id, opts = {}) {                   // 惡魔說話：小聲一點
    const devil = C.LINES[id] && C.LINES[id].who === 'devil';
    const gain = opts.gain ?? (devil ? this.cfg.show.devilGain ?? 0.6 : 1);
    this.bus.play(id, { ...opts, gain, tell: TELL ? opts.tell ?? (devil && !this.noTell ? 2 : 0) : 0 });
  }
  _haunt(cues, at, chance = this.cfg.show.hauntChance ?? 0.6) {   // 身後偶爾傳來的聲音（加進這一段的 cue）
    if (Math.random() > chance) return;
    const id = HAUNTS.filter(h => h !== this.lastHaunt)[Math.floor(Math.random() * 2)]; this.lastHaunt = id;
    cues.push([at, () => {
      this.hub.log('氣氛：' + id, true);
      this.bus.play(id, { az: 150 + Math.random() * 60, gain: id === 'breath' ? 0.7 : 0.55 });
    }]);
  }
  _share(v) { const n = v.ballots.size || 1; return Object.fromEntries(v.opts.map(o => [o.k, [...v.ballots.values()].filter(x => x === o.k).length / n])); }
  _openVote(kind, title, opts, secs) {
    this.vote = { kind, title, opts, ballots: new Map(), open: true };
    // secs：這次投票開多久（給手機倒數）。endsAt 是 interactive 的時間，手機重連時由 hub 換算成剩下幾秒
    const left = secs ? secs / this.speed : null;
    this.bus.phones({ t: 'vote', kind, title, opts, open: true, left, endsAt: left ? Date.now() + left * 1000 : null });
    this._status();
  }
  _showOpts(title, opts) { this.bus.phones({ t: 'vote', kind: 'preview', title, opts, open: false }); }
  _closeVote() {
    const v = this.vote; if (!v) return null;
    v.open = false;
    let k, how;
    if (v.forced) { k = v.forced; how = 'forced'; }
    else {
      const counts = v.opts.map(o => [o.k, [...v.ballots.values()].filter(x => x === o.k).length]);
      const max = Math.max(...counts.map(c => c[1]));
      const top = counts.filter(c => c[1] === max).map(c => c[0]);
      k = pick(top); how = max === 0 ? 'none' : top.length > 1 ? 'tie' : 'vote';
    }
    this.bus.phones({ t: 'close', chosen: k });
    this.hub.log(`投票結果：${k}（${how}）`, true);
    this.vote = null; this._status();
    return { k, how };
  }
  _scare(kind = 'shriek', amb = null) {  // 五種驚嚇，聲音和畫面都不一樣
    const b = this.bus;
    this.hub.log('驚嚇：' + kind, true);
    const flash = (fx = 'redFlash') => {    // 閃一下：牆（全紅或全黑，風格規範不放鬼臉）、地板紅、手機紅
      b.wallSet({ fx }); b.floorSet({ fx: 'red' }); b.phones({ t: 'scare' });
      this._at(0.2, () => b.wallSet({ fx: 'black' }));
      this._at(0.45, () => { b.wallSet({ fx: null }); b.floorSet({ fx: null }); });
    };
    if (kind === 'shriek') {                // 先壓低 1.5 秒，然後尖叫從後面衝到前面
      b.duck(0.15, 1500);
      this._at(1.5, () => { b.duck(1, 50); b.play('shriek', { az: 180, gain: 1 }); this._at(0.25, () => b.play('shriek', { az: 0, gain: 0.8 })); flash('redFlash'); });
    } else if (kind === 'bang') {           // 安靜一下，四面同時重擊，牆在晃
      b.duck(0.15, 1500);
      this._at(1.5, () => { b.duck(1, 50); b.play('bang', { el: 1, gain: 1 }); /* 頭頂一聲（所有喇叭一起），不是四個聲音 */ b.shake(); flash('black'); });
    } else if (kind === 'rush') {           // 身後有人跑過來 → 耳邊喘氣 → 靜 → 貼耳尖叫
      b.play('steps_run', { az: 180, gain: 0.9 }); b.floorSet({ shadow: 180 });
      this._at(2.0, () => b.play('breath', { az: 180, gain: 0.8 }));
      this._at(3.4, () => b.duck(0.1, 300));
      this._at(4.0, () => { b.duck(1, 30); b.play('shriek', { az: 180, gain: 1 }); b.floorSet({ shadow: null }); flash('redFlash'); });
    } else if (kind === 'whisper') {        // 音樂突然停、全黑、燭火熄 → 背後氣音 → 重擊
      b.ambience(null); b.wallSet({ fx: 'black' }); b.floorSet({ fx: 'black' }); b.phones({ t: 'candle', fx: 'out' });
      this._at(1.2, () => b.play('d_behind', { az: 180, gain: 0.9 }));
      this._at(3.2, () => { b.play('bang', { el: 1, gain: 1 }); b.phones({ t: 'candle', fx: 'normal' }); flash('redFlash'); });
      this._at(4.0, () => { if (amb) b.ambience(amb); });
    } else if (kind === 'slams') {          // 四周的門一扇接一扇摔上，繞一圈
      [0, 90, 180, 270].forEach((az, k) => this._at(k * 0.55, () => { b.play('slam', { az, gain: 0.9 }); b.shake(); }));
      this._at(1.7, () => { b.floorSet({ fx: 'red' }); b.phones({ t: 'scare' }); });
      this._at(2.3, () => b.floorSet({ fx: null }));
    }
  }
  _trick(room) {
    const b = this.bus, kind = pick(['black', 'spin', 'clock']);
    this.hub.log('把戲：' + kind, true);
    if (kind === 'black') {
      b.duck(0, 100); b.wallSet({ fx: 'black' }); b.floorSet({ fx: 'black' }); b.phones({ t: 'candle', fx: 'out' });
      this._at(3, () => { b.duck(1, 300); b.wallSet({ fx: null }); b.floorSet({ fx: null }); b.phones({ t: 'candle', fx: 'normal' }); this._say('d_trick_black'); });
    } else if (kind === 'spin') {                               // 慢一點，站在黑暗裡的人才不會暈
      this._say('d_laugh', { az: room.az }); b.rotate(1, 6); b.floorSpin(1, 6);
    } else {
      const n = 5 + Math.floor(Math.random() * 4);
      for (let i = 0; i < n; i++) this._at(i * 0.5, () => { b.play('clock_odd', { el: 1, gain: 0.8 }); b.shake(); });
      this._at(n * 0.5 + 0.3, () => this._say('d_trick_clock'));
    }
  }
  _arrowKey(az) { return az === 0 ? 'f' : az === 270 ? 'l' : 'r'; }
  _cap(id) { this.bus.caption(C.LINES[id].text); }
  // 一句台詞到下一句至少要隔多久：字打完＋停留 HOLD 秒（音檔比較長就等音檔）
  _gap(id) { const l = C.LINES[id]; return Math.max(C.typeTimes(l.text, l.who).dur + HOLD, l.who === 'caption' ? 0 : this.bus._dur(id) + 0.3); }
  _len(id) { const l = C.LINES[id]; return Math.max(C.typeTimes(l.text, l.who).dur, l.who === 'caption' ? 0 : this.bus._dur(id)); }   // 一句台詞要幾秒（字幕的打字時間和音檔取長的）

  // ---------- 開場短片：多年前的火、鐘、「全員撤離」，今晚的電話（之後可換成真的影片，聲音照這個時間） ----------
  _film() {
    const b = this.bus;
    const cues = [
      [0, () => { b.silence(); b.ambience(null); b.show({ bg: null, els: [] }); b.wallSet({ fx: 'black' }); b.floorSet({ fx: 'black', arrows: { f: null, l: null, r: null } }); b.play('fire_old', { az: 0, gain: 0.5 }); }],
      [1, () => this._cap('f_01')],
      [6, () => this._cap('f_02')],
      [11, () => { b.bell('good'); this._cap('f_03'); }],
      [15, () => this._cap('f_04')],
      [21, () => this._cap('f_05')],
      [27, () => { b.play('phone_ring', { az: 0, gain: 0.8 }); this._cap('f_06'); }],
      [32, () => this._say('c_call1')],
    ];
    // 電話掛斷後全黑、安靜一陣子（時間過去了），才到莊園門口
    let t = 32 + this._len('c_call1') + 3.5;
    cues.push([t, () => { b.show({ bg: 'gate', els: [] }); b.wallSet({ fx: null, dim: 0.5 }); b.floorSet({ fx: null, dim: 0.6 }); b.ambience('amb_gate'); this._cap('f_07'); }]);
    t += this._gap('f_07');
    cues.push([t, () => { b.play('phone_static', { az: 180, gain: 0.5 }); this._say('c_call2'); }]);
    t += this._gap('c_call2') + 0.5;
    return { title: '開場短片', dur: Math.max(C.TIME.film, t), cues, end: () => this._intro() };
  }

  // ---------- 屋主登場：玩法和鐘的規則 ----------
  _intro() {
    const b = this.bus;
    const tower = (extra = [], tone = {}) => b.show({ bg: 'tower', els: ['night', 'bell', ...extra, 'symD0', 'symD1', 'symD2'], ...tone });
    // 照台詞長度一句接一句排（改台詞不用手動調時間）
    const cues = [], at = (dt, fn) => { cues.push([t, fn]); t += dt; }, say = (id, o, fx) => at(this._gap(id), () => { this._say(id, o); if (fx) fx(); });
    let t = 0;
    at(1.5, () => { b.show({ bg: 'gate', els: [] }); b.wallSet({ dim: 0.3 }); });
    say('d_open_01', {}, () => b.floorSet({ shadow: 180 }));
    at(1.5, () => { b.play('door_creak', { az: 0, gain: 0.6 }); b.show({ bg: 'gateOpen', els: [] }); });   // 影片：門打開、慢慢推近
    say('d_open_02', {}, () => b.floorSet({ shadow: 210 }));
    say('d_open_03', {}, () => b.floorSet({ shadow: 0 }));
    at(1.6, () => { b.play('slam', { az: 180, gain: 0.9 }); b.show({ bg: 'gate', els: [] }); b.shake(); b.phones({ t: 'candle', fx: 'tremble' }); });   // 背後大門關上
    say('d_open_04');
    say('d_laugh', {}, () => b.floorSet({ shadow: null }));
    say('d_open_05', { az: 270 }, () => { b.floorSet({ shadow: 270 }); b.phones({ t: 'candle', fx: 'tremble' }); });
    say('d_open_06', {}, () => { tower(); b.floorSet({ shadow: null }); });
    at(1.5, () => b.bell('good'));
    say('d_open_07');
    say('d_open_08', {}, () => b.floorSet({ shadow: 180 }));
    at(0.5, () => { b.bell('bad'); tower(['bellCrack'], { red: 0.35 }); b.shake(); });
    at(3.5, () => { b.floorSet({ shadow: null }); this._scare('shriek'); });
    say('d_open_09', {}, () => { b.show({ bg: 'gateEnter', els: [] }); });   // 影片：zoom 進門、光蓋滿、收黑
    at(1.4, () => {});   // 讓走進門的動畫（3.4 秒）播完
    return { title: '屋主登場', dur: t + 1, cues, end: () => this._walk(C.ROOM_KEYS[0]) };
  }

  // ---------- 走到下一個房間（取代選門）：腳步聲往那個方向、地板箭頭、打出房間名 ----------
  _walk(key) {
    const b = this.bus, R = C.ROOMS[key];
    const cues = [
      [0, () => {
        if (R.trans) b.show({ bg: R.trans.clip, els: [] }), b.wallSet({ fx: null });   // 牆上播轉場影片（播完剛好停在那個房間）
        else b.wallSet({ fx: 'black' });
        b.floorSet({ tint: null, shadow: null, arrows: { f: null, l: null, r: null, [this._arrowKey(R.az)]: 'on' } }); b.play('walk', { az: R.az, gain: 0.7 });
      }],
      [1, () => b.caption('→ ' + R.name)],
    ];
    const dur = R.trans ? R.trans.dur - 0.1 : C.TIME.walk;   // 影片比較長就多走幾步
    for (let t = 4.8; t < dur - 1.5; t += 4.8) cues.push([t, () => b.play('walk', { az: R.az, gain: 0.7 })]);
    this._haunt(cues, 4.5);
    return { title: '走到' + R.name, dur, cues, end: () => this._room(key) };
  }

  // ---------- 房間（88 秒） ----------
  // 00 進房｜04 銜接｜08 介紹｜13 提問｜18 噓｜19 把戲或事件（驚嚇間：19.5 驚嚇）
  // 25／29.5 兩邊各出聲一次（順序隨機、不帶破綻）｜34 幫手提示｜37.5／42.5 兩邊再各一次（順序隨機；假扮的那邊帶破綻＋燭火抖）
  // 50 商量＋碎片＋開票｜64／67 兩邊很小聲地各再一次｜70 收票｜71–74 鐘擺｜74 揭曉｜81 評論｜85 代表聲音
  _room(key) {
    const b = this.bus, R = C.ROOMS[key], i = this.s.order.length;
    const last = i === 2;
    const prev = i > 0 ? C.ROOMS[this.s.order[i - 1]] : null;
    const prevRight = i > 0 ? this.s.right[i - 1] : null;
    const L = R.light, S = L === 'A' ? 'B' : 'A';
    const optSound = (k, extra = {}) => {
      const o = R.opts[k], isShadow = k === S;
      b.play(o.snd, { az: o.az, gain: extra.gain ?? 1, tell: TELL && isShadow && extra.tell && !last ? 1 : 0 });
      if (o.hl) b.hl(o.hl);
      if (o.show) { b.show(R.wall[o.show]); this._at(4.2, () => { if (this.seg && this.seg.room === key) b.show(R.wall.main); }); }
      if (o.candle && !extra.quiet) { b.phones({ t: 'candle', fx: o.candle }); this._at(4.2, () => b.phones({ t: 'candle', fx: 'normal' })); }
      if (isShadow && extra.tremble) this._at(o.candle ? 0.6 : 0, () => b.phones({ t: 'candle', fx: 'tremble' }));
    };
    const hasTrick = i === this.s.trickRoom || prevRight === false;   // 沒有把戲的房間就嚇一次
    const optList = ['A', 'B'].map(k => ({ k, label: R.opts[k].label }));
    const p1 = shuffle(['A', 'B']), p2 = shuffle(['A', 'B']), p3 = shuffle(['A', 'B']);
    let result = null;
    // 開頭四句照長度一句接一句（字打完＋停 HOLD 秒）；原本的時間表是 4／8／13／18／19，台詞變長就往後延 D 秒，後面整段跟著延
    const first = last ? 'd_last_room' : prev ? prev.from : null;
    const tIntro = Math.max(8, first ? 4 + this._gap(first) : 0), tQ = Math.max(13, tIntro + this._gap(R.intro));
    const tHush = Math.max(18, tQ + this._gap(R.q)), tTrick = Math.max(19, tHush + this._gap('d_hush'));
    const D = tTrick - 19;
    const cues = [
      [0, () => {
        if (R.trans) b.show(R.wall.main); else b.wallSet({ fx: 'black' });   // 從轉場影片接過來就不黑一下
        b.ambience(R.amb); b.play('door_creak', { az: R.az, gain: 0.6 }); b.play(R.rep, { az: R.az, gain: 0.8 });
        b.floorSet({ tint: R.tint, shadow: null, dim: 0, arrows: { f: null, l: null, r: null } });   // 走到了：箭頭收掉
      }],
      [0.8, () => { b.show(R.wall.main); b.wallSet({ fx: null }); }],
      [4, () => {
        if (last) { this._say('d_last_room', { az: R.az }); this.noTell = true; }   // 這句還帶破綻，之後就沒了
        else if (prev) this._say(prev.from, { az: R.az });
        b.floorSet({ shadow: R.az });
      }],
      [tIntro, () => this._say(R.intro, { az: R.az })],
      [tQ, () => { this._say(R.q, { az: R.az }); this._showOpts(R.ask, optList); }],
      [tHush, () => { this._say('d_hush'); b.floorSet({ shadow: null }); }],
      [tTrick, () => { if (hasTrick) this._trick(R); else this._scare(this.s.scares[i], R.amb); }],
      [25 + D, () => optSound(p1[0])],
      [29.5 + D, () => optSound(p1[1])],
      [34 + D, () => { if (prevRight === true && prev.help) b.play(prev.help); }],
      [37.5 + D, () => optSound(p2[0], { tell: 1, tremble: 1 })],
      [42.5 + D, () => optSound(p2[1], { tell: 1, tremble: 1 })],
      [50 + D, () => { this._say('d_discuss', { az: R.az }); b.floorSet({ shadow: R.az }); this._openVote('room', R.ask, optList, 20); }],   // 線索不發到手機（改用畫面：大廳裂痕、地窖地上的刮痕）
      [47.5 + D, () => b.play(R.ev, { az: (R.az + 40 + Math.random() * 280) % 360, gain: 0.5 })],
      [54 + D, () => b.floorSet({ shadow: null })],
      [64 + D, () => optSound(p3[0], { gain: 0.4, tell: 1, tremble: 1, quiet: 1 })],
      [67 + D, () => optSound(p3[1], { gain: 0.4, tell: 1, tremble: 1, quiet: 1 })],
      [70 + D, () => {
        result = this._closeVote() || { k: pick(['A', 'B']), how: 'none' };
        if (result.how === 'none') this._say('d_novote', { az: R.az }); else if (result.how === 'tie') this._say('d_tie', { az: R.az });
      }],
      [71 + D, () => { b.play('pendulum', { el: 1 }); b.wallSet({ dim: 0.2 }); }],
      [72.3 + D, () => { b.play('pendulum', { el: 1 }); b.wallSet({ dim: 0.4 }); }],
      [73.6 + D, () => { b.play('pendulum', { el: 1 }); b.wallSet({ dim: 0.6 }); }],
      [74 + D, () => {
        const k = result ? result.k : 'A', o = R.opts[k];
        b.show(R.wall[k]); b.play(o.res, { az: o.az });
        if (key === 'cellar' && k === L) this._at(4.2, () => b.play('p_thanks', { az: R.opts[k].az }));
        b.phones({ t: 'candle', fx: k === L ? 'normal' : 'tremble' });
      }],
      // 當下就知道對錯：用開場講過的鐘（好好響＝對、走調裂開＝錯），加上畫面和地板一起變
      [76.5 + D, () => {
        const ok = (result ? result.k : 'A') === L;
        if (ok) {
          b.bell('good'); if (!(key === 'cellar')) b.caption(C.FEEDBACK_CAPS[0]);   // 地窖選對時囚犯會說謝謝，字幕留給她
          b.wallSet({ dim: 0, red: 0, bright: 1 }); b.floorSet({ tint: 'dawn', dim: 0 }); b.phones({ t: 'candle', fx: 'normal' });
          this._at(3.5, () => { b.wallSet({ bright: 0 }); b.floorSet({ tint: R.tint }); });
        } else {
          b.play('shriek', { az: R.az, gain: 0.9 }); b.caption(C.FEEDBACK_CAPS[1]);
          b.wallSet({ dim: 0, bright: 0, red: 0.45 }); b.floorSet({ fx: 'red' }); b.shake(); b.phones({ t: 'candle', fx: 'tremble' });
          this._at(1.5, () => b.floorSet({ fx: null }));
          this._at(3.5, () => b.wallSet({ red: 0 }));
        }
      }],
      [81 + D, () => { const k = result ? result.k : 'A'; this._say(R.opts[k].comment, { az: R.az }); b.floorSet({ shadow: R.az }); }],
      [85 + D, () => { b.play(R.rep, { az: R.az, gain: 0.7 }); b.floorSet({ shadow: null }); }],
    ];
    this._haunt(cues, 55 + D + Math.random() * 5);
    return {
      title: `第 ${i + 1} 間：${R.name}`, dur: C.TIME.room + D, cues, room: key,
      end: () => {
        if (!result) result = this._closeVote() || { k: pick(['A', 'B']), how: 'none' };
        this.s.order.push(key); this.s.picks.push(result.k); this.s.right.push(result.k === L);
        this.hub.log(`${R.name}：選了 ${R.opts[result.k].label}（${result.k === L ? '對' : '錯'}）`, true);
        this._save();
        if (this.s.order.length === 3) return this._tower();
        return this._walk(C.ROOM_KEYS[this.s.order.length]);
      },
    };
  }
  _frags(R) {                             // 三句碎片分給不同的手機，要念出來才拼得起來
    const general = shuffle(C.FRAGS).slice(0, 2);
    this.bus.phones({ t: 'frag', lines: [R.frag, ...general].filter(Boolean) });
  }

  // ---------- 鐘樓：一間一間打出房間名，各敲一下鐘 ----------
  _tower() {
    const b = this.bus, s = this.s, wrongs = s.right.filter(r => !r).length;
    this.noTell = false;
    const sym = s.order.map(() => null);
    const symEls = () => C.ROOM_KEYS.map(k => { const j = s.order.indexOf(k); const d = C.ROOMS[k].sym; return sym[j] == null ? 'symD' + d : (sym[j] ? 'symG' : 'symR') + d; });
    const cues = [], at = (dt, fn) => { cues.push([t, fn]); t += dt; }, say = (id, fx) => at(this._gap(id), () => { this._say(id); if (fx) fx(); });
    let t = 0;
    at(1.5, () => { b.ambience('amb_tower'); b.play('stairs', { az: 180 }); b.wallSet({ fx: 'black' }); b.floorSet({ tint: 'tower', shadow: null, dim: 0.5, arrows: { f: null, l: null, r: null } }); b.phones({ t: 'bells', list: [null, null, null] }); });
    if (wrongs >= 1) at(4.5, () => this._scare(this.s.scares[3], 'amb_tower'));   // 驚嚇裡也有字幕，留時間給它
    say('d_tower_01', () => { b.show({ bg: 'tower', els: ['night', 'bell', ...symEls()] }); b.wallSet({ fx: null }); });
    say('d_tower_02');
    at(0.8, () => {});
    s.order.forEach((k, j) => {           // 一間一間：先打出房間名，等字打完再揭曉（對＝鐘好好響、錯＝尖叫＋紅閃），每間之間留一點時間
      const R = C.ROOMS[k], cap = `第 ${'一二三'[j]} 間・${R.name}`;
      at(C.typeTimes(cap, 'caption').dur + 1.2, () => b.caption(cap));
      at(4.5, () => {
        sym[j] = s.right[j];
        b.show({ bg: 'tower', els: ['night', 'bell', ...symEls(), ...(s.right[j] ? [] : ['bellCrack'])] });
        if (s.right[j]) b.bell('good');
        else { b.play('shriek', { az: R.az, gain: 1 }); b.wallSet({ red: 0.45 }); b.shake(); this._at(2.5, () => b.wallSet({ red: 0 })); }
        b.phones({ t: 'bells', list: s.order.map((_, x) => sym[x] ?? null) });
      });
    });
    return { title: '鐘樓', dur: Math.max(C.TIME.tower, t + 0.5), cues, end: () => this._ending() };
  }

  // ---------- 結局 ----------
  _ending() {
    const b = this.bus, n = this.s.right.filter(Boolean).length, good = n >= 2;
    const syms = C.ROOM_KEYS.map(k => { const j = this.s.order.indexOf(k); return (this.s.right[j] ? 'symG' : 'symR') + C.ROOMS[k].sym; });
    const reasons = this.s.order.map((k, j) => ({ room: C.ROOMS[k].name, right: this.s.right[j], why: C.ROOMS[k].why }));
    const cues = good ? [
      [0, () => { b.bell('good'); b.show({ bg: 'tower', els: ['dawnSky', 'bell', ...syms], bright: 1 }); b.floorSet({ tint: 'dawn', dim: 0 }); }],   // 好結局：窗外天亮（鐘塔平常、屋主登場都是夜空）
      [1.5, () => b.bell('good')],
      [3, () => b.bell('good')],
      [4.5, () => this._say('d_end_good', { tell: 0 })],
      [8, () => { b.ambience(null); b.play('dawn', { az: 0 }); b.phones({ t: 'end', escaped: true, reasons }); }],
    ] : [
      [0, () => this._say(n === 1 ? 'd_end_count1' : 'd_end_count0', { tell: 0 })],
      [3, () => { b.play('slam', { az: 0 }); b.play('fire_old', { az: 0, gain: 0.8 }); b.bell('bad'); b.show({ bg: 'tower', els: ['fireSky', 'bell', 'bellCrack', ...syms], red: 0.3 }); b.shake(); }],   // 窗外又燒起來
      [6, () => this._say('d_end_bad')],
      [9, () => { b.play('trapped', { az: 0 }); b.rotate(1, 6); b.floorSet({ fx: 'red' }); }],
      [16, () => { b.silence(); b.wallSet({ fx: 'black' }); b.floorSet({ fx: 'black' }); b.phones({ t: 'end', escaped: false, reasons }); }],
    ];
    return {
      title: good ? `結局：逃出去（響對 ${n} 次）` : `結局：留下來（響對 ${n} 次）`, dur: good ? C.TIME.endGood : C.TIME.endBad, cues,
      end: () => this._blackSeg('收尾：慢慢收黑', () => this._forget()),
    };
  }
}

module.exports = Engine;
