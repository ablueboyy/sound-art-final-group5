// 檢查字幕步調：模擬跑完整場（不用真的等），找出「上一句還沒打完＋停留 HOLD 秒，下一句就蓋上來」的地方。
// 用法：node tools/check_subs.js [次數]   （把戲、驚嚇、投票結果每次隨機，多跑幾次比較完整）
'use strict';
const C = require('../show/content');
const Engine = require('../server/engine');
const Bus = require('../server/bus');
const cfg = JSON.parse(JSON.stringify(require('../config.json')));
for (const t of Object.values(cfg.targets)) t.enabled = false;
cfg.show.speed = 1;

const HOLD = +(process.env.HOLD || C.TYPE_HOLD || 1.8);   // 打完之後至少停留幾秒
const runs = +(process.argv[2] || 6);
const problems = new Map();

function runOnce(pickRight) {
  const hub = { log() {}, toControls() {}, toPhones() {}, toSims() {}, _role: () => [] };
  const bus = new Bus(cfg, hub);
  const subs = []; let now = 0, segTitle = '', segT0 = 0;
  const realNow = Date.now; Date.now = () => 1e12 + now * 1000;   // 「同時最多幾個聲音」的判斷也要用模擬時間
  bus.subtitle = line => { const tt = C.typeTimes(line.text, line.who); subs.push({ T: now, seg: segTitle, rel: now - segT0, text: line.text, need: tt.dur }); };
  bus._osc = () => {}; bus._out = () => {}; bus._sim = () => {};
  const eng = new Engine(bus, hub, cfg);
  eng._save = () => {}; eng._forget = () => {}; eng._status = () => {};
  const Q = [];
  eng._at = (t, fn) => Q.push({ t: now + t, fn, seq: Q.length + Math.random() * 1e-6 });
  eng._clear = () => { Q.length = 0; };
  eng._closeVote = () => ({ k: pickRight() ? 'A' : 'B', how: 'vote' });
  eng._run = seg => { Q.length = 0; segTitle = seg.title; segT0 = now; eng.seg = seg; for (const [t, fn] of seg.cues) eng._at(t, fn); eng._at(seg.dur, () => eng._finish()); };
  eng.s = eng._fresh(); eng.s.phase = 'running';
  eng._run(eng._film());
  let guard = 0;
  while (Q.length && guard++ < 100000) {
    Q.sort((a, b) => a.t - b.t || a.seq - b.seq);
    const e = Q.shift(); now = e.t;
    try { e.fn(); } catch (err) { console.log('!! ' + err.message); }
  }
  Date.now = realNow;
  subs.sort((a, b) => a.T - b.T);
  for (let i = 1; i < subs.length; i++) {
    const p = subs[i - 1], c = subs[i], short = p.T + p.need + HOLD - c.T;
    if (short > 0.05) {
      const k = p.seg.replace(/（.*）/, '') + '｜' + p.text;
      const o = problems.get(k) || { seg: p.seg.replace(/（.*）/, ''), at: p.rel, prev: p.text, next: c.text, short: 0, n: 0 };
      o.short = Math.max(o.short, short); o.n++; problems.set(k, o);
    }
  }
  return subs.length;
}
let n = 0;
for (let r = 0; r < runs; r++) n += runOnce(() => Math.random() < (r % 3 === 0 ? 1 : r % 3 === 1 ? 0 : 0.5));
const list = [...problems.values()].sort((a, b) => a.seg.localeCompare(b.seg) || a.at - b.at);
console.log(`跑了 ${runs} 次、共 ${n} 句字幕；規則：打完字後至少停 ${HOLD} 秒才換下一句`);
if (!list.length) console.log('字幕步調沒有問題');
for (const p of list) console.log(`  ${p.seg} ${p.at.toFixed(1)} 秒「${p.prev}」→「${p.next}」差 ${p.short.toFixed(1)} 秒（${p.n}/${runs} 次）`);
process.exit(list.length ? 1 : 0);
